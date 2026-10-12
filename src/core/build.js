// Shared by the browser worker and the headless check script.
import { makeCompound } from "replicad";

export function defaults(model) {
  return Object.fromEntries(model.params.map((p) => [p.key, p.default]));
}

export function buildParts(model, params) {
  const out = model.build({ ...defaults(model), ...params });
  return Array.isArray(out) ? out : [out];
}

// Preview mesh: all parts merged into one indexed mesh plus edge line segments.
export function meshParts(parts, { angularTolerance = 10, edges: withEdges = true } = {}) {
  let vertices = [], normals = [], triangles = [], edges = [];
  for (const part of parts) {
    // Chordal tolerance scales with part size: fine on small parts, fewer triangles on big smooth ones.
    const bb = part.boundingBox;
    const tolerance = Math.max(0.05, Math.hypot(bb.width, bb.height, bb.depth) / 3000);
    const m = part.mesh({ tolerance, angularTolerance });
    const offset = vertices.length / 3;
    vertices = vertices.concat(m.vertices);
    normals = normals.concat(m.normals);
    for (const i of m.triangles) triangles.push(i + offset);
    if (withEdges) edges = edges.concat(part.meshEdges({ tolerance, angularTolerance }).lines);
  }
  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    triangles: new Uint32Array(triangles),
    edges: new Float32Array(edges),
  };
}

// Export: fuse parts into one body; fall back to a compound if the fuse fails.
export function fuseParts(parts) {
  if (parts.length === 1) return { shape: parts[0], fused: true };
  try {
    let shape = parts[0];
    for (const p of parts.slice(1)) shape = shape.fuse(p);
    return { shape, fused: true };
  } catch {
    return { shape: makeCompound(parts), fused: false };
  }
}

export function exportBlob(shape, format) {
  if (format === "step") return shape.blobSTEP();
  return shape.blobSTL({ binary: true, tolerance: 0.05, angularTolerance: 5 });
}
