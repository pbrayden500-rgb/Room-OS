# ROOM OS — Prototype Review Plan (reviewing from an iPhone)

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **Recommendation for owner approval.** Nothing has been deployed or published |
| Answers | Q-17 (how to review before the Pi arrives) |
| Last updated | 2026-12-07 |

The owner needs to review designs and, later, the interactive prototype on an iPhone, without exposing bedroom images, credentials or private repository content through an unauthorized public deployment.

---

## 1. Constraints

1. No public deployment without explicit approval (Phase 3B directive §9).
2. Private bedroom photos (`docs/references/`) and anything derived from them never leave private channels.
3. The repository stays private.
4. No port forwarding to the home network; remote access later goes through Tailscale with Funnel disabled (`SECURITY_PLAN.md` §6).
5. The method must be practical on an iPhone with no developer tools.

## 2. Options assessed

| Option | How it works | Privacy | iPhone practicality | Verdict |
|---|---|---|---|---|
| **A. PNG previews in the private repo** | Rendered screenshots (`design/previews/`) viewed in the GitHub iOS app or in Safari while signed in to GitHub | Only people with repo access; placeholder art only | Good: scroll a gallery page | **Recommended for Phase 3B** |
| **B. Files sent into the Claude conversation** | The same PNGs attached to the session (Claude app on iPhone) | Stays in the owner's Claude account | Very good: images appear in the chat | **Recommended for Phase 3B** (alongside A) |
| C. Interactive wireframe HTML | Open `design/wireframes/*.html` | Same as A | Poor on iPhone: GitHub shows HTML as source, not a page | Desktop only |
| **D. LAN dev server** on the owner's computer | `npm run dev -- --host` (Vite), open `http://<computer-ip>:5173` on the iPhone over home Wi-Fi | Never leaves the home network | Good, if the owner has a computer that can run Node | **Recommended for Phase 4** if possible |
| E. GitHub Codespaces private port forwarding | The prototype runs in a codespace; the forwarded URL needs a GitHub sign-in when the port is private `[REPORTED]` | Private (GitHub auth) | Fair: sign-in on Safari, codespace must be running, idle timeouts; uses Codespaces quota | Fallback for Phase 4 |
| F. Private Claude artifact | A self-contained static build of the prototype with the in-browser simulator, published as an artifact visible only to the owner (artifacts start private to their owner) | Private to the owner's account; **placeholder art only**, no references, no secrets | Good: opens in the Claude app or Safari | Possible for Phase 4 **with explicit approval** |
| G. Cloudflare Pages + Cloudflare Access (email one-time PIN) | Static build on Cloudflare, gated by an Access policy for the owner's email | Private if Access is configured correctly; a mistake makes it public | Good | Not recommended: new third-party account, configuration risk |
| H. GitHub Pages | Static site from the repo | **Public**: for personal accounts, Pages sites are public even when the repository is private; access control for Pages is an Enterprise Cloud feature `[REPORTED]` | Good | **Rejected** |
| I. Tailscale Funnel or router port forwarding | Expose a server to the internet | Public | — | **Rejected** (`SECURITY_PLAN.md`) |
| J. Wait for the Pi | Review on the real panel and via the Pi's LAN address from the phone | Private | Best fidelity | Phase 6 |

## 3. Recommendation

| Phase | Method | Approval needed |
|---|---|---|
| **3B (now)** | **A + B**: browse the gallery in the private repo and/or view the images in this Claude conversation | None (no publication) |
| 4 (interactive prototype) | **D** (LAN dev server) if the owner has a computer that can run Node; otherwise **F** (private Claude artifact, placeholder art only) or **E** (Codespaces private port) | F and E each need explicit owner approval before first use |
| 6+ | The Pi itself on the home network; later Tailscale for away-from-home access | Per Phase 6/9 gates |

Rules for any interactive build reviewed off the Pi:

- Built in **simulation mode** with the in-browser simulator; no backend, no real devices.
- **Placeholder artwork only** unless the owner explicitly approves including their final art for that specific method.
- No secrets in the build (there are none in Phase 4), no analytics, no third-party requests, fonts self-hosted.
- A visible "PROTOTYPE · SIMULATION" banner.

## 4. Instructions: reviewing Phase 3B on the iPhone

### Option A — GitHub iOS app (private repository)

1. Install **GitHub** from the App Store and sign in with the account that owns the repository.
2. Open the `Room-OS` repository.
3. Switch the branch: tap the branch name (it shows the default branch), choose **`phase-3b/design`**.
4. Tap **Code** (or browse files) → `design` → `previews` → **`README.md`**. The gallery shows every screen with its caption.
5. Tap any image to view it full screen and pinch to zoom. Panel images are exactly 1280 × 720, the real panel's resolution.

Alternative: in Safari, sign in at github.com, open the repository, switch to the `phase-3b/design` branch and open `design/previews/README.md`.

If images do not load in the app, open the same page in Safari while signed in; private-repository images need an authenticated session. `[ASSUMPTION; NEEDS-TEST]`

### Option B — in this Claude conversation

Key previews are attached to the Phase 3B report in this conversation and can be opened from the Claude app on the iPhone.

### What to look at

1. Readability and touch-target size of the panel screens (imagine them 7 inches wide, about 15 cm).
2. Whether the hybrid room view (P-01, V-01, V-02) is the right direction.
3. The state language: can you tell confirmed, assumed, unknown, offline and simulated apart?
4. The sleep and wake behaviour (S-01 to S-08).
5. Anything that feels like an admin dashboard rather than a calm room controller.

### How to give feedback

Reply in the conversation using the screen codes, for example: "P-01: the scene tiles are too small", "M-03: I like this", "S-05: shield should be shorter". Codes are listed in `design/previews/README.md` and `SCREEN_INVENTORY.md`.

## 5. Sources

- GitHub Docs, changing the visibility of a GitHub Pages site (Enterprise Cloud only): https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site `[REPORTED]`
- GitHub Docs, forwarding ports in a codespace (private ports need authentication): https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace `[REPORTED]`
- Vite, `server.host` option for LAN access: https://vite.dev/config/server-options `[REPORTED]`
- Tailscale Funnel (public exposure, kept disabled): https://tailscale.com/kb/1223/funnel `[REPORTED]`
- Cloudflare Zero Trust Access (one-time PIN login): https://developers.cloudflare.com/cloudflare-one/ `[REPORTED]`

These pages were researched through search results during Phase 3B, not opened in full from this environment; behaviour should be re-checked before relying on it.
