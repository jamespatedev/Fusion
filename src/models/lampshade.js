import { drawPolysides, drawCircle, drawRectangle, makeSolid } from "replicad";

export default {
  id: "lampshade",
  name: "Twisted lampshade",
  updated: "2026-10-12",
  description:
    "Faceted pendant shade with a twist and bulge, and a spider/uno fitter ring at the top. Print it upside down.",
  params: [
    { key: "height", label: "Height", group: "Shape", min: 80, max: 400, step: 1, default: 200, unit: "mm" },
    { key: "bottomRadius", label: "Bottom radius", group: "Shape", min: 40, max: 250, step: 1, default: 110, unit: "mm" },
    { key: "topRadius", label: "Top radius", group: "Shape", min: 35, max: 250, step: 1, default: 70, unit: "mm" },
    { key: "bulge", label: "Bulge", group: "Shape", min: -40, max: 60, step: 1, default: 15, unit: "mm" },
    { key: "sides", label: "Facets", group: "Shape", min: 3, max: 24, step: 1, default: 8 },
    { key: "twist", label: "Twist", group: "Shape", min: -180, max: 180, step: 1, default: 60, unit: "°" },
    { key: "sections", label: "Smoothness", group: "Shape", min: 2, max: 24, step: 1, default: 10,
      hint: "Loft sections. Higher follows the bulge more closely but rebuilds slower." },
    { key: "wall", label: "Wall", group: "Shape", min: 0.8, max: 5, step: 0.1, default: 1.6, unit: "mm" },

    { key: "fitter", label: "Fitter ring", group: "Fitter", type: "boolean", default: true },
    { key: "holeDia", label: "Hole diameter", group: "Fitter", min: 10, max: 60, step: 0.1, default: 40.5, unit: "mm",
      hint: "Measure the socket's shade-ring thread and add about 0.5 mm." },
    { key: "ringOD", label: "Ring diameter", group: "Fitter", min: 20, max: 90, step: 0.5, default: 58, unit: "mm" },
    { key: "ringThick", label: "Ring thickness", group: "Fitter", min: 1.5, max: 8, step: 0.1, default: 3, unit: "mm" },
    { key: "spokes", label: "Spokes", group: "Fitter", min: 2, max: 8, step: 1, default: 3 },
    { key: "spokeWidth", label: "Spoke width", group: "Fitter", min: 3, max: 20, step: 0.5, default: 8, unit: "mm" },
  ],

  build(p) {
    const H = p.height;
    const n = Math.round(p.sides);
    const radiusAt = (t) =>
      p.bottomRadius + (p.topRadius - p.bottomRadius) * t + p.bulge * Math.sin(Math.PI * t);
    const twistAt = (t) => p.twist * t; // degrees
    // Circumradius inset that gives a wall of p.wall measured across the flats.
    const inset = p.wall / Math.cos(Math.PI / n);

    const count = Math.max(2, Math.round(p.sections));
    const ts = Array.from({ length: count + 1 }, (_, i) => i / count);
    for (const t of ts) {
      if (radiusAt(t) - inset < 5) throw new Error("The shade gets too narrow for the wall. Reduce the inward bulge or wall.");
    }

    // drawPolysides puts a vertex at 0°; rotating by the twist keeps vertex order consistent.
    const polygon = (t, r) => drawPolysides(r, n).rotate(twistAt(t), [0, 0]);
    const sideShell = (ins) => {
      const sk = ts.map((t) => polygon(t, radiusAt(t) - ins).sketchOnPlane("XY", t * H));
      return sk[0].loftWith(sk.slice(1), { ruled: false }, true);
    };
    const endCap = (t) =>
      polygon(t, radiusAt(t))
        .cut(polygon(t, radiusAt(t) - inset))
        .sketchOnPlane("XY", t * H)
        .faces();

    // Sewing the wall from faces is ~15x faster than cutting one loft from another.
    const shade = makeSolid([sideShell(0), sideShell(inset), endCap(0), endCap(1)]);
    if (!p.fitter) return shade;

    const zRing = H - p.ringThick;
    const tMid = (H - p.ringThick / 2) / H;
    const r0 = p.ringOD / 2 - 2;
    // Spokes aim at facet centers and stop inside the wall.
    const r1 = radiusAt(tMid) * Math.cos(Math.PI / n) - 0.3;
    let plate = drawCircle(p.ringOD / 2).cut(drawCircle(p.holeDia / 2));
    if (r1 > r0) {
      const spokes = Math.round(p.spokes);
      for (let s = 0; s < spokes; s++) {
        const k = Math.round((s * n) / spokes);
        const angle = twistAt(tMid) + 180 / n + (360 * k) / n;
        plate = plate.fuse(
          drawRectangle(r1 - r0, p.spokeWidth).translate((r0 + r1) / 2, 0).rotate(angle, [0, 0])
        );
      }
    }
    const fitter = plate.sketchOnPlane("XY", zRing).extrude(p.ringThick);

    // Returning parts lets the preview skip the slow boolean; export fuses them.
    return [shade, fitter];
  },
};
