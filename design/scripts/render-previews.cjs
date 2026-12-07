#!/usr/bin/env node
/* Render the Phase 3B wireframe boards to PNG previews.

   Uses the Playwright + Chromium already present in the development
   environment (no project dependency is added). Each `.shot[data-shot]`
   element's `.frame` is captured to design/previews/<data-shot>.png.

   Device scale factors are chosen so panel previews are exactly what the
   7-inch Touch Display 2 shows (1280 x 720 physical pixels):
     panel    1024 x 576 CSS @1.25  -> 1280 x 720
     panel-sm  853 x 480 CSS @1.5   -> 1280 x 720
     phone     390 x 844 CSS @2     ->  780 x 1688
     desktop  1440 x 900 CSS @1     -> 1440 x 900

   Usage:  node design/scripts/render-previews.cjs [boardName ...]
*/
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const DESIGN = path.resolve(__dirname, "..");
const OUT = path.join(DESIGN, "previews");
const BOARDS = ["panel", "power-states", "phone", "desktop", "visualization"];

(async () => {
  const wanted = process.argv.slice(2);
  const boards = wanted.length ? BOARDS.filter((b) => wanted.includes(b)) : BOARDS;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  let count = 0;
  for (const board of boards) {
    const url = "file://" + path.join(DESIGN, "wireframes", `${board}.html`);
    // Probe the board once to discover shots and their scale factors.
    const probe = await browser.newPage();
    await probe.goto(url);
    const shots = await probe.$$eval(".shot[data-shot]", (els) => els.map((e) => ({ id: e.dataset.shot, dsf: parseFloat(e.dataset.dsf || "1") })));
    await probe.close();
    const byDsf = new Map();
    for (const s of shots) byDsf.set(s.dsf, [...(byDsf.get(s.dsf) || []), s.id]);
    for (const [dsf, ids] of byDsf) {
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: dsf, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await page.goto(url);
      await page.waitForFunction(() => document.documentElement.dataset.ready === "1");
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
      await page.evaluate(() => document.fonts.ready);
      for (const id of ids) {
        const target = page.locator(`.shot[data-shot="${id}"] > .frame`);
        // Clip in document coordinates, snapped to whole device pixels, using the
        // frame's layout size, so a 1024x576 frame @1.25 is exactly 1280x720.
        const box = await target.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return { x: b.left + window.scrollX, y: b.top + window.scrollY, w: el.offsetWidth, h: el.offsetHeight };
        });
        const snap = (v) => Math.round(v * dsf) / dsf;
        await page.screenshot({ path: path.join(OUT, `${id}.png`), fullPage: true, clip: { x: snap(box.x), y: snap(box.y), width: box.w, height: box.h } });
        count++;
        process.stdout.write(`  ${id}.png (@${dsf}x)\n`);
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`Rendered ${count} preview(s) to ${path.relative(process.cwd(), OUT)}/`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
