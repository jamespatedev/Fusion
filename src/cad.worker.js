// Runs OpenCascade off the main thread. Builds coalesce: if sliders move while
// a build is running, only the newest request is built next.
import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import { setOC } from "replicad";
import { models } from "./models/index.js";
import { buildParts, meshParts, fuseParts, exportBlob } from "./core/build.js";

const ready = opencascade({ locateFile: () => wasmUrl }).then((oc) => {
  setOC(oc);
  postMessage({ type: "ready" });
});

let nextBuild = null;
const exports = [];
let running = false;

self.onmessage = ({ data }) => {
  if (data.type === "build") nextBuild = data;
  else if (data.type === "export") exports.push(data);
  pump();
};

async function pump() {
  if (running) return;
  running = true;
  await ready;
  while (nextBuild || exports.length) {
    // Let queued messages land so we always build the latest request.
    await new Promise((r) => setTimeout(r, 0));
    let job;
    if (exports.length) job = exports.shift();
    else [job, nextBuild] = [nextBuild, null];
    try {
      job.type === "export" ? doExport(job) : doBuild(job);
    } catch (e) {
      postMessage({ type: "error", job: job.type, seq: job.seq, message: e?.message || String(e) });
    }
  }
  running = false;
}

function model(id) {
  const m = models.find((m) => m.id === id);
  if (!m) throw new Error(`Unknown model "${id}".`);
  return m;
}

function doBuild({ modelId, params, seq }) {
  const t0 = performance.now();
  const m = model(modelId);
  const parts = buildParts(m, params);
  const mesh = meshParts(parts, { edges: m.previewEdges !== false });
  parts.forEach((p) => p.delete?.());
  const ms = Math.round(performance.now() - t0);
  postMessage({ type: "mesh", seq, ms, mesh }, [
    mesh.vertices.buffer, mesh.normals.buffer, mesh.triangles.buffer, mesh.edges.buffer,
  ]);
}

function doExport({ modelId, params, format, seq }) {
  const { shape, fused } = fuseParts(buildParts(model(modelId), params));
  const blob = exportBlob(shape, format);
  shape.delete?.();
  postMessage({ type: "file", seq, format, fused, blob });
}
