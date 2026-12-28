import * as T from "three";
import { skeleton } from "../rig.js";
import { heroSurface } from "../surface.js";
import { forge, gearOf } from "./forge.js";

const cache = new Map();
const waiting = new Map();
let worker;

function receive({ data: { heroId, key, attributes, index } }) {
  if (!cache.has(key)) {
    const g = new T.BufferGeometry();
    for (const [name, array, size] of attributes) g.setAttribute(name, new T.BufferAttribute(array, size));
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
    const painted = Promise.all([heroId, gearOf(heroId)].map(paint)).catch(e => console.info("Figure stays unpainted", e.name));
    waiting.set(heroId, { ready: Promise.race([Promise.all([built, painted]), new Promise(resolve => setTimeout(resolve, 8000))]), done });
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
    mesh.bind(rig.frame, new T.Matrix4());
    rig.root.add(mesh);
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
}
