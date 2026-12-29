import * as T from "three";
import {
  bell, installModels, bellOutlineGeometry, bellPose, bellVeilMaterial, fanVeilMaterial, outlineMaterial,
} from "./models.js";
import { copyHeroPose, heroGhost, heroRig, prepareHero } from "./avatars/index.js";
import { pose } from "./motion.js";
import { getHero } from "./heroes.js";
import { halo, stage } from "./stage.js";
import { DEFAULT_HERO, GOAL, HERO_IDS, LIMIT } from "./rules.js";
import { effects } from "./effects.js";
import { telegraphs } from "./telegraphs.js";

function instances(parent, geometry, material, size) {
  const batch = new T.InstancedMesh(geometry, material, size);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.frustumCulled = false;
  parent.add(batch);
  return batch;
}

function shareBellGeometry(base) {
  const g = new T.BufferGeometry();
  g.setIndex(base.index);
  g.setAttribute("position", base.attributes.position);
  g.setAttribute("normal", base.attributes.normal);
  g.setAttribute("color", base.attributes.color);
  return g;
}

const { sin, cos } = Math;

// Standing height and turning radius with gear, in metres.
const PORTRAIT = { kitsune: [1.75, 1.08], oni: [2.46, .80], tengu: [1.99, .99], miko: [2.04, .69] };

let warmPromise;
let slot = Promise.resolve();
let resumeAt = 0;
export function deferPreparation(ms = 200) {
  resumeAt = performance.now() + ms;
}
const nextFrame = () => slot = slot.then(() => new Promise(resolve => {
  requestAnimationFrame(function run(now) {
    if (now < resumeAt) requestAnimationFrame(run);
    else resolve();
  });
}));
const progress = fraction => {
  const path = document.querySelector(".loading path");
  if (path) path.style.strokeDashoffset = 1 - fraction;
};

// Prepare the idle roster one by one; stop as soon as a battle begins.
export async function warmRoster(view, ids, active) {
  for (const id of ids) {
    if (!active()) return;
    await view.warmHero(id);
  }
}

async function loadScenery() {
  const worker = new Worker("/scenery.js");
  try {
    const { art, models, failure } = await new Promise((resolve, reject) => {
      worker.onmessage = e => resolve(e.data);
      worker.onerror = reject;
    });
    if (failure) throw Error(failure);
    for (const [key, [index, pos, normal, color]] of Object.entries(models)) {
      models[key] = new T.BufferGeometry().setIndex(new T.BufferAttribute(index, 1))
        .setAttribute("position", new T.BufferAttribute(pos, 3))
        .setAttribute("normal", new T.BufferAttribute(normal, 3))
        .setAttribute("color", new T.BufferAttribute(color, 3));
    }
    installModels(models);
    for (const [key, image] of Object.entries(art)) {
      const map = art[key] = new T.DataTexture(image.data, image.width, image.height);
      map.flipY = image.flipY;
      map.generateMipmaps = true;
      map.minFilter = T.LinearMipmapLinearFilter;
      map.magFilter = T.LinearFilter;
      // Reserve anisotropic filtering for the receding paving. The other maps are soft or face the camera.
      if (key === "courtyard") map.anisotropy = 2;
      map.colorSpace = T.SRGBColorSpace;
      map.needsUpdate = true;
    }
    return { ...art, models };
  } finally {
    worker.terminate();
  }
}

async function createView(initialHero, renderer, sceneryReady) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54, 1, .08, 140);
  const pixelLimit = matchMedia("(pointer: coarse)").matches ? 1.2 : 1.65;
  let viewW, viewH, pixelRatio, inBattle = false;
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const budget = inBattle ? 1360 * 765 : 1920 * 1080;
    const ratio = Math.min(devicePixelRatio, pixelLimit, Math.sqrt(budget / (w * h)));
    if (w !== viewW || h !== viewH || ratio !== pixelRatio) {
      if (ratio !== 1 || renderer.getPixelRatio() !== 1 || renderer.domElement.width !== w || renderer.domElement.height !== h) {
        renderer.setDrawingBufferSize(w, h, ratio);
      }
      viewW = w;
      viewH = h;
      pixelRatio = ratio;
    }
    camera.aspect = w / h;
    camera.fov = camera.aspect < .87 ? 72 : 58;
    camera.updateProjectionMatrix();
  }

  // Allocate the drawing buffer before the first uploads can queue GPU work.
  resize();
  const afterglow = new T.MeshBasicMaterial({
    color: 0x53eaff, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });

  // On-demand per-hero rig cache: only the active hero is ever constructed on boot.
  const heroRigs = new Map();
  const ghostRigs = new Map();
  let hero = null, ghostRig = null;

  // Keep the full painted atlas. Sending one large ImageBitmap can synchronously drain the GPU queue.
  async function upload(map) {
    const { width, height, data } = map.image;
    if (!data || data.byteLength <= 3 * 1024 * 1024) {
      await nextFrame();
      renderer.initTexture(map);
      return;
    }
    const stride = Math.floor((2 * 1024 * 1024) / (width * 4));
    const dest = new T.Vector2();
    await nextFrame();
    map.source.dataReady = map.mipmapsAutoUpdate = false;
    renderer.initTexture(map);
    map.source.dataReady = true;
    for (let y = 0; y < height; y += stride) {
      await nextFrame();
      const rows = Math.min(stride, height - y);
      const pixels = data.subarray(y * width * 4, (y + rows) * width * 4);
      map.mipmapsAutoUpdate = y + rows === height;
      renderer.copyTextureToTexture(new T.DataTexture(pixels, width, rows), map, null, dest.set(0, y));
    }
  }

  const uploads = new Map();
  function warmHero(id) {
    if (!uploads.has(id)) {
      uploads.set(id, nextFrame().then(async () => {
        await prepareHero(id);
        await nextFrame();
        if (!heroRigs.has(id)) heroRigs.set(id, heroRig(id));
        await nextFrame();
        if (!ghostRigs.has(id)) ghostRigs.set(id, heroGhost(id, afterglow));
        for (const mesh of heroRigs.get(id).root.children) {
          if (mesh.isSkinnedMesh) await upload(mesh.material.map);
        }
      }));
    }
    return uploads.get(id);
  }

  function setHero(heroId = DEFAULT_HERO) {
    if (hero?.heroId === heroId) return;
    // Three updates world matrices even on invisible branches.
    if (hero) scene.remove(hero.root, ghostRig.root);
    let nextHero = heroRigs.get(heroId);
    if (!nextHero) {
      nextHero = heroRig(heroId);
      heroRigs.set(heroId, nextHero);
    }
    let nextGhost = ghostRigs.get(heroId);
    if (!nextGhost) {
      nextGhost = heroGhost(heroId, afterglow);
      ghostRigs.set(heroId, nextGhost);
    }
    hero = nextHero;
    ghostRig = nextGhost;
    scene.add(hero.root, ghostRig.root);
    ghostRig.root.visible = false;
    afterglow.color.setHex(getHero(heroId).ghostTint);
  }

  const [{ courtyard, mist, valley, hall, models, ...art }] = await Promise.all([sceneryReady, warmHero(initialHero)]);
  progress(.32);
  await nextFrame();
  setHero(initialHero);
  // Forge the other heroes off-thread while we assemble the stage.
  for (const id of HERO_IDS.slice().reverse()) {
    if (id === initialHero) continue;
    await nextFrame();
    if (document.getElementById("title").inert) break;
    prepareHero(id);
  }
  const glow = halo();
  await nextFrame();
  const environment = await stage(scene, glow, courtyard, mist, [valley, hall], nextFrame);
  await nextFrame();

  const bells = {}, batches = [];
  const initColor = new T.Color(0xffffff);
  for (const kind of ["circle", "fan", "line", "donut"]) {
    await nextFrame();
    const mesh = bell(kind).children[0];
    mesh.geometry.computeBoundingSphere();
    const veil = kind === "fan" ? fanVeilMaterial : bellVeilMaterial;
    const bodyGeo = kind === "fan" ? shareBellGeometry(mesh.geometry) : mesh.geometry;
    const nearGeo = kind === "fan" ? shareBellGeometry(mesh.geometry) : mesh.geometry;
    const body = instances(scene, bodyGeo, mesh.material, LIMIT * 2);
    const near = instances(scene, nearGeo, veil, LIMIT * 2);
    if (kind === "fan") {
      for (const batch of [body, near]) {
        const opening = new T.InstancedBufferAttribute(new Float32Array(LIMIT * 2), 1);
        opening.setUsage(T.DynamicDrawUsage);
        batch.geometry.setAttribute("opening", opening);
      }
    }
    const ink = instances(scene, bellOutlineGeometry(kind), outlineMaterial, LIMIT * 2);
    body.setColorAt(0, initColor);
    near.setColorAt(0, initColor);
    body.count = near.count = ink.count = 0;
    body.visible = near.visible = ink.visible = false;
    bells[kind] = { body, near, ink, sphere: mesh.geometry.boundingSphere };
    batches.push(body, near, ink);
  }

  const eyes = instances(scene, new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map: glow, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
  }), LIMIT * 2);
  eyes.setColorAt(0, initColor);
  eyes.count = 0;
  eyes.visible = false;

  const floorShadow = instances(scene, new T.PlaneGeometry(), new T.MeshBasicMaterial({
    color: 0x101035, transparent: true, opacity: .86, depthWrite: false, map: glow,
  }), LIMIT * 2 + 24);
  for (let i = 0; i < LIMIT * 2 + 24; i++) floorShadow.setColorAt(i, initColor);
  floorShadow.instanceColor.needsUpdate = true;
  floorShadow.count = 0;
  floorShadow.visible = false;

  const zones = telegraphs(scene);

  const reticle = document.querySelector("#reticle");
  const numbers = document.querySelector("#numbers");
  const labels = (numbers.transferControlToOffscreen?.() ?? numbers).getContext("2d");
  const flashEl = document.querySelector("#flash");
  const matrix = new T.Matrix4(), angles = new T.Euler(0, 0, 0, "YXZ"), scaleVector = new T.Vector3();
  const colors = new Map(), look = new T.Vector3(), project = new T.Vector3();
  const tempGlyph = new T.Vector3();
  const frustum = new T.Frustum(), bounds = new T.Sphere();
  const flying = [], words = [], faces = [], occupied = [];
  let dirty = false, labelWidth, labelHeight;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  await nextFrame();
  const vfx = await effects(scene, glow, instances, imprint, reduced, floorShadow, art, models, nextFrame);
  await nextFrame();
  let kick = 0, previous, ghostActive = false, distance = 8.1, lastBell, chime;
  let impactFlash = 0, vignette;

  function clearLabels() {
    if (labelWidth !== viewW || labelHeight !== viewH) {
      labelWidth = viewW;
      labelHeight = viewH;
      const scale = Math.min(1, pixelRatio);
      labels.canvas.width = Math.round(viewW * scale);
      labels.canvas.height = Math.round(viewH * scale);
      labels.scale(labels.canvas.width / viewW, labels.canvas.height / viewH);
      labels.textAlign = "center";
      labels.textBaseline = "middle";
      labels.lineJoin = "round";
    } else if (dirty) labels.clearRect(0, 0, viewW, viewH);
    dirty = false;
    occupied.length = faces.length = 0;
  }

  function warning(x, y, remaining) {
    const scale = Math.max(.001, Math.abs(x), Math.abs(y));
    const left = T.MathUtils.clamp((.5 + .46 * x / scale) * viewW, 23, viewW - 23);
    let top = (.48 - .34 * y / scale) * viewH;
    if (camera.aspect < .87 || viewH <= 600) top = T.MathUtils.clamp(top, viewH * .32, viewH * .695);
    if (left < 130 && top > .36 * viewH && top < .56 * viewH) top = .57 * viewH;
    dirty = true;
    labels.save();
    labels.translate(left, top);
    labels.rotate(Math.atan2(-34 * y, 46 * x * camera.aspect));
    if (remaining < .2) labels.scale(1.4, 1.4);
    labels.beginPath();
    labels.moveTo(-13, -10);
    labels.lineTo(14, 0);
    labels.lineTo(-13, 10);
    labels.lineTo(-6, 0);
    labels.closePath();
    labels.lineWidth = 2;
    labels.strokeStyle = "#ffe3a0";
    labels.fillStyle = "#ee1706";
    labels.fill();
    labels.stroke();
    labels.restore();
  }

  function drawWords(dt, cleared, portrait) {
    const small = viewH <= 600;
    const top = portrait ? 226 : small ? 116 : 206;
    const bottom = viewH - (portrait ? 260 : small ? 105 : 132);
    const margin = portrait ? 68 : small ? viewW * .25 : 138;
    words.sort((a, b) => Number(a.type !== "soul") - Number(b.type !== "soul") || b.t - a.t);
    for (let i = 0; i < words.length; i++) {
      const w = words[i], name = w.type === "soul", heavy = w.type === "critical";
      w.t -= dt;
      if (w.t <= 0 || (cleared && !name)) { words.splice(i--, 1); continue; }
      project.set(w.x, w.y + (name ? (.6 - w.t) * 2.35 : .85 - w.t), w.z).project(camera);
      if (project.z > 1) continue;
      const size = name ? T.MathUtils.clamp(Math.min(viewW * .021, viewH * .038), 20, 36) :
        T.MathUtils.clamp(viewW * (heavy ? .0325 : .025), heavy ? 28 : 20, heavy ? 54 : 44) *
          (reduced.matches ? 1 : 1 + Math.max(0, w.t - .6) * 2);
      labels.font = name ? "400 " + size + "px Yuji, serif" : "700 " + size + "px Oswald, sans-serif";
      if (w.size !== size) {
        w.size = size;
        w.metrics = labels.measureText(w.value);
      }
      const m = w.metrics;
      const half = Math.max(m.actualBoundingBoxLeft, m.actualBoundingBoxRight) + 4;
      const high = Math.max(m.actualBoundingBoxAscent, m.actualBoundingBoxDescent) + 4;
      let x = T.MathUtils.clamp((1 + project.x) * viewW / 2, margin + half, viewW - half - 8);
      const y = (1 - project.y) * viewH / 2;
      const step = 2 * high + 8;
      const clear = cy => cy - high >= top && cy + high <= bottom &&
        !occupied.some(r => Math.abs(r.x - x) < half + r.half + 8 && Math.abs(r.y - cy) < high + r.high + 8) &&
        (!name || !faces.some(f => Math.hypot(Math.max(0, Math.abs(f.x - x) - half),
          Math.max(0, Math.abs(f.y - cy) - high)) < 96));
      let cy = name ? T.MathUtils.clamp(y, top + high, bottom - high) : y;
      if (!clear(cy)) {
        if (!name) continue;
        // On short screens the hero and the bell can block the entire column.
        const heroX = faces.at(-1).x;
        const offset = (x < heroX ? -1 : 1) * (half + 98);
        cy = Infinity;
        for (const column of small ? [x, heroX + offset, heroX - offset] : [x]) {
          if (column < margin + half || column > viewW - half - 8) continue;
          x = column;
          cy = top + high;
          while (cy <= bottom - high && !clear(cy)) cy += step;
          if (cy <= bottom - high) break;
        }
        if (cy > bottom - high) continue;
      }
      occupied.push({ x, y: cy, half, high });
      labels.globalAlpha = Math.min(1, w.t * 7);
      labels.fillStyle = name || heavy ? "#ffe3a0" : "#eaf2ff";
      labels.strokeStyle = "#05060f";
      labels.lineWidth = 5;
      labels.strokeText(w.value, x, cy);
      labels.fillText(w.value, x, cy);
      dirty = true;
    }
    labels.globalAlpha = 1;
  }

  function imprint(batch, x, y, z, sx, sy, sz, rx, ry, rz, tint, orientation) {
    if (batch.count === batch.instanceMatrix.count) return;
    if (orientation) matrix.makeRotationFromQuaternion(orientation);
    else matrix.makeRotationFromEuler(angles.set(rx, ry, rz));
    matrix.scale(scaleVector.set(sx, sy, sz)).setPosition(x, y, z);
    batch.setMatrixAt(batch.count, matrix);
    if (tint !== undefined) {
      let color = colors.get(tint);
      if (!color) { color = new T.Color(tint); colors.set(tint, color); }
      batch.setColorAt(batch.count, color);
    }
    batch.count++;
  }

  function glyph(e, y, value, type) {
    const { x, z } = e;
    if (type === "soul") {
      let souls = 0;
      for (let i = 0; i < words.length; i++) if (words[i].type === "soul") souls++;
      if (souls >= 3) return;
    }
    tempGlyph.set(x, y, z).project(camera);
    if (tempGlyph.z > 1 || Math.abs(tempGlyph.x) > 1.1 || Math.abs(tempGlyph.y) > 1.1) return;
    if (type !== "soul") {
      for (const w of words) {
        if (w.type === "soul" || w.t < .52) continue;
        project.set(w.x, w.y, w.z).project(camera);
        if (Math.abs(tempGlyph.x - project.x) * viewW < 144 && Math.abs(tempGlyph.y - project.y) * viewH < 104) {
          w.value += value;
          return;
        }
      }
    }
    if (words.length < LIMIT) words.push({ x, y, z, e, type, value, t: type === "soul" ? .6 : .78 });
  }

  function react(event, b) {
    vfx.react(event, b);
    if (event.type === "dash" && !reduced.matches) {
      copyHeroPose(hero, ghostRig);
      ghostRig.root.visible = true;
      ghostActive = true;
      afterglow.opacity = b.slow ? .46 : .24;
    }
    if (event.type === "impact") zones.impact(event.cast);
    if (!reduced.matches && (event.type === "hurt" || event.type === "perfect")) {
      const dodge = event.type === "perfect";
      vignette = {
        color: dodge ? "#6beeff" : event.armored ? "#e8b95a" : event.fatal ? "#9e0e14" : "#c4271b",
        alpha: dodge ? .6 : event.fatal ? .92 : event.knockdown ? .82 : .68,
        width: dodge || event.armored ? .04 : event.knockdown ? .09 : .05,
        duration: dodge ? .37 : event.fatal ? 2.4 : event.knockdown ? .58 : .34,
        age: 0,
      };
      if (event.knockdown) impactFlash = event.fatal ? .15 : .085;
    }
    if (event.type === "victoryBurst" && !reduced.matches) {
      impactFlash = .18;
      kick = .24;
      vignette = { color: "#ffe3a0", alpha: .72, width: .08, duration: 1.1, age: 0 };
    }
    if (event.type === "defeatBurst" && !reduced.matches) {
      impactFlash = .16;
      kick = .30;
    }
    if (event.type === "slam") kick = Math.max(kick, .16);
    if (event.type === "hurt" || event.type === "echo") kick = event.armored ? .08 : event.fatal ? .30 : event.knockdown ? .22 : .14;
    if (event.type === "land" && event.bell.heavy) kick = .21;
    if (event.type !== "slash") return;
    const { move, hits } = event;
    const beam = move.name === "beam", shot = move.name === "shot";
    const heavyHit = move.arc === -1 || move.damage >= 100 || beam;
    if (hits.length) {
      kick = shot ? .03 : heavyHit ? .14 : .074;
      if (!reduced.matches) impactFlash = shot ? .03 : heavyHit ? .095 : .05;
    }
    hits.forEach((e, i) => {
      for (const w of words) if (w.e === e) w.t = 0;
      if (e.hp > 0 && i < 10 && move.name !== "ult") glyph(e, 1.8, Math.round(e.damage), heavyHit ? "critical" : "hit");
      if (e.hp <= 0) {
        if (e.id === GOAL) lastBell = e;
        if (!reduced.matches) flying.push({ ...e, age: 0 });
        if (e.delusion) glyph(e, 1.1, e.delusion, "soul");
      }
    });
  }

  batches.push(floorShadow, eyes);

  function frame(b, dt, yaw, pitch, finale = 0, title = null, defeat = 0) {
    // Fix the battle budget on entry. A resize event is the only change during play.
    if (previous !== b) {
      inBattle = !title;
      setHero(b.heroId);
      look.set(b.x, 1.12, b.z);
      hero.root.rotation.y = b.facing;
      hero.lastMove = hero.from = hero.shown = undefined;
      vfx.clear();
      flying.length = words.length = 0;
      if (ghostActive) { ghostRig.root.visible = false; ghostActive = false; }
      zones.clear();
      kick = 0;
      impactFlash = 0;
      vignette = null;
      lastBell = null;
      chime = null;
      previous = b;
      resize();
      distance = camera.aspect < .87 ? 10 : 8.1;
    }
    if (!title && camera.view?.enabled) {
      camera.fov = camera.aspect < .87 ? 72 : 58;
      camera.clearViewOffset();
    }
    if (title && title.turn) hero.root.rotation.y = b.facing;
    const cutIn = b.move?.name === "ult" && b.move.age < b.move.windup;
    if (finale && finale < .75) dt *= .55;
    else if (defeat && defeat < .72) dt *= .28;
    pose(hero, b, dt, finale, title);
    const crowd = title ? 0 : Math.min(1, b.enemies.length / 22);
    const targetDistance = camera.aspect < .87 ? 10 + crowd * 3 : 8.1 + crowd * 2.3;
    distance += (targetDistance - distance) * (1 - Math.exp(-dt * 3));
    let zoom = reduced.matches || finale ? 0 : b.sprint * 2.4;
    let lift = .18;
    if (!reduced.matches && !finale && b.move?.name === "ult" && b.move !== chime?.move) {
      chime = { move: b.move, yaw, hit: b.elapsed - b.move.age + b.move.windup };
    }
    if (chime) {
      const t = b.elapsed + finale - chime.hit;
      const rise = T.MathUtils.smoothstep(t, -chime.move.windup, -.02);
      const pull = T.MathUtils.smoothstep(t, .1, .48);
      const k = rise * (1 - T.MathUtils.smoothstep(t, .93, 1.35)) * (1 - T.MathUtils.smoothstep(finale, .12, .6));
      const turn = chime.yaw - yaw;
      yaw += k * (Math.atan2(sin(turn), cos(turn)) + .64);
      pitch += (.08 + .32 * pull - pitch) * k;
      zoom += (10.5 + pull * 2 - distance) * k;
      lift += 3.62 * k * (1 - pull);
      if (t >= 1.35 || finale >= .6) chime = null;
    }
    const result = reduced.matches ? Number(finale >= 1.2) : T.MathUtils.smoothstep(finale, .42, 1.72);
    const portrait = camera.aspect < .87;
    if (result) {
      pitch += (.06 - pitch) * result;
      zoom += ((portrait ? PORTRAIT[b.heroId][0] * (b.heroId === "kitsune" ? 1.88 : 1.62) : 3.45) - distance) * result;
      const orbitSweep = reduced.matches ? 0 : .34 * sin(finale * .7);
      const turn = b.facing + .24 + orbitSweep - yaw;
      yaw += Math.atan2(sin(turn), cos(turn)) * result;
      // Lift look target gently so the entire hero (fox ears to zori feet) stands unobstructed above the bottom cinema bar.
      lift += result * (portrait ? PORTRAIT[b.heroId][0] * .58 - .72 : .18);
    }
    if (defeat > 0) {
      const defK = reduced.matches ? 1 : T.MathUtils.smoothstep(defeat, .14, 1.45);
      const punch = reduced.matches ? 0 : Math.sin(Math.min(1, defeat / .42) * Math.PI);
      // Swoop in to an absolute close-medium distance so the collapsed hero fills the lower-center dramatically.
      const targetDist = portrait ? 5.1 : 4.2;
      pitch += (.22 - pitch) * defK;
      zoom += (-1.2 * punch) + (targetDist - distance) * defK;
      yaw += .62 * defK;
      lift += (portrait ? .24 : .16) * defK;
    }
    const follow = title ? 0 : 1 - Math.exp(-dt * 13);
    const edge = 1 - .1 * T.MathUtils.smoothstep(Math.hypot(b.x, b.z), 10, 14) * (1 - result);
    look.x += (b.x * edge - look.x) * follow;
    look.z += (b.z * edge - look.z) * follow;
    look.y += (1.07 + hero.root.position.y * .58 - look.y) * follow;
    const focus = lastBell && !reduced.matches ? T.MathUtils.smoothstep(finale, 0, .27) *
      (1 - T.MathUtils.smoothstep(finale, .66, 1.31)) : 0;
    zoom -= focus * (portrait ? 2.8 : 2);
    const shake = reduced.matches ? 0 : kick;
    kick = Math.max(0, kick - dt * .96);
    const h = (distance + zoom) * cos(pitch);
    const nowMs = shake || (b.freeze && !reduced.matches) || flying.length ? performance.now() : 0;
    camera.position.set(look.x + sin(yaw) * h + shake * sin(nowMs * .091),
      look.y + (distance + zoom) * sin(pitch) + shake * cos(nowMs * .082), look.z + cos(yaw) * h);
    camera.lookAt(look.x, look.y + lift, look.z);
    if (focus) {
      camera.position.x += (lastBell.x - look.x) * focus;
      camera.position.z += (lastBell.z - look.z) * focus;
    }
    if (title) {
      const [height, radius] = PORTRAIT[b.heroId];
      const k = title.turn, idle = 1 - k;
      title.portrait = portrait;
      title.wide = viewH <= 500 && camera.aspect >= 2;
      // A wider portrait lens keeps the striker in frame at the same projected hero height.
      const titleFov = portrait ? 68 : 35;
      const short = portrait && viewH <= 790;
      const target = portrait ? height * (short ? 1.9 : ({ kitsune: 1.78, oni: 1.78, tengu: 1.72, miko: 1.38 })[b.heroId])
        : Math.max(height * 2.12, radius * 3.8 / camera.aspect);
      if (title.id !== b.heroId) {
        title.fromTop = title.top ?? height;
        title.fromDepth = title.depth ?? target;
        title.blend = reduced.matches || !title.id ? .24 : 0;
        title.id = b.heroId;
      }
      const blend = T.MathUtils.smoothstep(title.blend, 0, .24);
      title.blend += dt;
      const top = title.top = T.MathUtils.lerp(title.fromTop, height, blend);
      const depth = title.depth = T.MathUtils.lerp(title.fromDepth, target, blend);
      const orbit = -1.25 * sin(k * Math.PI);
      title.metresPerPixel = 29.4 * Math.tan(titleFov * Math.PI / 360) / viewH;
      const reach = (depth * (1 - (title.push || 0)) + title.dz + .6 * title.intro) * idle + h * k;
      camera.position.set(sin(orbit) * reach,
        (top * .49 + .26) * idle + camera.position.y * k, cos(orbit) * reach);
      camera.lookAt(0, top * .49 * idle + (look.y + lift) * k, 0);
      camera.fov = titleFov * idle + (portrait ? 72 : 58) * k;
      camera.setViewOffset(viewW, viewH, portrait ? 0 : -.19 * viewW * idle,
        portrait ? (short ? .205 : b.heroId === "miko" ? .197 : b.heroId === "oni" ? .151 : .157) * viewH * idle : 0, viewW, viewH);
    }
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    environment(dt * (b.slow ? .2 : 1), camera, finale, b.slow, hero.root.position, b.enemies[0]?.drop && b.enemies[0].heavy, lastBell, reduced.matches, frustum, title, hero, defeat);
    for (const batch of batches) batch.count = 0;
    zones.frame(b, dt);
    if (ghostActive) {
      afterglow.opacity -= dt * 1.85;
      if (afterglow.opacity <= 0) { ghostRig.root.visible = false; ghostActive = false; }
    }
    if (reticle) {
      if (reticle.hidden !== !b.aiming) reticle.hidden = !b.aiming;
      if (b.aiming) {
        // The mark stays on the straight line; a bell on it only changes the depth and colour.
        const depth = b.target ? Math.hypot(b.target.x - b.x, b.target.z - b.z) : 10;
        project.set(b.x + sin(b.aim) * depth, b.target?.heavy ? 1.78 : 1.24, b.z + cos(b.aim) * depth).project(camera);
        const y = (1 - project.y) * 50;
        const obscured = Math.abs(project.x) < .09 && y > 34;
        reticle.style.transform = `translate(${(project.x + 1) * viewW / 2 - 22}px,${(obscured ? 34 : y) * viewH / 100 - 22}px) rotate(45deg)`;
        reticle.classList.toggle("locked", !!b.target);
      }
    }
    const shadow = 1 - hero.root.position.y * .14;
    imprint(floorShadow, b.x, .018, b.z, 1.85 * shadow, 1.34 * shadow, 1, -Math.PI / 2, 0, 0);
    for (const { sole } of hero.limbs) {
      sole.getWorldPosition(project);
      if (project.y < .13) imprint(floorShadow, project.x, .021, project.z, .52, .72, 1, -Math.PI / 2, b.facing, 0);
    }

    const sinYaw = sin(yaw), cosYaw = cos(yaw);
    function drawBell(e, bpose, scale) {
      const { x, y, z, pitch: bp, yaw: angle, roll, stretch, glow: charge } = bpose;
      const depth = (x - b.x) * sinYaw + (z - b.z) * cosYaw;
      const lateral = Math.abs((x - b.x) * cosYaw - (z - b.z) * sinYaw);
      const hide = !lastBell && (depth > h * .58 || (depth > -.16 && lateral < scale * 1.12 + .21) || (e.drop && depth > 0));
      if (hide && defeat > .25) return;
      const group = bells[e.kind];
      const batch = hide ? group.near : group.body;
      const sx = scale / Math.sqrt(stretch);
      // A cast can extend on-screen even when its bell is completely outside the frustum.
      if (e.offscreen) {
        bounds.copy(group.sphere);
        bounds.center.multiply(scaleVector.set(sx, scale * stretch, sx)).applyEuler(angles.set(bp, angle, roll));
        bounds.center.x += x;
        bounds.center.y += y;
        bounds.center.z += z;
        bounds.radius = (bounds.radius + .15) * Math.max(sx, scale * stretch);
        if (!frustum.intersectsSphere(bounds)) return false;
      }
      if (e.kind === "fan") {
        const opening = batch.geometry.getAttribute("opening");
        opening.setX(batch.count, e.impact ? 1 - T.MathUtils.smoothstep(e.impact.age, .12, .32) : charge * .32);
      }
      imprint(batch, x, y, z, sx, scale * stretch, sx, bp, angle, roll, e.heavy && e.exposed && e.hp > e.guard ? 0x80ffda : e.tint);
      const mouth = e.kind === "fan" && e.impact;
      if ((e.heavy && words.length) || charge > 0) {
        const front = e.kind === "line" ? .88 : e.kind === "circle" ? 1.14 : 1;
        const height = e.kind === "line" ? 1.18 : e.kind === "circle" ? .81 : 1;
        project.set(0, (mouth ? .59 : 1.49) * height, .72 * front).applyMatrix4(matrix);
      }
      if (e.heavy && words.length) {
        tempGlyph.copy(project).project(camera);
        if (tempGlyph.z <= 1) faces.push({ x: (tempGlyph.x + 1) * viewW / 2, y: (1 - tempGlyph.y) * viewH / 2 });
      }
      if (hide) return;
      if (Math.hypot(x - b.x, z - b.z) < 6) {
        group.ink.setMatrixAt(group.ink.count++, matrix);
      }
      if (charge > 0) {
        const size = scale * (.35 + .8 * charge);
        imprint(eyes, project.x, project.y, project.z, size, size * (mouth ? .83 : .55), 1, 0, 0, 0,
          e.stun ? 0xffffbc : 0xff5324, camera.quaternion);
      }
    }

    if (!title || dirty) clearLabels();
    // Paint short-lived flashes with the damage numbers, avoiding a HUD restyle per frame.
    if (impactFlash > 0) {
      labels.fillStyle = "#fff";
      labels.globalAlpha = 2.2 * impactFlash;
      labels.fillRect(0, 0, viewW, viewH);
      labels.globalAlpha = 1;
      impactFlash -= dt;
      dirty = true;
    }
    if (vignette) {
      const v = vignette, depth = viewW * v.width;
      labels.save();
      labels.globalAlpha = v.alpha * (1 - v.age / v.duration) ** 3;
      for (let i = 0; i < 4; i++) {
        const width = i % 2 ? viewH : viewW;
        const gradient = labels.createLinearGradient(0, 0, 0, depth);
        gradient.addColorStop(0, v.color);
        gradient.addColorStop(1, v.color + "00");
        labels.fillStyle = gradient;
        labels.fillRect(0, 0, width, depth);
        labels.translate(width, 0);
        labels.rotate(Math.PI / 2);
      }
      labels.restore();
      if ((v.age += dt) >= v.duration) vignette = null;
      dirty = true;
    }
    for (const e of b.enemies) {
      const point = bellPose(e, b.enemyTime);
      project.set(point.x, point.y + 1, point.z).project(camera);
      e.offscreen = project.z > 1 || project.z < -1 || Math.abs(project.x) > 1 || Math.abs(project.y) > 1;
      if (e.cast && e.offscreen) {
        const behind = project.z > 1;
        warning(behind ? -project.x : project.x, behind ? -Math.abs(project.y) : project.y, e.cast.remaining);
      }
      const scale = (e.heavy ? 1.14 : .72) * (title ? T.MathUtils.smoothstep(title.turn, .58, .96) : 1);
      if (!scale) continue;
      if (b.freeze && e.stun && !reduced.matches) point.x += .026 * sin(nowMs * .14);
      if (drawBell(e, point, scale) === false) continue;
      imprint(floorShadow, point.x, .019, point.z, scale * 3.1, scale * 2.3, 1, -Math.PI / 2, 0, 0);
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const e = flying[i];
      e.age += dt;
      if (e.age >= .15) { flying.splice(i, 1); continue; }
      const k = e.age / .15;
      const jitter = reduced.matches ? 0 : .026 * sin(nowMs * .14);
      drawBell(e, {
        x: e.x + jitter, y: k * .24, z: e.z, pitch: -k * .54, yaw: e.angle, roll: k * .32,
        stretch: 1 - .45 * sin(k * Math.PI), glow: 1,
      }, e.heavy ? 1.14 : .72);
    }

    vfx.frame(b, dt, camera, hero, title);

    if (words.length) {
      project.set(b.x, 1, b.z).project(camera);
      faces.push({ x: (1 + project.x) * viewW / 2, y: (1 - project.y) * viewH / 2 });
      drawWords(dt, b.cleared, portrait);
    }

    for (const batch of batches) {
      const n = batch.count;
      batch.visible = n > 0;
      if (n > 0) {
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, n * 16);
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor && batch !== floorShadow) {
          batch.instanceColor.clearUpdateRanges();
          batch.instanceColor.addUpdateRange(0, n * 3);
          batch.instanceColor.needsUpdate = true;
        }
      }
    }
    for (const batch of [bells.fan.body, bells.fan.near]) {
      if (batch.count > 0) {
        const opening = batch.geometry.getAttribute("opening");
        opening.clearUpdateRanges();
        opening.addUpdateRange(0, batch.count);
        opening.needsUpdate = true;
      }
    }

    flashEl?.classList.toggle("cutin", !!cutIn && !reduced.matches);
    renderer.render(scene, camera);
  }

  async function prepare() {
    progress(.5);
    resize();
    const lights = scene.children.filter(o => o.isLight);
    const scenery = scene.children.filter(o => !o.isLight && o.visible && o !== hero.root);
    const groups = [scenery.slice(0, 1), scenery.slice(1, 4), scenery.slice(4), [hero.root, floorShadow], vfx.titleObjects];
    const battle = [batches.slice(0, 6), [...batches.slice(6), zones.batch, ghostRig.root]];
    for (let i = 0; i < vfx.warmObjects.length; i += 3) battle.push(vfx.warmObjects.slice(i, i + 3));
    const batch = new T.Scene();
    batch.fog = scene.fog;
    const programs = [];
    // Compile before showing the first frame. The shadow and striking ripple are
    // already visible on a cold departure, before combat itself starts.
    for (const group of [...groups, ...battle]) {
      await nextFrame();
      batch.children = group;
      programs.push(renderer.compileAsync(batch, camera, scene));
    }
    progress(.62);
    await Promise.all(programs);
    for (const map of [glow, ...environment.textures]) await upload(map);
    progress(.87);
    camera.position.set(0, 6, 8);
    camera.lookAt(0, 1, 0);
    async function prime(group) {
      await nextFrame();
      const toggles = group.map(obj => [obj, obj.visible, obj.count]);
      for (const [obj] of toggles) {
        obj.visible = true;
        if (obj.isInstancedMesh && !obj.count) obj.count = 1;
      }
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      try {
        batch.children = [...lights, ...group];
        renderer.render(batch, camera);
      } finally {
        renderer.setScissorTest(false);
        for (const [obj, visible, count] of toggles) {
          obj.visible = visible;
          if (obj.isInstancedMesh) obj.count = count;
        }
      }
    }
    for (const group of groups) await prime(group);
    progress(1);
    await nextFrame();
    return async () => {
      // The first HUD layout and title render have their own frame.
      await nextFrame();
      for (const group of battle) await prime(group);
      for (const map of vfx.textures) await upload(map);
    };
  }
  return { frame, react, resize, warmHero, prepare };
}

export function warmView(canvas, initialHero = DEFAULT_HERO) {
  return warmPromise ??= (async () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    progress(.08);
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    try {
      renderer.debug.checkShaderErrors = false;
      const view = await createView(initialHero, renderer, nextFrame().then(loadScenery));
      const prepareEffects = await view.prepare();
      view.effectsReady = prepareEffects();
      return view;
    } catch (error) {
      renderer.dispose();
      throw error;
    }
  })().catch(error => {
    warmPromise = undefined;
    throw error;
  });
}

export async function ensureViewReady(canvas, selectedHero = DEFAULT_HERO) {
  const view = await warmView(canvas, selectedHero);
  await view.warmHero(selectedHero);
  return view;
}
