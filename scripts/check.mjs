// Headless check: builds every model with default params, times the preview
// path (build + mesh) and the export path (fuse + STEP/STL), checks the fused
// solid is valid, and writes files to ./out.
// Usage: npm run check [-- modelId]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC, measureVolume, iterTopo } from "replicad";
import { models } from "../src/models/index.js";
import { buildParts, meshParts, fuseParts, exportBlob } from "../src/core/build.js";

const require = createRequire(import.meta.url);
const oc = await opencascade({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
setOC(oc);

const only = process.argv[2];
mkdirSync("out", { recursive: true });
let failed = false;
const ms = (t) => `${Math.round(performance.now() - t)} ms`;

for (const m of models.filter((m) => !only || m.id === only)) {
  try {
    let t = performance.now();
    const parts = buildParts(m, {});
    const tBuild = ms(t);
    t = performance.now();
    const mesh = meshParts(parts);
    const tMesh = ms(t);
    t = performance.now();
    const { shape, fused } = fuseParts(parts);
    const tFuse = ms(t);

    const valid = new oc.BRepCheck_Analyzer(shape.wrapped, true, false).IsValid();
    const solids = [...iterTopo(shape.wrapped, "solid")].length;
    const vol = measureVolume(shape) / 1000;
    const bb = shape.boundingBox;
    console.log(
      `${m.id}: preview build ${tBuild} + mesh ${tMesh} (${mesh.triangles.length / 3} tris); ` +
        `export fuse ${tFuse}, fused=${fused}, solids=${solids}, valid=${valid}, ` +
        `volume ${vol.toFixed(1)} cm³, ${bb.width.toFixed(1)} × ${bb.height.toFixed(1)} × ${bb.depth.toFixed(1)} mm`
    );
    if (!valid || !fused || solids !== 1 || !(vol > 0)) failed = true;
    for (const f of ["step", "stl"]) {
      writeFileSync(`out/${m.id}.${f}`, Buffer.from(await exportBlob(shape, f).arrayBuffer()));
    }
  } catch (e) {
    failed = true;
    console.error(`${m.id}: FAILED`, e);
  }
}
process.exit(failed ? 1 : 0);
