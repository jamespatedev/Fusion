import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// Z-up viewport matching Fusion's default orientation.
export function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 20000);
  camera.up.set(0, 0, 1);
  camera.position.set(400, -500, 350);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(1, -1.4, 2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.5);
  rim.position.set(-1.5, 1, 0.5);
  scene.add(rim);

  const bodyMat = new THREE.MeshStandardMaterial({
    roughness: 0.62, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85 });

  let grid = null;
  function applyTheme() {
    const c = getComputedStyle(document.documentElement);
    const v = (n) => new THREE.Color(c.getPropertyValue(n).trim());
    bodyMat.color = v("--model");
    edgeMat.color = v("--model-edge");
    if (grid) {
      grid.material.color = v("--grid");
    }
  }

  const body = new THREE.Mesh(new THREE.BufferGeometry(), bodyMat);
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMat);
  scene.add(body, edges);

  function makeGrid(size) {
    if (grid) scene.remove(grid), grid.geometry.dispose();
    const step = size > 600 ? 50 : 10;
    const extent = Math.ceil((size * 1.6) / step) * step;
    grid = new THREE.GridHelper(extent, extent / step);
    grid.rotation.x = Math.PI / 2;
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    scene.add(grid);
    applyTheme();
  }

  function setMesh({ vertices, normals, triangles, edges: lines }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    g.setIndex(new THREE.BufferAttribute(triangles, 1));
    g.computeBoundingBox();
    body.geometry.dispose();
    body.geometry = g;
    const e = new THREE.BufferGeometry();
    e.setAttribute("position", new THREE.BufferAttribute(lines, 3));
    edges.geometry.dispose();
    edges.geometry = e;
    return g.boundingBox;
  }

  function frame() {
    const box = body.geometry.boundingBox;
    if (!box) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = size.length() / 2;
    // Fit against whichever field of view is tighter (portrait phones are width-bound).
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    const dist = (radius / Math.sin(Math.min(vHalf, hHalf))) * 1.08;
    const dir = new THREE.Vector3(0.62, -0.78, 0.5).normalize();
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = dist / 100;
    camera.far = dist * 20;
    camera.updateProjectionMatrix();
    makeGrid(Math.max(size.x, size.y));
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  applyTheme();

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  return { setMesh, frame, applyTheme };
}
