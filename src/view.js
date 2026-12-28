import * as T from "three";
import {
  bell, bellGeometry, bellOutlineGeometry, bellPose, bellVeilMaterial, fanVeilMaterial, lanternGeometry, outlineMaterial,
} from "./models.js";
import { copyHeroPose, heroGhost, heroRig, prepareHero } from "./avatars/index.js";
import { pose } from "./motion.js";
import { getHero } from "./heroes.js";
import { halo, preloadSkies, stage, warmCourtyardTexture, warmMistTexture, warmSunTexture } from "./stage.js";
import { DEFAULT_HERO, GOAL, LIMIT } from "./rules.js";
import { effects, warmEffectTexturesPart1, warmEffectTexturesPart2 } from "./effects.js";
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
const PORTRAIT = { kitsune: [1.75, 1.08], oni: [2.28, .64], tengu: [1.99, .99], miko: [2.04, .69] };

let sharedView = null;
let sharedViewCanvas = null;
let warmError = null;
let warmRunning = false;
let warmDone = false;
let warmUrgent = false;
let warmStep = 0;
let warmHeroId = DEFAULT_HERO;
let warmPromise = null;
let warmResolve = null;
let warmReject = null;

export function isViewReady(canvas) {
  return warmDone && sharedView !== null && sharedViewCanvas === canvas;
}

// Prepare the idle roster one by one; stop as soon as a battle begins.
export async function warmRoster(ids, active) {
  for (const id of ids) {
    if (!active()) return;
    await prepareHero(id);
  }
}

export function createView(canvas, initialHero = DEFAULT_HERO) {
  if (sharedView && sharedViewCanvas === canvas) {
    sharedView.setHero(initialHero);
    return sharedView;
  }
  if (warmError && sharedViewCanvas === canvas) {
    const err = warmError;
    warmError = null;
    throw err;
  }

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.debug.checkShaderErrors = false;

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54, 1, .08, 140);
  const pixelLimit = matchMedia("(pointer: coarse)").matches ? 1.2 : 1.65;
  let viewW, viewH, pixelRatio;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(devicePixelRatio, pixelLimit, Math.sqrt((1920 * 1080) / (w * h)));
    if (w !== viewW || h !== viewH || ratio !== pixelRatio) {
      renderer.setDrawingBufferSize(w, h, ratio);
      viewW = w;
      viewH = h;
      pixelRatio = ratio;
    }
    // Keep the full drawing buffer across the transition and crop just the preview.
    const preview = canvas.parentElement.id === "portrait";
    const width = preview ? canvas.parentElement.clientWidth : w;
    const height = preview ? canvas.parentElement.clientHeight : h;
    renderer.setViewport(0, h - height, width, height);
    renderer.setScissor(0, h - height, width, height);
    renderer.setScissorTest(preview);
    camera.aspect = width / height;
    camera.fov = preview ? 35 : camera.aspect < .87 ? 72 : 58;
    camera.updateProjectionMatrix();
  }

  const afterglow = new T.MeshBasicMaterial({
    color: 0x53eaff, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });

  // On-demand per-hero rig cache: only the active hero is ever constructed on boot.
  const heroRigs = new Map();
  const ghostRigs = new Map();
  let hero = null, ghostRig = null;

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

  setHero(initialHero);
  const glow = halo();
  const environment = stage(scene, glow);

  const bells = {}, batches = [];
  const initColor = new T.Color(0xffffff);
  for (const kind of ["circle", "fan", "line", "donut"]) {
    const mesh = bell(kind).children[0];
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
    bells[kind] = { body, near, ink };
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
  const numbersEl = document.querySelector("#numbers");
  const flashEl = document.querySelector("#flash");
  const matrix = new T.Matrix4(), angles = new T.Euler(0, 0, 0, "YXZ"), scale = new T.Vector3();
  const color = new T.Color(), look = new T.Vector3(), project = new T.Vector3();
  const tempGlyph = new T.Vector3();
  const flying = [], words = [], warnings = [], wordPool = [];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const vfx = effects(scene, glow, instances, imprint, reduced, floorShadow);
  let kick = 0, flash = 0, previous, ghostActive = false, distance = 8.1, lastBell, chime;
  let lastFlashMode = "", lastFlashOpacity = "";

  function setNodeText(node, text) {
    const s = String(text);
    if (node.firstChild?.nodeType === 3) {
      if (node.firstChild.nodeValue !== s) node.firstChild.nodeValue = s;
    } else {
      node.textContent = s;
    }
  }

  function acquireWordNode(type, text) {
    let node = wordPool.pop();
    if (!node) {
      node = document.createElement("b");
      numbersEl.append(node);
    }
    if (node.className !== type) node.className = type;
    setNodeText(node, text);
    node.hidden = false;
    return node;
  }
  function releaseWordNode(node) {
    node.hidden = true;
    wordPool.push(node);
  }

  function warning(index, x, y, remaining) {
    if (!warnings[index]) {
      const fang = document.createElement("i");
      fang.className = "fang";
      numbersEl.append(fang);
      warnings.push(fang);
    }
    const fang = warnings[index], scale = Math.max(.001, Math.abs(x), Math.abs(y));
    fang.hidden = false;
    fang.style.left = (50 + 46 * x / scale) + "%";
    fang.style.top = (48 - 34 * y / scale) + "%";
    fang.style.transform = `translate(-50%,-50%) rotate(${Math.atan2(-34 * y, 46 * x * camera.aspect)}rad) scale(${remaining < .2 ? 1.4 : 1})`;
  }

  function imprint(batch, x, y, z, sx, sy, sz, rx, ry, rz, tint, orientation) {
    if (batch.count === batch.instanceMatrix.count) return;
    if (orientation) matrix.makeRotationFromQuaternion(orientation);
    else matrix.makeRotationFromEuler(angles.set(rx, ry, rz));
    matrix.scale(scale.set(sx, sy, sz)).setPosition(x, y, z);
    batch.setMatrixAt(batch.count, matrix);
    if (tint !== undefined) batch.setColorAt(batch.count, color.set(tint));
    batch.count++;
  }

  function glyph(e, y, value, type) {
    const { x, z } = e;
    if (type === "soul") {
      let souls = 0;
      for (let i = 0; i < words.length; i++) if (words[i].type === "soul") souls++;
      if (souls >= 5) return;
    }
    tempGlyph.set(x, y, z).project(camera);
    if (tempGlyph.z > 1 || Math.abs(tempGlyph.x) > 1.1 || Math.abs(tempGlyph.y) > 1.1) return;
    if (type !== "soul") {
      for (const w of words) {
        if (w.type === "soul" || w.t < .52) continue;
        project.set(w.x, w.y, w.z).project(camera);
        if (Math.abs(tempGlyph.x - project.x) * viewW < 144 && Math.abs(tempGlyph.y - project.y) * viewH < 104) {
          setNodeText(w.node, Number(w.node.textContent) + value);
          return;
        }
      }
    }
    const node = acquireWordNode(type, value);
    words.push({ node, x, y, z, e, type, t: type === "soul" ? 1.23 : .78 });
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
    if (event.type === "hurt" || event.type === "echo") kick = event.armored ? .08 : .14;
    if (event.type === "land" && event.bell.heavy) kick = .21;
    if (event.type !== "slash") return;
    const { move, hits } = event;
    const beam = move.name === "beam", shot = move.name === "shot";
    const heavyHit = move.arc === -1 || move.damage >= 100 || beam;
    if (hits.length) {
      kick = shot ? .03 : heavyHit ? .14 : .074;
      flash = shot ? .03 : heavyHit ? .095 : .05;
    }
    hits.forEach((e, i) => {
      for (const w of words) if (w.e === e) w.t = 0;
      if (e.hp > 0 && i < 10 && move.name !== "ult") glyph(e, 1.8, Math.round(e.damage), heavyHit ? "critical" : "hit");
      if (e.hp <= 0) {
        if (e.id === GOAL) lastBell = e;
        flying.push({ ...e, age: 0 });
        if (e.delusion) glyph(e, 1.1, e.delusion, "soul");
      }
    });
  }

  batches.push(floorShadow, eyes);

  function frame(b, dt, yaw, pitch, finale = 0, preview = false) {
    if (previous !== b) {
      setHero(b.heroId);
      look.set(b.x, 1.12, b.z);
      hero.root.rotation.y = b.facing;
      hero.lastMove = hero.from = hero.shown = undefined;
      for (const w of words) releaseWordNode(w.node);
      vfx.clear();
      flying.length = words.length = 0;
      if (ghostActive) { ghostRig.root.visible = false; ghostActive = false; }
      zones.clear();
      kick = flash = 0;
      lastBell = null;
      chime = null;
      previous = b;
      resize();
      distance = camera.aspect < .87 ? 10 : 8.1;
    }
    const cutIn = b.move?.name === "ult" && b.move.age < b.move.windup;
    if (finale && finale < .75) dt *= .55;
    pose(hero, b, dt, finale);
    const crowd = Math.min(1, b.enemies.length / 22);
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
    const result = T.MathUtils.smoothstep(finale, .78, 1.67);
    const portrait = camera.aspect < .87;
    const panel = viewH <= 500 && camera.aspect > 1 ? T.MathUtils.smoothstep(finale, 1.85, 2.3) : 0;
    if (result) {
      pitch += (.11 - pitch) * result;
      zoom += ((portrait ? 4.8 : 3.32) - distance) * result;
      zoom += panel * Math.max(0, 2.1 - camera.aspect) * 3;
      const turn = b.facing + .36 - yaw;
      yaw += Math.atan2(sin(turn), cos(turn)) * result;
      lift += result * (portrait ? -1.45 : -.15);
    }
    const follow = 1 - Math.exp(-dt * 13);
    const edge = 1 - .1 * T.MathUtils.smoothstep(Math.hypot(b.x, b.z), 10, 14) * (1 - result);
    look.x += (b.x * edge - look.x) * follow;
    look.z += (b.z * edge - look.z) * follow;
    look.y += (1.07 + hero.root.position.y * .58 - look.y) * follow;
    const focus = lastBell && !reduced.matches ? T.MathUtils.smoothstep(finale, 0, .27) *
      (1 - T.MathUtils.smoothstep(finale, .66, 1.31)) : 0;
    zoom -= focus * (portrait ? 2.8 : 2);
    const shake = reduced.matches ? 0 : kick;
    kick = Math.max(0, kick - dt * .96);
    flash = Math.max(0, flash - dt);
    const h = (distance + zoom) * cos(pitch);
    const nowMs = shake || (b.freeze && !reduced.matches) || flying.length ? performance.now() : 0;
    camera.position.set(look.x + sin(yaw) * h + shake * sin(nowMs * .091),
      look.y + (distance + zoom) * sin(pitch) + shake * cos(nowMs * .082), look.z + cos(yaw) * h);
    const offset = portrait ? 0 : Math.min(.92, .46 * camera.aspect) * result;
    camera.lookAt(look.x + offset * cos(yaw), look.y + lift, look.z - offset * sin(yaw));
    if (focus) {
      camera.position.x += (lastBell.x - look.x) * focus;
      camera.position.z += (lastBell.z - look.z) * focus;
    }
    if (panel) camera.translateX(panel * Math.min(1.28, Math.max(0, 3.1 - camera.aspect)));
    if (preview) {
      const [top, radius] = PORTRAIT[b.heroId];
      camera.position.set(0, top * .49 + .26, Math.max(top * 2.12, radius * 3.8 / camera.aspect));
      camera.lookAt(0, top * .49, 0);
    }
    camera.updateMatrixWorld();
    environment(dt * (b.slow ? .2 : 1), camera, finale, b.slow, hero.root.position, b.enemies[0]?.drop && b.enemies[0].heavy, lastBell);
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
        reticle.style.top = (obscured ? 34 : y) + "%";
        reticle.classList.toggle("locked", !!b.target);
        reticle.style.left = (project.x + 1) * 50 + "%";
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
      const group = bells[e.kind];
      const batch = hide ? group.near : group.body;
      if (e.kind === "fan") {
        const opening = batch.geometry.getAttribute("opening");
        opening.setX(batch.count, e.impact ? 1 - T.MathUtils.smoothstep(e.impact.age, .12, .32) : charge * .32);
      }
      const sx = scale / Math.sqrt(stretch);
      imprint(batch, x, y, z, sx, scale * stretch, sx, bp, angle, roll, e.heavy && e.exposed && e.hp > e.guard ? 0x80ffda : e.tint);
      if (hide) return;
      if (Math.hypot(x - b.x, z - b.z) < 6) {
        group.ink.setMatrixAt(group.ink.count++, matrix);
      }
      if (charge > 0) {
        const height = e.kind === "line" ? 1.18 : e.kind === "circle" ? .81 : 1;
        const front = e.kind === "line" ? .88 : e.kind === "circle" ? 1.14 : 1;
        const mouth = e.kind === "fan" && e.impact;
        project.set(0, (mouth ? .59 : 1.49) * height, .72 * front).applyMatrix4(matrix);
        const size = scale * (.35 + .8 * charge);
        imprint(eyes, project.x, project.y, project.z, size, size * (mouth ? .83 : .55), 1, 0, 0, 0,
          e.stun ? 0xffffbc : 0xff5324, camera.quaternion);
      }
    }

    let warningCount = 0;
    for (const e of b.enemies) {
      const point = bellPose(e, b.enemyTime);
      project.set(point.x, point.y + 1, point.z).project(camera);
      e.offscreen = project.z > 1 || project.z < -1 || Math.abs(project.x) > 1 || Math.abs(project.y) > 1;
      if (e.cast && e.offscreen) {
        const behind = project.z > 1;
        warning(warningCount++, behind ? -project.x : project.x, behind ? -Math.abs(project.y) : project.y, e.cast.remaining);
      }
      const scale = e.heavy ? 1.14 : .72;
      if (b.freeze && e.stun && !reduced.matches) point.x += .026 * sin(nowMs * .14);
      drawBell(e, point, scale);
      imprint(floorShadow, point.x, .019, point.z, scale * 3.1, scale * 2.3, 1, -Math.PI / 2, 0, 0);
    }
    for (let i = warningCount; i < warnings.length; i++) warnings[i].hidden = true;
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

    vfx.frame(b, dt, camera, hero);

    if (words.length) {
      const labels = [];
      const width = viewW, height = viewH;
      const font = T.MathUtils.clamp(Math.min(width * .021, height * .038), 20, 36);
      words.sort((a, c) => Number(a.type !== "soul") - Number(a.type !== "soul") || c.t - a.t);
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        w.t -= dt;
        const name = w.type === "soul";
        if (w.t <= 0 || (b.cleared && !name)) { releaseWordNode(w.node); words.splice(i--, 1); continue; }
        project.set(w.x, w.y + (name ? (1.08 - w.t) * 2.35 : .85 - w.t), w.z).project(camera);
        const half = name ? font * (.54 * w.node.textContent.length + .4) : font * 2;
        const x = T.MathUtils.clamp((1 + project.x) * width / 2, half, width - half);
        const y = (1 - project.y) * height / 2;
        const line = font * 1.55;
        const overlaps = top => labels.some(l => Math.abs(x - l.x) < half + l.half && Math.abs(top - l.top) < line - .1);
        let top = y;
        if (name) {
          const base = Math.max(5 * line + 55, height * .42);
          const row = w.row ?? T.MathUtils.clamp(Math.round((base - y) / line), 0, 4);
          top = base - line * row;
          while (overlaps(top)) top -= line;
          if (top < base - 4 * line - .1) {
            top = base;
            while (overlaps(top)) top -= line;
          }
          w.row = Math.round((base - top) / line);
        } else if (overlaps(top)) {
          releaseWordNode(w.node); words.splice(i--, 1); continue;
        }
        labels.push({ x, top, half });
        w.node.style.transform = `translate(-50%,-50%) translate(${x}px,${top}px) scale(${name ? 1 : 1 + Math.max(0, w.t - .6) * 2})`;
        w.node.style.opacity = project.z > 1 || (name && w.t > 1.08) ? 0 : Math.min(1, w.t * 3);
      }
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

    if (flashEl) {
      const mode = reduced.matches ? "" : cutIn ? "cutin" : flash > .005 ? "hit" : "";
      const opacity = mode === "cutin" ? "0.2" : mode === "hit" ? (flash * 2.2).toFixed(3) : "0";
      if (mode !== lastFlashMode) {
        flashEl.className = mode;
        lastFlashMode = mode;
      }
      if (opacity !== lastFlashOpacity) {
        flashEl.style.opacity = opacity;
        lastFlashOpacity = opacity;
      }
    }

    renderer.render(scene, camera);
  }

  const allTextures = [glow, ...environment.textures, ...vfx.textures];
  let compiledGroups = 0;

  const compileGroups = [
    () => [hero.root, ...environment.warmObjects],
    () => [...batches, zones.batch, ghostRig.root],
    () => [...vfx.warmObjects],
  ];

  async function precompileGroup(index) {
    if (index < compiledGroups) return;
    compiledGroups = index + 1;
    resize();
    const list = compileGroups[index]();
    const withGroupVisible = fn => {
      const toggles = [];
      for (const obj of list) {
        if (!obj) continue;
        const prevVis = obj.visible;
        const prevCount = obj.isInstancedMesh ? obj.count : null;
        obj.visible = true;
        if (obj.isInstancedMesh && obj.count === 0) obj.count = 1;
        toggles.push([obj, prevVis, prevCount]);
      }
      try {
        return fn();
      } finally {
        for (const [obj, prevVis, prevCount] of toggles) {
          obj.visible = prevVis;
          if (prevCount !== null) obj.count = prevCount;
        }
      }
    };
    try {
      const ready = withGroupVisible(() =>
        typeof renderer.compileAsync === "function"
          ? renderer.compileAsync(scene, camera)
          : (renderer.compile(scene, camera), Promise.resolve())
      );
      await ready;
      if (!previous && canvas.parentElement.id === "portrait") {
        withGroupVisible(() => {
          // Upload buffers while the preview is hidden. resize() restores the crop.
          renderer.setScissor(0, 0, 1, 1);
          camera.position.set(0, 6, 8);
          camera.lookAt(0, 1, 0);
          camera.updateMatrixWorld();
          renderer.render(scene, camera);
        });
      }
    } catch {}
  }

  async function precompile() {
    for (let i = compiledGroups; i < compileGroups.length; i++) {
      await precompileGroup(i);
    }
  }

  function initTextureSlice(start, count) {
    const end = Math.min(allTextures.length, start + count);
    for (let i = start; i < end; i++) {
      try { renderer.initTexture(allTextures[i]); } catch {}
    }
    return end >= allTextures.length;
  }

  sharedView = { frame, react, resize, setHero, precompile, precompileGroup, initTextureSlice };
  sharedViewCanvas = canvas;
  return sharedView;
}

export function warmView(canvas, shouldPause, initialHero = DEFAULT_HERO) {
  if (warmDone && sharedView && sharedViewCanvas === canvas) return warmPromise ?? Promise.resolve(sharedView);
  if (warmRunning && sharedViewCanvas === canvas) return warmPromise;
  sharedViewCanvas = canvas;
  warmHeroId = initialHero;
  warmRunning = true;
  warmDone = false;
  warmError = null;
  warmStep = 0;
  let texCursor = 0;

  warmPromise = new Promise((resolve, reject) => {
    warmResolve = resolve;
    warmReject = reject;
  });
  warmPromise.catch(() => {});

  const steps = [
    () => { preloadSkies(); },
    () => { bellGeometry("circle"); bellOutlineGeometry("circle"); },
    () => { bellGeometry("line"); bellOutlineGeometry("line"); },
    () => { bellGeometry("fan"); bellOutlineGeometry("fan"); },
    () => { bellGeometry("donut"); bellOutlineGeometry("donut"); },
    () => { bellGeometry("shrine"); lanternGeometry(); },
    () => { halo(); warmCourtyardTexture(); },
    () => { warmMistTexture(); warmSunTexture(); },
    () => { warmEffectTexturesPart1(); },
    () => { warmEffectTexturesPart2(); },
    () => prepareHero(warmHeroId),
    () => { createView(canvas, warmHeroId); },
    () => {
      if (!sharedView) return;
      const done = sharedView.initTextureSlice(texCursor, 4);
      texCursor += 4;
      if (!done) warmStep--;
    },
    () => sharedView?.precompileGroup(0),
    () => sharedView?.precompileGroup(1),
    () => sharedView?.precompileGroup(2),
  ];

  function fail(err) {
    warmError = err;
    warmRunning = false;
    warmUrgent = false;
    warmStep = 0;
    const rej = warmReject;
    warmResolve = warmReject = null;
    rej?.(err);
  }

  function finish() {
    warmDone = true;
    warmRunning = false;
    warmUrgent = false;
    const res = warmResolve;
    warmResolve = warmReject = null;
    res?.(sharedView);
  }

  function scheduleNext() {
    setTimeout(pump, warmUrgent ? 0 : 4);
  }

  function pump() {
    if (warmDone) { finish(); return; }
    if (!warmUrgent && (shouldPause?.() || document.hidden)) {
      setTimeout(pump, 100);
      return;
    }
    if (warmStep >= steps.length) {
      finish();
      return;
    }
    try {
      const result = steps[warmStep++]();
      if (result && typeof result.then === "function") {
        result.then(() => {
          if (warmStep < steps.length) scheduleNext();
          else finish();
        }, fail);
      } else if (warmStep < steps.length) {
        scheduleNext();
      } else {
        finish();
      }
    } catch (err) {
      fail(err);
    }
  }
  scheduleNext();
  return warmPromise;
}

export async function ensureViewReady(canvas, selectedHero = DEFAULT_HERO) {
  // A hero picked a moment ago may still be in the worker; building it here would freeze the page.
  const built = prepareHero(selectedHero);
  if (!isViewReady(canvas)) {
    if (warmError && sharedViewCanvas === canvas) {
      const err = warmError;
      warmError = null;
      throw err;
    }
    warmUrgent = true;
    await warmView(canvas, undefined, selectedHero);
  }
  await built;
  return sharedView;
}
