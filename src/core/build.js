// Shared by the browser worker and the headless check script.
import { makeCompound } from "replicad";

export function defaults(model) {
  return Object.fromEntries(model.params.map((p) => [p.key, p.default]));
}

// A design's build() may return:
//   - one solid, or an array of solids (fused into one body on export), or
//   - { bodies: [{ id, name, shape | shapes, pattern? }] } for multi-body designs whose
//     pieces print separately. `pattern: false` keeps a body out of the print-pattern preview.
// Everything is normalized to bodies: [{ id, name, parts: Shape[], pattern }].
export function buildBodies(model, params) {
  const out = model.build({ ...defaults(model), ...params });
  if (out && Array.isArray(out.bodies)) {
    return out.bodies.map((b) => ({
      id: b.id,
      name: b.name || b.id,
      parts: Array.isArray(b.shapes) ? b.shapes : [b.shape],
      pattern: b.pattern !== false,
    }));
  }
  return [{ id: model.id, name: model.name, parts: Array.isArray(out) ? out : [out], pattern: true }];
}

// Preview mesh: all bodies merged into one indexed mesh, with index ranges (start/count in
// indices, 3 per triangle) per body so the
// viewer can give each its own material, plus edge line segments.
export function meshBodies(bodies, { angularTolerance = 10, edges: withEdges = true } = {}) {
  let vertices = [], normals = [], triangles = [], edges = [];
  const groups = [];
  for (const body of bodies) {
    const start = triangles.length;
    for (const part of body.parts) {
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
    groups.push({ id: body.id, name: body.name, pattern: body.pattern, start, count: triangles.length - start });
  }
  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    triangles: new Uint32Array(triangles),
    edges: new Float32Array(edges),
    groups,
  };
}

// Export: fuse a body's parts into one solid; fall back to a compound if the fuse fails.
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

// STEP holds every body (separate bodies in Fusion); STL is one body, since each prints on its own.
export function exportFile(bodies, format, bodyId) {
  const fusedBodies = bodies.map((b) => ({ ...b, ...fuseParts(b.parts) }));
  const fused = fusedBodies.every((b) => b.fused);
  if (format === "step") {
    const shape = fusedBodies.length === 1 ? fusedBodies[0].shape : makeCompound(fusedBodies.map((b) => b.shape));
    return { blob: shape.blobSTEP(), fused };
  }
  const body = fusedBodies.find((b) => b.id === bodyId) || fusedBodies[0];
  return { blob: body.shape.blobSTL({ binary: true, tolerance: 0.05, angularTolerance: 5 }), fused: body.fused, bodyId: body.id };
}
