// Headless check: builds every model with default params, times the preview
// path (build + mesh) and the export path (fuse + STEP/STL), checks the fused
// solid is valid, and writes files to ./out.
// Usage: npm run check [-- modelId]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC, measureVolume, iterTopo } from "replicad";
import { models } from "../src/models/index.js";
import { buildBodies, meshBodies, fuseParts, exportFile } from "../src/core/build.js";

const require = createRequire(import.meta.url);
const oc = await opencascade({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
setOC(oc);

const only = process.argv[2];
mkdirSync("out", { recursive: true });
let failed = false;
const ms = (t) => `${Math.round(performance.now() - t)} ms`;
const write = async (path, blob) => writeFileSync(path, Buffer.from(await blob.arrayBuffer()));

for (const m of models.filter((m) => !only || m.id === only)) {
  try {
    let t = performance.now();
    const bodies = buildBodies(m, {});
    const tBuild = ms(t);
    t = performance.now();
    const mesh = meshBodies(bodies);
    console.log(`${m.id}: preview build ${tBuild} + mesh ${ms(t)} (${mesh.triangles.length / 3} tris), ${bodies.length} bod${bodies.length > 1 ? "ies" : "y"}`);
    for (const b of bodies) {
      t = performance.now();
      const { shape, fused } = fuseParts(b.parts);
      const tFuse = ms(t);
      const valid = new oc.BRepCheck_Analyzer(shape.wrapped, true, false).IsValid();
      const solids = [...iterTopo(shape.wrapped, "solid")].length;
      const vol = measureVolume(shape) / 1000;
      const bb = shape.boundingBox;
      console.log(
        `  ${b.id}: export fuse ${tFuse}, fused=${fused}, solids=${solids}, valid=${valid}, ` +
          `volume ${vol.toFixed(1)} cm³, ${bb.width.toFixed(1)} × ${bb.height.toFixed(1)} × ${bb.depth.toFixed(1)} mm`
      );
      if (!valid || !fused || solids !== 1 || !(vol > 0)) failed = true;
      const suffix = bodies.length > 1 ? `-${b.id}` : "";
      await write(`out/${m.id}${suffix}.stl`, exportFile(bodies, "stl", b.id).blob);
    }
    await write(`out/${m.id}.step`, exportFile(bodies, "step").blob);
  } catch (e) {
    failed = true;
    console.error(`${m.id}: FAILED`, e);
  }
}
process.exit(failed ? 1 : 0);
