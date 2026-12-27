import * as T from "three";
import { atlas } from "../atlas.js";
import { skeleton } from "../rig.js";
import { heroInk, heroSurface } from "../surface.js";
import { books, forge } from "./forge.js";

const cache = new Map();
const waiting = new Map();
let worker;

function receive({ data: { heroId, attributes, index } }) {
  if (!cache.has(heroId)) {
    const g = new T.BufferGeometry();
    for (const [name, array, size] of attributes) g.setAttribute(name, new T.BufferAttribute(array, size));
    cache.set(heroId, g.setIndex(new T.BufferAttribute(index, 1)));
  }
  waiting.get(heroId).done();
}

// Without a working worker every request resolves at once and geometry() below builds the figure in place.
function giveUp() {
  worker?.terminate();
  worker = null;
  for (const job of waiting.values()) job.done();
}

// Build a figure off the main thread.
export function prepareHero(heroId) {
  if (!waiting.has(heroId)) {
    let done;
    waiting.set(heroId, { ready: new Promise(resolve => { done = resolve; }), done });
    // A stalled download must not hold the game.
    setTimeout(done, 8000);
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

function geometry(heroId) {
  if (!cache.has(heroId)) cache.set(heroId, forge(heroId));
  return cache.get(heroId);
}

function dress(rig, material) {
  const mesh = new T.SkinnedMesh(geometry(rig.heroId), material);
  mesh.frustumCulled = false;
  mesh.bind(rig.frame, new T.Matrix4());
  rig.root.add(mesh);
  return mesh;
}

export function heroRig(heroId) {
  const rig = skeleton(heroId);
  dress(rig, heroSurface(heroId, () => atlas(books[heroId].paint)));
  dress(rig, heroInk);
  return rig;
}

export function heroGhost(heroId, material) {
  const rig = skeleton(heroId);
  dress(rig, material);
  return rig;
}

export function copyHeroPose(from, to) {
  to.root.position.copy(from.root.position);
  to.root.quaternion.copy(from.root.quaternion);
  from.bones.forEach((b, i) => {
    to.bones[i].position.copy(b.position);
    to.bones[i].quaternion.copy(b.quaternion);
    to.bones[i].scale.copy(b.scale);
  });
}
