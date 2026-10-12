import { draw, drawRectangle } from "replicad";

// Wall sconce shade in the spirit of WOOJ's Helios: a wide revolved "saucer" that
// slips over a round wall puck, peaks in diameter near the wall, and sweeps forward
// to a front opening. A printed diffuser dome (standing in for the glass globe) sits on the
// puck face and pokes out through the opening. Z points out of the wall.
//
// The crosshatch comes from the print, not the geometry: slice the solid wall with
// 0 perimeters, 0 top/bottom layers and sparse grid infill, so only the lattice prints.
export default {
  id: "saucer-sconce",
  name: "Saucer sconce",
  updated: "2026-10-12",
  previewEdges: false, // spline seams on a smooth revolve just draw as noise
  description:
    "Mesh shade that slips over a round wall puck, plus a solid diffuser dome. Slice the shade with 0 walls, 0 top/bottom layers and 15–25% grid infill; print the diffuser in white PETG, flange down.",
  params: [
    { key: "diameter", label: "Diameter", group: "Shape", min: 120, max: 400, step: 1, default: 250, unit: "mm" },
    { key: "depth", label: "Depth from wall", group: "Shape", min: 30, max: 160, step: 1, default: 75, unit: "mm",
      hint: "To the front opening. The globe adds to this." },
    { key: "rimAt", label: "Widest point from wall", group: "Shape", min: 5, max: 80, step: 1, default: 22, unit: "mm" },
    { key: "openingDia", label: "Front opening", group: "Shape", min: 40, max: 250, step: 1, default: 130, unit: "mm" },
    { key: "fullness", label: "Front fullness", group: "Shape", min: 0, max: 1, step: 0.05, default: 0.55,
      hint: "0 is a straight cone, 1 is a full dome." },
    { key: "rimRound", label: "Rim roundness", group: "Shape", min: 1, max: 40, step: 1, default: 14, unit: "mm" },
    { key: "wall", label: "Wall", group: "Shape", min: 1, max: 8, step: 0.1, default: 3, unit: "mm",
      hint: "About 3 mm gives the infill room to form a mesh." },

    { key: "puckDia", label: "Wall puck diameter", group: "Mount", min: 40, max: 200, step: 0.5, default: 110, unit: "mm" },
    { key: "collarHeight", label: "Collar length", group: "Mount", min: 4, max: 40, step: 0.5, default: 12, unit: "mm" },
    { key: "clearance", label: "Fit clearance", group: "Mount", min: 0, max: 2, step: 0.1, default: 0.4, unit: "mm" },

    { key: "diffuser", label: "Include diffuser", group: "Diffuser", type: "boolean", default: true },
    { key: "puckDepth", label: "Puck depth", group: "Diffuser", min: 10, max: 80, step: 0.5, default: 30, unit: "mm",
      hint: "How far the puck's front face stands off the wall. The diffuser sits on it." },
    { key: "globeDia", label: "Diffuser diameter", group: "Diffuser", min: 40, max: 240, step: 1, default: 118, unit: "mm",
      hint: "Must clear the front opening so the shade can slide on over it." },
    { key: "protrude", label: "Sticks out past shade", group: "Diffuser", min: 0, max: 80, step: 1, default: 28, unit: "mm" },
    { key: "domeRound", label: "Dome roundness", group: "Diffuser", min: 0, max: 1, step: 0.05, default: 0.7,
      hint: "Lower is pointier and prints with less overhang at the top." },
    { key: "globeWall", label: "Diffuser wall", group: "Diffuser", min: 0.8, max: 4, step: 0.1, default: 1.6, unit: "mm" },
    { key: "socketHole", label: "Socket hole", group: "Diffuser", min: 6, max: 50, step: 0.5, default: 10.5, unit: "mm",
      hint: "Clearance for the lamp socket's mounting thread (10.5 mm fits an M10 nipple)." },

    { key: "showMesh", label: "Show crosshatch", group: "Print preview", type: "boolean", default: true, previewOnly: true,
      hint: "Preview only. The exported file is the solid; the slicer makes the mesh." },
    { key: "meshSpacing", label: "Line spacing", group: "Print preview", min: 1.5, max: 15, step: 0.1, default: 4.5, unit: "mm",
      previewOnly: true, hint: "Grid infill spacing is about 2 × line width ÷ density (0.45 mm at 20% ≈ 4.5 mm)." },
    { key: "meshLine", label: "Line width", group: "Print preview", min: 0.3, max: 1.2, step: 0.05, default: 0.45, unit: "mm",
      previewOnly: true },
  ],

  previewPattern: (p) => (p.showMesh ? { spacing: p.meshSpacing, width: p.meshLine } : null),

  build(p) {
    const t = p.wall;
    const R = p.diameter / 2;
    const rO = p.openingDia / 2;
    const rC = p.puckDia / 2 + p.clearance + t / 2; // collar mid-wall radius
    const zR = Math.max(p.rimAt, p.collarHeight + 2);
    const H = Math.max(p.depth, zR + 5);
    const a = Math.min(p.rimRound, (zR - p.collarHeight) * 0.9, (H - zR) * 0.9);

    if (rC + t >= R) throw new Error("The puck is too wide for this diameter.");
    if (rO + t >= R) throw new Error("The front opening must be smaller than the diameter.");

    // Mid-line of the wall in (r, z), as two cubic Béziers: the back sweep from the collar out to
    // the rim (leaving the collar vertically, so there's no corner), then the front sweep in to the opening.
    const back = [
      [rC, p.collarHeight],
      [rC, p.collarHeight + Math.min(8, (zR - p.collarHeight) * 0.4)],
      [R, zR - a], // arrive at the rim heading straight out of the wall
      [R, zR],
    ];
    const front = [[R, zR], [R, zR + a], [rO + (R - rO) * p.fullness, H], [rO, H]];

    const bez = (c, u) => {
      const v = 1 - u;
      return [0, 1].map((k) => v * v * v * c[0][k] + 3 * v * v * u * c[1][k] + 3 * v * u * u * c[2][k] + u * u * u * c[3][k]);
    };
    const dbez = (c, u) => {
      const v = 1 - u;
      const d = [0, 1].map((k) => 3 * v * v * (c[1][k] - c[0][k]) + 6 * v * u * (c[2][k] - c[1][k]) + 3 * u * u * (c[3][k] - c[2][k]));
      const len = Math.hypot(d[0], d[1]) || 1;
      return [d[0] / len, d[1] / len];
    };
    // Points and tangents along one side of the wall; side +1 is the exterior, -1 the interior.
    const N = 8; // samples per curve; more only adds faces and slows the preview
    const side = (s) => {
      const pts = [];
      for (const c of [back, front]) {
        for (let i = 1; i <= N; i++) {
          const u = i / N;
          const [x, y] = bez(c, u);
          const [dx, dy] = dbez(c, u);
          pts.push({ p: [x + (s * dy * t) / 2, y - (s * dx * t) / 2], d: [dx, dy] });
        }
      }
      return pts;
    };

    const h = t / 2;
    let pen = draw([rC + h, 0]).lineTo([rC + h, p.collarHeight]);
    for (const q of side(1)) pen = pen.smoothSplineTo(q.p, { endTangent: q.d });
    const inner = side(-1).reverse();
    pen = pen.tangentArcTo(inner[0].p); // rounded front lip
    for (const q of inner.slice(1)) pen = pen.smoothSplineTo(q.p, { endTangent: [-q.d[0], -q.d[1]] });
    pen = pen.smoothSplineTo([rC - h, p.collarHeight], { endTangent: [0, -1] }).lineTo([rC - h, 0]);
    const section = pen.close(); // flat back edge sits on the wall (and the print bed)

    const shade = section.sketchOnPlane("XZ").revolve([0, 0, 1]);
    if (!p.diffuser) return shade;

    return {
      bodies: [
        { id: "shade", name: "Shade", shape: shade },
        { id: "diffuser", name: "Diffuser", shape: diffuser(p, { H, rO, t }), pattern: false },
      ],
    };
  },
};

// Dome that sits on the puck face (z = puckDepth), rises as a short cylinder, then rounds over to
// an apex `protrude` mm past the shade's front opening. Closed back with a hole for the socket.
function diffuser(p, { H, rO, t }) {
  const rb = p.globeDia / 2;
  const w = p.globeWall;
  const z0 = p.puckDepth;
  const zTop = H + p.protrude;
  if (rb > rO - t / 2 - 1) throw new Error("The diffuser is too wide to pass through the front opening.");
  if (zTop - z0 < rb * 0.3 + 5) throw new Error("The diffuser is too short. Reduce puck depth or let it stick out further.");
  if (p.socketHole / 2 > rb - w - 2) throw new Error("The socket hole is wider than the diffuser.");

  // Cap height: a full hemisphere at roundness 1, shallower below; the rest is a straight cylinder.
  const capH = Math.min(zTop - z0 - 2, rb * (0.45 + 0.55 * p.domeRound));
  const k = 0.552 * (0.6 + 0.4 * p.domeRound); // Bézier circle constant, eased for pointier domes

  const solid = (r, zb, zt) => {
    const zc = Math.max(zb + 0.5, zt - capH); // where the cylinder ends and the cap begins
    return draw([0, zb])
      .lineTo([r, zb])
      .lineTo([r, zc])
      .cubicBezierCurveTo([0, zt], [r, zc + (zt - zc) * k], [r * k * (0.4 + 0.6 * p.domeRound), zt])
      .close();
  };
  const outer = solid(rb, z0, zTop);
  const inner = solid(rb - w, z0 + w, zTop - w);
  const hole = drawRectangle(p.socketHole / 2, w + 2).translate(p.socketHole / 4, z0 + w / 2);
  return outer.cut(inner).cut(hole).sketchOnPlane("XZ").revolve([0, 0, 1]);
}
