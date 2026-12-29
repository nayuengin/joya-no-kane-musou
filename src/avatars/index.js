import * as T from "three";
import { skeleton } from "../rig.js";
import { heroSurface } from "../surface.js";
import { fitSleeves } from "./sleeves.js";
import { forge, gearOf } from "./forge.js";

const cache = new Map();
const waiting = new Map();
let worker;

function receive({ data: { heroId, key, attributes, userData, index, sphere, image, failure } }) {
  if (failure) { console.warn("Figure worker", failure); giveUp(); return; }
  if (!cache.has(key)) {
    const g = new T.BufferGeometry();
    for (const [name, array, size] of attributes) g.setAttribute(name, new T.BufferAttribute(array, size));
    g.userData = userData;
    g.boundingSphere = new T.Sphere().copy(sphere);
    if (image) {
      const map = new T.DataTexture(new Uint8Array(image.data.buffer), image.width, image.height);
      map.generateMipmaps = true;
      map.minFilter = T.LinearMipmapLinearFilter;
      map.magFilter = T.LinearFilter;
      applyPaint(key, map);
    }
    cache.set(key, g.setIndex(new T.BufferAttribute(index, 1)));
  }
  // The gear follows the figure.
  if (key !== heroId) waiting.get(heroId).done();
}

// Without a working worker every request resolves at once and geometry() below builds the figure in place.
function giveUp() {
  worker?.terminate();
  worker = null;
  for (const job of waiting.values()) job.done();
}

// The painted sheet of a figure or its gear; it stays plain grey until the picture arrives.
const outfits = new Map();
export function outfit(key) {
  if (!outfits.has(key)) {
    const map = new T.DataTexture(new Uint8Array([150, 146, 158, 255]), 1, 1);
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    outfits.set(key, heroSurface(map));
  }
  return outfits.get(key);
}

async function paint(key) {
  const map = new T.Texture(await new T.ImageBitmapLoader().loadAsync(`/avatars/${key}.webp`));
  map.flipY = false;
  applyPaint(key, map);
}

function applyPaint(key, map) {
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  outfit(key).map = map;
}

// Build a figure off the main thread and fetch its paint.
export function prepareHero(heroId) {
  if (!waiting.has(heroId)) {
    let done;
    const built = new Promise(resolve => { done = resolve; });
    const ready = built.then(() => Promise.all([heroId, gearOf(heroId)].map(key => {
      if (outfit(key).map.image.width === 1) return paint(key).catch(e => console.info("Figure stays unpainted", e.name));
    })));
    waiting.set(heroId, { ready: Promise.race([ready, new Promise(resolve => setTimeout(resolve, 8000))]), done });
    try {
      if (worker === undefined) {
        worker = new Worker("/forge.js");
        worker.onmessage = receive;
        worker.onerror = giveUp;
      }
      if (worker) worker.postMessage(heroId); else done();
    } catch (e) {
      console.info("Figures are built on the main thread", e.name);
      giveUp();
    }
  }
  return waiting.get(heroId).ready;
}

function geometry(key) {
  if (!cache.has(key)) cache.set(key, forge(key));
  return cache.get(key);
}

function dress(heroId, material) {
  const rig = skeleton(heroId);
  for (const key of [heroId, gearOf(heroId)]) {
    const mesh = new T.SkinnedMesh(geometry(key), material ?? outfit(key));
    mesh.frustumCulled = false;
    // Sorting only needs a center. Avoid CPU skinning every vertex on the first hero and ghost draws.
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
    mesh.bind(rig.frame, new T.Matrix4());
    rig.root.add(mesh);
    if (key === "miko") rig.fitSleeves = fitSleeves(rig, mesh);
  }
  return rig;
}

export const heroRig = heroId => dress(heroId);
export const heroGhost = dress;

export function copyHeroPose(from, to) {
  to.root.position.copy(from.root.position);
  to.root.quaternion.copy(from.root.quaternion);
  from.bones.forEach((b, i) => {
    to.bones[i].position.copy(b.position);
    to.bones[i].quaternion.copy(b.quaternion);
    to.bones[i].scale.copy(b.scale);
  });
  to.fitSleeves?.();
}
