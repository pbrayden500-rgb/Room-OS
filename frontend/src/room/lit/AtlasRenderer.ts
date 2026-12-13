/**
 * WebGL compositor for the room lighting package, adapted from the Dashboard prototype's
 * renderer.js (B13). The maths are unchanged:
 *
 *   lin   = Σ gain[i] · rgbe(tile i)          (Ambient gain 1; zones brightness · colour; off = 0)
 *   c     = lin / alpha                        (unpremultiply; alpha tile in red)
 *   d     = LUT(log2(c / 0.18))                (Blender AgX, Medium High Contrast, baked 64³)
 *   pixel = mix(background, d, alpha)
 *
 * WebGL 1 with a full-screen triangle. Draws only when asked (no animation loop of its own),
 * keeps a bounded set of atlases on the GPU (atlasBudget), survives context loss and frees everything on
 * dispose(). No Three.js.
 */

const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'

const FS = `
precision highp float;
uniform sampler2D uLayers;    // 4x3 atlas: Ambient, L01-L09, unused, alpha (RGBE)
uniform sampler2D uLut;       // 64^3 display lookup in 8x8 tiles
uniform float uS;             // tile size in px (= canvas size)
uniform vec3 uGain[11];       // Ambient (1,1,1), then brightness*colour per zone (0 when off or unused)
uniform vec3 uBg;
uniform vec2 uLutRange;       // log2(x/0.18) low, high
vec4 texel(float i, vec2 px) {
  float col = mod(i, 4.0), row = floor(i / 4.0 + 0.01);
  return texture2D(uLayers, vec2((col * uS + px.x + 0.5) / (4.0 * uS), (row * uS + px.y + 0.5) / (3.0 * uS)));
}
vec3 rgbe(vec4 t) {
  if (t.a < 0.5 / 255.0) return vec3(0.0);
  return (floor(t.rgb * 255.0 + 0.5) + 0.5) / 256.0 * exp2(floor(t.a * 255.0 + 0.5) - 128.0);
}
vec3 lutAt(vec2 rg, float b) {
  float ty = floor(b / 8.0 + 0.01), tx = b - ty * 8.0;
  return texture2D(uLut, (vec2(tx, ty) * 64.0 + rg * 63.0 + 0.5) / 512.0).rgb;
}
void main() {
  vec2 px = vec2(floor(gl_FragCoord.x), uS - 1.0 - floor(gl_FragCoord.y));
  vec3 lin = vec3(0.0);
  for (int i = 0; i < 11; i++) {
    if (dot(uGain[i], vec3(1.0)) > 0.0) lin += uGain[i] * rgbe(texel(float(i), px));
  }
  float a = texel(11.0, px).r;
  vec3 c = lin / max(a, 1e-4);
  vec3 t = clamp((log2(max(c, vec3(1e-10)) / 0.18) - uLutRange.x) / (uLutRange.y - uLutRange.x), 0.0, 1.0);
  float b = t.b * 63.0, b0 = floor(b), b1 = min(b0 + 1.0, 63.0);
  vec3 d = mix(lutAt(t.rg, b0), lutAt(t.rg, b1), b - b0);
  gl_FragColor = vec4(mix(uBg, d, a), 1.0);
}`

/**
 * Atlas pixels to keep on the GPU for a package with these view sizes: one view at the largest
 * size plus one at the smallest, never both views at the largest (a 960 px atlas is
 * 3840 × 2880, about 44 MB as RGBA). The current atlas always stays; older ones go first.
 */
export function atlasBudget(sizes: number[]): number {
  const max = Math.max(...sizes)
  const min = Math.min(...sizes)
  return 12 * max * max + 12 * min * min
}

export class RendererUnavailable extends Error {}

/** Decodes an image without premultiplying or colour conversion (the values are data). */
export async function loadBitmap(url: string, signal?: AbortSignal): Promise<ImageBitmap> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return createImageBitmap(await res.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
}

/**
 * The smallest asset size that covers the on-screen pixels (a 25 % upscale is accepted, as in
 * the Dashboard: 480 covers up to 600 device px), limited by the GPU's texture size for the
 * 4-tile-wide atlas. Falls back to the smallest size.
 */
export function pickSize(sizes: number[], cssPx: number, dpr: number, maxTex: number): number {
  const fits = [...sizes].sort((a, b) => a - b).filter((s) => 4 * s <= maxTex)
  if (fits.length === 0) return Math.min(...sizes)
  const want = cssPx * (dpr || 1)
  return fits.find((s) => s * 1.25 >= want) ?? fits[fits.length - 1]!
}

export interface GpuInfo {
  maxTextureSize: number
  highpPrecision: number
  renderer: string
}

export class AtlasRenderer {
  private gl!: WebGLRenderingContext
  private program: WebGLProgram | null = null
  private buffer: WebGLBuffer | null = null
  private uniforms: Record<string, WebGLUniformLocation | null> = {}
  private lut: WebGLTexture | null = null
  private atlases = new Map<string, WebGLTexture>()
  private atlasPixels = new Map<string, number>()
  private current: { key: string; size: number } | null = null
  private bg: [number, number, number]
  private lost = false
  private disposed = false
  private readonly onLostHandler = (e: Event) => {
    e.preventDefault()
    this.lost = true
    this.atlases.clear()
    this.atlasPixels.clear()
    this.lut = null
    this.current = null
    this.hooks.onLost?.()
  }
  private readonly onRestoredHandler = () => {
    this.lost = false
    this.init()
    this.hooks.onRestored?.()
  }
  readonly info: GpuInfo

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly lutRange: [number, number],
    background: [number, number, number],
    private readonly hooks: { onLost?: () => void; onRestored?: () => void } = {},
    /** Atlas pixels kept on the GPU (see atlasBudget); unlimited by default. */
    private readonly budgetPixels = Infinity,
  ) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    })
    if (!gl) throw new RendererUnavailable('WebGL is not available in this browser')
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
    if (!hp || hp.precision === 0)
      throw new RendererUnavailable('This GPU has no high-precision fragment shaders')
    this.gl = gl
    this.bg = background
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    this.info = {
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
      highpPrecision: hp.precision,
      renderer: dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER)),
    }
    canvas.addEventListener('webglcontextlost', this.onLostHandler)
    canvas.addEventListener('webglcontextrestored', this.onRestoredHandler)
    this.init()
  }

  private init(): void {
    const gl = this.gl
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)
      if (!s) throw new RendererUnavailable('Could not create a shader')
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new RendererUnavailable(gl.getShaderInfoLog(s) ?? 'Shader failed to compile')
      return s
    }
    const vs = shader(gl.VERTEX_SHADER, VS)
    const fs = shader(gl.FRAGMENT_SHADER, FS)
    const pr = gl.createProgram()
    if (!pr) throw new RendererUnavailable('Could not create a program')
    gl.attachShader(pr, vs)
    gl.attachShader(pr, fs)
    gl.linkProgram(pr)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS))
      throw new RendererUnavailable(gl.getProgramInfoLog(pr) ?? 'Program failed to link')
    gl.useProgram(pr)
    this.program = pr
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    for (const n of ['uLayers', 'uLut', 'uS', 'uGain', 'uBg', 'uLutRange'])
      this.uniforms[n] = gl.getUniformLocation(pr, n)
    gl.uniform1i(this.uniforms.uLayers!, 0)
    gl.uniform1i(this.uniforms.uLut!, 1)
    gl.uniform2f(this.uniforms.uLutRange!, this.lutRange[0], this.lutRange[1])
    gl.uniform3fv(this.uniforms.uBg!, this.bg)
  }

  get isLost(): boolean {
    return this.disposed || this.lost || this.gl.isContextLost()
  }

  private texture(img: TexImageSource, filter: number): WebGLTexture {
    const gl = this.gl
    const t = gl.createTexture()
    if (!t) throw new Error('Could not create a texture')
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  get hasLut(): boolean {
    return this.lut !== null
  }

  setLut(img: TexImageSource): void {
    if (this.isLost) return
    if (this.lut) this.gl.deleteTexture(this.lut)
    this.lut = this.texture(img, this.gl.LINEAR)
  }

  hasAtlas(key: string): boolean {
    return this.atlases.has(key)
  }

  /** Uploads an atlas (decoded once; slider drags never re-decode) and evicts the oldest. */
  addAtlas(key: string, img: TexImageSource): void {
    if (this.isLost) return
    const old = this.atlases.get(key)
    if (old) this.gl.deleteTexture(old)
    this.atlases.delete(key)
    this.atlases.set(key, this.texture(img, this.gl.NEAREST))
    const { width, height } = img as { width: number; height: number }
    this.atlasPixels.set(key, width * height)
    this.trim(key)
  }

  /** Frees the oldest atlases over the budget, never `keep` or the one being drawn. */
  private trim(keep: string): void {
    for (const old of [...this.atlases.keys()]) {
      if (this.residentPixels <= this.budgetPixels) break
      if (old === keep || old === this.current?.key) continue
      this.gl.deleteTexture(this.atlases.get(old)!)
      this.atlases.delete(old)
      this.atlasPixels.delete(old)
    }
  }

  /** Atlas pixels on the GPU now (4 bytes each). */
  get residentPixels(): number {
    let n = 0
    for (const v of this.atlasPixels.values()) n += v
    return n
  }

  /** Keys of the atlases on the GPU, oldest first. */
  get residentAtlases(): string[] {
    return [...this.atlases.keys()]
  }

  /** Selects the atlas to draw; the canvas gets the tile size in pixels. */
  use(key: string, size: number): boolean {
    const tex = this.atlases.get(key)
    if (!tex || !this.lut || this.isLost) return false
    const gl = this.gl
    // keep the most recently used atlas last in the LRU
    this.atlases.delete(key)
    this.atlases.set(key, tex)
    this.current = { key, size }
    this.trim(key)
    if (this.canvas.width !== size) this.canvas.width = size
    if (this.canvas.height !== size) this.canvas.height = size
    gl.viewport(0, 0, size, size)
    gl.useProgram(this.program)
    gl.uniform1f(this.uniforms.uS!, size)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.lut)
    return true
  }

  setBackground(bg: [number, number, number]): void {
    this.bg = bg
    if (this.isLost) return
    this.gl.useProgram(this.program)
    this.gl.uniform3fv(this.uniforms.uBg!, bg)
  }

  /** One frame. `gains` holds 11 vec3 (see gains.ts). Returns false when nothing was drawn. */
  draw(gains: Float32Array): boolean {
    if (!this.current || this.isLost) return false
    this.gl.useProgram(this.program)
    this.gl.uniform3fv(this.uniforms.uGain!, gains)
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3)
    return true
  }

  /** Frees the GPU resources. Afterwards every method is a no-op (a late async load is safe). */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.canvas.removeEventListener('webglcontextlost', this.onLostHandler)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestoredHandler)
    if (!this.gl.isContextLost()) {
      for (const t of this.atlases.values()) this.gl.deleteTexture(t)
      if (this.lut) this.gl.deleteTexture(this.lut)
      if (this.buffer) this.gl.deleteBuffer(this.buffer)
      if (this.program) this.gl.deleteProgram(this.program)
    }
    this.atlases.clear()
    this.atlasPixels.clear()
    this.lut = null
    this.current = null
  }
}

/** Reads a hit mask (red channel = 1 + zone index; 0 = nothing) into memory once. */
export async function loadHitMask(url: string, signal?: AbortSignal): Promise<HitMask> {
  const bmp = await loadBitmap(url, signal)
  const { width: w, height: h } = bmp
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) throw new Error('2D canvas unavailable')
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const rgba = ctx.getImageData(0, 0, w, h).data
  const red = new Uint8Array(w * h)
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4]!
  return new HitMask(red, w, h)
}

export class HitMask {
  constructor(
    readonly red: Uint8Array,
    readonly width: number,
    readonly height: number,
  ) {}

  /** Zone index (0-based into zone_order) at a normalized point, or null. */
  at(x: number, y: number): number | null {
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null
    const v = this.red[Math.floor(y * this.height) * this.width + Math.floor(x * this.width)]!
    return v > 0 ? v - 1 : null
  }
}
