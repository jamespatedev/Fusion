import { models } from "./models/index.js";
import { createViewer } from "./viewer.js";

const $ = (id) => document.getElementById(id);
const viewer = createViewer($("viewport"));
const worker = new Worker(new URL("./cad.worker.js", import.meta.url), { type: "module" });

let model = models[0];
let params = {};
let seq = 0;
let shownSeq = 0;
let needsFrame = true;
let busyTimer;

// URL holds only values that differ from defaults: #lampshade?twist=90&sides=6
function readHash() {
  const [id, query = ""] = location.hash.slice(1).split("?");
  const m = models.find((m) => m.id === id) || models[0];
  const q = new URLSearchParams(query);
  const p = {};
  for (const def of m.params) {
    p[def.key] = def.default;
    if (q.has(def.key)) {
      const raw = q.get(def.key);
      p[def.key] = def.type === "boolean" ? raw === "1" : Number(raw);
      if (def.type !== "boolean" && !Number.isFinite(p[def.key])) p[def.key] = def.default;
    }
  }
  return { m, p };
}

function writeHash() {
  const q = new URLSearchParams();
  for (const def of model.params) {
    const v = params[def.key];
    if (v !== def.default) q.set(def.key, def.type === "boolean" ? (v ? "1" : "0") : String(v));
  }
  const s = q.toString();
  history.replaceState(null, "", `#${model.id}${s ? "?" + s : ""}`);
}

function isCustom() {
  return model.params.some((d) => params[d.key] !== d.default);
}

// ---- Parameter form, generated from the model definition ----
function renderForm() {
  const form = $("params");
  form.replaceChildren();
  const groups = new Map();
  for (const def of model.params) {
    const g = def.group || "Parameters";
    if (!groups.has(g)) {
      const fs = document.createElement("fieldset");
      const lg = document.createElement("legend");
      lg.textContent = g;
      fs.append(lg);
      groups.set(g, fs);
      form.append(fs);
    }
    groups.get(g).append(renderParam(def));
  }
  $("description").textContent = model.description || "";
  $("tb-part").textContent = model.name;
}

function renderParam(def) {
  const row = document.createElement("div");
  row.className = "param";
  row.dataset.key = def.key;
  const id = `p-${def.key}`;
  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = def.label;
  row.append(label);

  if (def.type === "boolean") {
    const wrap = document.createElement("span");
    wrap.className = "toggle";
    const cb = Object.assign(document.createElement("input"), { type: "checkbox", id, checked: params[def.key] });
    cb.addEventListener("change", () => set(def.key, cb.checked));
    wrap.append(cb, document.createElement("span"));
    row.append(wrap);
  } else {
    const value = document.createElement("div");
    value.className = "value";
    const num = Object.assign(document.createElement("input"), {
      type: "number", id, step: def.step ?? "any", value: params[def.key], inputMode: "decimal",
    });
    num.setAttribute("aria-describedby", `${id}-unit`);
    const unit = Object.assign(document.createElement("span"), { className: "unit", id: `${id}-unit`, textContent: def.unit || "" });
    value.append(num, unit);
    const range = Object.assign(document.createElement("input"), {
      type: "range", min: def.min, max: def.max, step: def.step ?? "any", value: params[def.key], tabIndex: -1,
    });
    range.setAttribute("aria-hidden", "true");
    const fill = () => range.style.setProperty("--fill", `${((range.value - def.min) / (def.max - def.min)) * 100}%`);
    fill();
    range.addEventListener("input", () => {
      num.value = range.value;
      fill();
      set(def.key, Number(range.value));
    });
    // Typed values may go past the slider range on purpose.
    num.addEventListener("change", () => {
      const v = Number(num.value);
      if (!Number.isFinite(v) || num.value === "") return (num.value = params[def.key]);
      range.value = v;
      fill();
      set(def.key, v);
    });
    row.append(value, range);
  }
  if (def.hint) {
    const hint = Object.assign(document.createElement("p"), { className: "hint", textContent: def.hint });
    row.append(hint);
  }
  row.classList.toggle("changed", params[def.key] !== def.default);
  return row;
}

function set(key, value) {
  params[key] = value;
  const def = model.params.find((d) => d.key === key);
  document.querySelector(`.param[data-key="${key}"]`)?.classList.toggle("changed", value !== def.default);
  writeHash();
  // Preview-only settings (like the print pattern) don't change geometry, so skip the rebuild.
  if (def.previewOnly) applyPattern();
  else requestBuild();
}

function applyPattern() {
  viewer.setPattern(model.previewPattern ? model.previewPattern(params) : null);
}

// ---- Worker round trips ----
function requestBuild() {
  const s = ++seq;
  worker.postMessage({ type: "build", modelId: model.id, params, seq: s });
  clearTimeout(busyTimer);
  busyTimer = setTimeout(() => {
    if (shownSeq < s) {
      document.querySelector(".titleblock").classList.add("tb-busy");
      $("tb-time").textContent = "Rebuilding";
    }
  }, 150);
}

const pendingExports = new Map();
function requestExport(format, button, bodyId) {
  const s = ++seq;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = format === "step" ? "Preparing STEP" : "Preparing STL";
  pendingExports.set(s, () => {
    button.disabled = false;
    button.textContent = label;
  });
  worker.postMessage({ type: "export", modelId: model.id, params, format, bodyId, seq: s });
}

worker.onmessage = ({ data }) => {
  if (data.type === "mesh") {
    if (data.seq < shownSeq) return;
    shownSeq = data.seq;
    const box = viewer.setMesh(data.mesh);
    renderStlButtons(data.mesh.groups);
    if (needsFrame) viewer.frame(), (needsFrame = false);
    const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z]
      .map((v) => (Math.round(v * 10) / 10).toString());
    $("tb-size").textContent = size.join(" × ");
    $("error").hidden = true;
    if (data.seq === seq || !pendingExports.size) {
      document.querySelector(".titleblock").classList.remove("tb-busy");
      $("tb-time").textContent = `${(data.ms / 1000).toFixed(2)} s`;
    }
  } else if (data.type === "file") {
    pendingExports.get(data.seq)?.();
    pendingExports.delete(data.seq);
    const body = data.format === "stl" && stlBodies.length > 1 ? `-${data.bodyId}` : "";
    const name = `${model.id}${body}${isCustom() ? "-" + hashParams() : ""}.${data.format}`;
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data.blob), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    note(data.fused ? `Saved ${name}.` : `Saved ${name}. The parts couldn't be merged, so the file has separate bodies.`);
  } else if (data.type === "error") {
    if (data.job === "export") {
      pendingExports.get(data.seq)?.();
      pendingExports.delete(data.seq);
      note(`Export failed: ${data.message}`);
      return;
    }
    shownSeq = Math.max(shownSeq, data.seq);
    document.querySelector(".titleblock").classList.remove("tb-busy");
    $("tb-time").textContent = "Failed";
    $("error").textContent = `Couldn't build this shape: ${data.message} The preview shows the last good version.`;
    $("error").hidden = false;
  }
};
worker.onerror = (e) => {
  $("error").textContent = `The CAD engine failed to start: ${e.message || "unknown error"}. Reload the page.`;
  $("error").hidden = false;
};

// One STL button per body: multi-body designs print each piece separately.
let stlBodies = [];
function renderStlButtons(groups) {
  const ids = groups.map((g) => g.id);
  if (ids.join() === stlBodies.join()) return;
  stlBodies = ids;
  $("dl-step").style.gridColumn = groups.length > 1 ? "1 / -1" : "";
  const wrap = $("stl-group");
  wrap.replaceChildren(
    ...groups.map((g) => {
      const b = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: groups.length > 1 ? `STL: ${g.name}` : "Download STL",
      });
      b.addEventListener("click", () => requestExport("stl", b, g.id));
      return b;
    })
  );
}

function hashParams() {
  let h = 0;
  for (const c of location.hash) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h.toString(36).slice(0, 5);
}

let noteTimer;
function note(text) {
  $("note").textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => ($("note").textContent = ""), 6000);
}

// ---- Wiring ----
function load() {
  const { m, p } = readHash();
  const switched = m !== model || !Object.keys(params).length;
  model = m;
  params = p;
  $("model").value = m.id;
  renderForm();
  applyPattern();
  if (switched) needsFrame = true;
  writeHash();
  requestBuild();
}

for (const m of models) $("model").append(new Option(m.name, m.id));
$("model").addEventListener("change", (e) => {
  location.hash = e.target.value;
});
window.addEventListener("hashchange", load);

$("dl-step").addEventListener("click", (e) => requestExport("step", e.currentTarget));
$("frame").addEventListener("click", () => viewer.frame());
$("reset").addEventListener("click", () => {
  history.replaceState(null, "", `#${model.id}`);
  load();
});
$("copy-link").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    note("Link copied. It reopens this exact shape.");
  } catch {
    note(location.href);
  }
});

load();
