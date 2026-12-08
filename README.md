# Part Bench

Parametric parts in the browser. Each part is a small JavaScript file; the app turns its parameters into sliders, previews the solid live, and exports STEP (for Fusion) or STL (for the slicer). Geometry is real B-rep CAD from OpenCascade via [replicad](https://replicad.xyz), running in a Web Worker.

Runs internally at https://fusion.jamespate.net (home LAN and WireGuard VPN only).

## Run locally

```sh
npm install
npm run dev      # http://localhost:5173
npm run check    # builds every model headlessly, validates, writes out/*.step|stl
npm run build    # static site in dist/
```

## Add a part

1. Create `src/models/<id>.js`:

   ```js
   import { drawRoundedRectangle } from "replicad";

   export default {
     id: "bracket",
     name: "Shelf bracket",
     updated: "2026-10-12", // the picker lists designs newest first
     description: "One sentence on what it is and how to print or use it.",
     params: [
       { key: "width", label: "Width", group: "Size", min: 10, max: 200, step: 1, default: 60, unit: "mm" },
       { key: "fillet", label: "Round corners", group: "Size", type: "boolean", default: true },
     ],
     build(p) {
       return drawRoundedRectangle(p.width, 40, p.fillet ? 4 : 0).sketchOnPlane("XY").extrude(5);
     },
   };
   ```

2. Add it to `src/models/index.js`.
3. Run `npm run check`.

Optional: `previewEdges: false` hides edge lines in the preview (useful for smooth, spline-heavy surfaces). `previewPattern(params)` can return `{ spacing, width }` (mm) to preview a grid-infill crosshatch; parameters marked `previewOnly: true` update the preview without rebuilding geometry.

`build(params)` returns one replicad solid, or an array of solids. Arrays preview without boolean operations (fast) and are fused into a single body on export.

For designs with pieces that print separately, return `{ bodies: [{ id, name, shape, pattern? }] }`. STEP export contains every body (separate bodies in Fusion); the UI shows one STL button per body. `pattern: false` keeps a body solid in the print-pattern preview.

## Deploy

Pushing to `main` runs `.github/workflows/image.yml`: it validates every model, builds the site into an nginx image and publishes `ghcr.io/jamespatedev/fusion:<sha>` and `:latest`. The homelab `fusion` stack (`jamespatedev/homelab`, `stacks/fusion.yaml`) runs a pinned `<sha>` tag behind Traefik's LAN allowlist; bump the image tag there to roll out, and Komodo redeploys within ~5 minutes.

## Notes

- Units are millimetres, Z up, matching Fusion's defaults.
- The URL stores every non-default parameter, so a link reopens the exact shape.
- Booleans (`cut`, `fuse`) are the slow part of OpenCascade. Prefer building faces and sewing them (`makeSolid`), extruding a single combined 2D drawing, or returning parts as an array.
