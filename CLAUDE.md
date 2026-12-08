# Part Bench — notes for Claude

Static Vite site: parametric CAD models (replicad + OpenCascade WASM) with a live three.js preview and STEP/STL export. Internal only: served from James's Unraid server at fusion.jamespate.net (LAN + VPN). The repo is public; the site itself stays internal.

- Models live in `src/models/*.js` and are registered in `src/models/index.js`. The README documents the model contract.
- `src/core/build.js` is shared by the browser worker and `scripts/check.mjs`; keep it free of DOM code.
- After any model change, run `npm run check`. It must print `fused=true, solids=1, valid=true` for every model. Report the preview build+mesh time; aim for under ~1 s at defaults so sliders feel live.
- Avoid booleans in the preview path when you can: sew faces with `makeSolid`, combine 2D drawings before one extrude, or return an array of parts (fused only at export).
- replicad angles are degrees. `drawPolysides` puts a vertex at 0°.
- The OpenCascade WASM is ~23 MB (7 MB gzipped); nginx serves it with a long immutable cache, so only the first load is slow.
- To check the UI, `npm run build && npx vite preview`, then screenshot with Playwright (Chromium at /opt/pw-browsers in Claude's workspace; launch with `--use-angle=swiftshader --enable-unsafe-swiftshader`).
- Release: push to `main` → GitHub Actions publishes `ghcr.io/jamespatedev/fusion:<sha>` → wait for the run to finish → bump the tag in `jamespatedev/homelab` `stacks/fusion.yaml` and push; Komodo's "Deploy on push" redeploys within ~5 min. Don't host the site anywhere public (no Cloudflare Pages/Tunnel).
