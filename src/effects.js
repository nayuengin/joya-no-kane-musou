import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bell, bellMetal, inkOutline, paintedMaterial } from "./models.js";
import { LENGTH } from "./motion.js";
import { CHOP, getHero, WIDE } from "./heroes.js";
import { GOAL } from "./rules.js";
import { temple } from "./bonsho.js";
import { DRIFT } from "./paint.js";
import { cue } from "./audio.js";

const tau = Math.PI * 2;
const { sin, cos } = Math;

const trailMaterial = new T.MeshBasicMaterial({
  transparent: true, depthWrite: false, vertexColors: true, side: T.DoubleSide,
});
trailMaterial.forceSinglePass = true;

function swordTrail(scene) {
  const geometry = new T.BufferGeometry();
  const subdivisions = 8, rows = 9 * subdivisions + 1;
  const points = new T.BufferAttribute(new Float32Array(rows * 4 * 3), 3);
  const colors = new T.BufferAttribute(new Float32Array(rows * 4 * 4), 4);
  points.setUsage(T.DynamicDrawUsage);
  colors.setUsage(T.DynamicDrawUsage);
  const indices = [];
  for (let i = 0; i < (rows - 1) * 4; i++) if (i % 4 !== 3) indices.push(i, i + 1, i + 4, i + 4, i + 1, i + 5);
  geometry.setIndex(indices);
  geometry.setAttribute("position", points);
  geometry.setAttribute("color", colors);
  const mesh = new T.Mesh(geometry, trailMaterial);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);

  const pool = Array.from({ length: 10 }, () => ({ age: 0, base: new T.Vector3(), tip: new T.Vector3() }));
  const active = [];
  const innerPts = [], outerPts = [];
  const bandWidth = [1, .44, .09, 0], bandAlpha = [0, .5, .88, 1];
  const p = new T.Vector3(), base = new T.Vector3(), tip = new T.Vector3();
  const inner = new T.CatmullRomCurve3(), outer = new T.CatmullRomCurve3();
  let previous;
  const update = (b, blade, palette, widthMul = 1) => {
    const m = b.cleared ? null : b.move;
    if (m !== previous) active.length = 0;
    previous = m;
    const show = !!blade && !!m && !m.cost && m.name !== "shot" && m.age >= .035 && m.age <= m.duration * .88;
    mesh.visible = show;
    if (!show) return;
    blade.updateWorldMatrix(true, false);
    if (active[0]?.age !== m.age) {
      const slot = active.length < 10 ? pool[active.length] : active.pop();
      slot.age = m.age;
      slot.base.set(0, 0, .17).applyMatrix4(blade.matrixWorld);
      slot.tip.set(0, 0, LENGTH[b.heroId][0]).applyMatrix4(blade.matrixWorld);
      active.unshift(slot);
    }
    const steps = (active.length - 1) * subdivisions;
    geometry.setDrawRange(0, 18 * steps);
    if (!steps) return;
    innerPts.length = outerPts.length = active.length;
    for (let i = 0; i < active.length; i++) {
      innerPts[i] = active[i].base;
      outerPts[i] = active[i].tip;
    }
    inner.points = innerPts;
    outer.points = outerPts;
    const oldest = active[active.length - 1].age;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      inner.getPoint(f, base);
      outer.getPoint(f, tip);
      const fade = Math.max(0, 1 - (m.age - oldest) * 7 * f);
      const width = (.08 + .76 * sin(Math.PI * f)) * fade * widthMul;
      for (let j = 0; j < 4; j++) {
        const rgb = palette[j];
        p.lerpVectors(tip, base, bandWidth[j] * width);
        points.setXYZ(i * 4 + j, p.x, p.y, p.z);
        colors.setXYZW(i * 4 + j, rgb[0], rgb[1], rgb[2], bandAlpha[j] * fade);
      }
    }
    const verts = (steps + 1) * 4;
    points.clearUpdateRanges();
    points.addUpdateRange(0, verts * 3);
    points.needsUpdate = true;
    colors.clearUpdateRanges();
    colors.addUpdateRange(0, verts * 4);
    colors.needsUpdate = true;
  };
  update.mesh = mesh;
  return update;
}

function buildMergedCylinders(specs, segs) {
  const parts = [];
  const col = new T.Color();
  for (const [x, y, length, r, color, rotZ] of specs) {
    const g = new T.CylinderGeometry(r, r, length, segs);
    g.deleteAttribute("uv");
    if (rotZ) g.rotateZ(rotZ);
    g.translate(x, y, 0);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    col.set(color);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = col.r; colors[i + 1] = col.g; colors[i + 2] = col.b;
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

function resonance(scene, glow, reduced, models) {
  const titleBell = temple(scene, glow, models);
  const shrine = new T.Group();
  const bronze = bell("shrine").children[0];
  bronze.material = bronze.material.clone();
  bronze.material.emissive.set(0x261700);
  const twilight = { value: 1 };
  bronze.material.customProgramCacheKey = () => "shrine-bell-rim";
  bronze.material.onBeforeCompile = shader => {
    shader.uniforms.twilight = twilight;
    shader.fragmentShader = "uniform float twilight;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      outgoingLight *= twilight;
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight+=vec3(1.,.47,.035)*pow(rim,3.)*2.;
      #include <opaque_fragment>`);
  };
  inkOutline(bronze);
  shrine.add(bronze);
  const striker = new T.Group();
  shrine.add(striker);
  const strikerGeo = buildMergedCylinders([
    [1.6, 0, 3.2, .195, 0x832e1a, Math.PI / 2],
    [.08, 0, .17, .226, 0xffcb6b, Math.PI / 2],
    [.32, 0, .065, .209, 0xffbd48, Math.PI / 2],
    [2.92, 0, .075, .213, 0xffbd48, Math.PI / 2],
    [3.13, 0, .15, .225, 0xffcb6b, Math.PI / 2],
  ], 14);
  striker.add(new T.Mesh(strikerGeo, paintedMaterial));
  const ropeParts = [.46, 2.7].map(x => {
    const g = new T.CylinderGeometry(.014, .03, 12, 6);
    g.deleteAttribute("uv");
    g.translate(x, 6, 0);
    return g;
  });
  const ropeGeo = mergeGeometries(ropeParts, false);
  for (const g of ropeParts) g.dispose();
  striker.add(new T.Mesh(ropeGeo, new T.MeshBasicMaterial({ color: 0xffcd75 })));

  const aura = new T.Sprite(new T.SpriteMaterial({
    map: glow, transparent: true, depthWrite: false, fog: false,
    blending: T.AdditiveBlending, color: 0xffa329,
  }));
  aura.scale.set(7, 7, 1); aura.position.set(0, 2, -1); shrine.add(aura);
  const shellUniform = { value: new T.Color(0xff9b38) };
  const shell = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uTint: shellUniform },
    vertexShader: `varying vec3 n,v;
      void main(){ vec4 pos=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal; v=-pos.xyz; gl_Position=projectionMatrix*pos; }`,
    fragmentShader: `uniform vec3 uTint; varying vec3 n,v;
      void main(){ float edge=1.-abs(dot(normalize(n),normalize(v)));
        float ring=pow(edge,4.); gl_FragColor=vec4(mix(uTint,vec3(1.,1.,.95),ring*.75),.48*ring); }`,
  }));
  shell.material.forceSinglePass = true;
  shrine.visible = false;
  shell.visible = false;
  scene.add(shrine, shell);
  const ultTints = { kitsune: 0xffa329, oni: 0xff5a1f, tengu: 0x3ef7c9, miko: 0xff7fc4 };
  // Darken the whole scene on entry, then trace the actual silhouette through the veil.
  const veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { alpha: { value: 1 } },
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: "uniform float alpha; void main(){gl_FragColor=vec4(.02,.024,.059,alpha);}",
  }));
  const edge = new T.Mesh(titleBell.bell.geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: veil.material.uniforms, vertexShader: shell.material.vertexShader,
    fragmentShader: `uniform float alpha; varying vec3 n,v;
      void main(){float rim=1.-abs(dot(normalize(n),normalize(v)));
        gl_FragColor=vec4(1.,.72,.35,alpha*pow(rim,4.));}`,
  }));
  veil.visible = edge.visible = false;
  veil.frustumCulled = false;
  veil.renderOrder = 9;
  edge.renderOrder = 10;
  scene.add(veil);
  titleBell.bell.add(edge);
  const update = (b, camera, title) => {
    const m = b.cleared ? null : b.move;
    const tint = ultTints[b.heroId] ?? 0xffa329;
    const intro = title?.intro ?? 0;
    veil.visible = edge.visible = intro > 0;
    veil.material.uniforms.alpha.value = intro;
    titleBell.frame(title, reduced.matches, camera);
    shrine.visible = !title && m?.name === "ult" && !b.cleared;
    if (shrine.visible) {
      aura.material.color.setHex(tint);
      const k = Math.min(1, m.age / m.windup), hit = Math.max(0, m.age - m.windup);
      const strength = T.MathUtils.smoothstep(k, 0, .42) * (1 - T.MathUtils.smoothstep(hit, .08, .36));
      const angle = Math.atan2(camera.position.x - b.x, camera.position.z - b.z);
      shrine.position.set(b.x - 2 * sin(angle), 1.74 + (1 - strength) * 1.15, b.z - 2 * cos(angle));
      shrine.scale.setScalar(reduced.matches ? .65 : 1);
      shrine.rotation.y = angle - (camera.aspect < .87 ? 1.28 : .25);
      bronze.scale.setScalar(2.8 * strength);
      const release = Math.max(0, hit - .1);
      bronze.rotation.z = sin(release * 32) * .115 * strength;
      bronze.visible = strength > 0;
      aura.material.opacity = strength * .82;
      const pull = T.MathUtils.smoothstep(k, 0, .68) - T.MathUtils.smoothstep(k, .68, 1);
      striker.position.set(1.84 + 1.08 * pull + release * 5, 2.52 + pull * .43, .17);
      striker.rotation.z = pull * .21 - release * .45;
      striker.scale.setScalar(strength);
    }
    shell.visible = !!b.echo && !b.cleared;
    if (shell.visible) {
      shellUniform.value.setHex(tint);
      shell.position.set(b.echo.x, 1, b.echo.z);
      shell.scale.setScalar(b.echo.radius);
    }
  };
  update.titleObjects = [veil, titleBell.shrine, titleBell.shade, edge];
  update.warmObjects = [shrine, shell];
  return update;
}

const shardCache = {};
function shard(kind) {
  if (shardCache[kind]) return shardCache[kind];
  const geometry = new T.BufferGeometry(), points = [], colors = [];
  const copper = kind === "fan", metal = new T.Color(bellMetal(kind));
  if (copper) metal.setRGB(metal.r * .8, metal.g * .24, metal.b * .2);
  const inner = copper ? 0x641b14 : 0x16383d, cut = copper ? 0x41151a : 0x10252a;
  const gold = 0xd9a441;
  const strip = [metal, gold, gold, gold, metal, cut, inner, gold, inner, cut];
  const tmpCol = new T.Color();
  function face(tint, a, b, c, d) {
    tmpCol.set(tint);
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      points.push(...p);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }
  let prev;
  const rim = [[-.62, -.06, .11], [-.38, -.23, .2], [-.14, -.19, .34], [.1, -.32, .19], [.36, -.18, .23], [.59, -.12, .05]];
  for (const [k, [a, bottom, top]] of rim.entries()) {
    const row = [[.66, bottom], [.64, -.05], [.67, -.04], [.66, .017], [.62, .025], [.56, top],
      [.45, top], [.50, .025], [.51, -.05], [.54, bottom]].map(([r, y]) => [r * sin(a), y, r * cos(a) - .54]);
    const center = [.59 * sin(a), 0, .59 * cos(a) - .54];
    for (let i = 0; i < row.length; i++) {
      const j = (i + 1) % row.length;
      if (prev) face(strip[i], prev[i], row[i], row[j], prev[j]);
      if (!prev) face(cut, row[i], row[j], center);
      if (k === rim.length - 1) face(cut, row[j], row[i], center);
    }
    prev = row;
  }
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  shardCache[kind] = geometry;
  return geometry;
}

export async function effects(scene, glow, instances, imprint, reduced, floorShadow, art, models, nextFrame) {
  const { mark, petal, charm: charmTex, ...maps } = art;
  const trail = swordTrail(scene), trail2 = swordTrail(scene), echo = resonance(scene, glow, reduced, models);
  await nextFrame();
  const soft = { transparent: true, depthWrite: false };
  const plane = new T.PlaneGeometry();
  const initCol = new T.Color(0xffffff);
  function sprites(map, count, add = false) {
    const b = instances(scene, plane, new T.MeshBasicMaterial({
      ...soft, map, blending: add ? T.AdditiveBlending : T.NormalBlending,
    }), count);
    b.setColorAt(0, initCol);
    return b;
  }
  const halos = sprites(glow, 112, true), stars = sprites(mark, 84), petals = sprites(petal, 72);
  const chips = instances(scene, new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 420);
  chips.setColorAt(0, initCol);
  const lances = instances(scene, new T.OctahedronGeometry(), new T.MeshBasicMaterial(soft), 160);
  lances.setColorAt(0, initCol);
  const metal = new T.MeshPhongMaterial({ vertexColors: true, shininess: 54, specular: 0x875537 });
  const bronze = instances(scene, shard("circle"), metal, 256);
  const copper = instances(scene, shard("fan"), metal, 256);
  const charm = sprites(charmTex, 36);
  const batches = [bronze, copper, charm, chips, lances, petals, stars, halos];
  for (const batch of batches) {
    batch.renderOrder = 3;
    batch.count = 0;
    batch.visible = false;
  }

  // Pooled wave meshes reuse materials with zero runtime shader recompilation.
  const wavePool = [];
  function acquireWaveMesh(map, tintHex = 0xffffff) {
    let mesh = wavePool.pop();
    if (!mesh) {
      const mat = new T.MeshBasicMaterial({ ...soft, map, side: T.DoubleSide });
      mat.forceSinglePass = true;
      mesh = new T.Mesh(plane, mat);
      mesh.renderOrder = 2;
      mesh.visible = false;
      scene.add(mesh);
    } else {
      mesh.material.map = map;
      mesh.material.opacity = 1;
    }
    mesh.material.color.setHex(tintHex);
    return mesh;
  }
  function releaseWaveMesh(mesh) {
    mesh.visible = false;
    wavePool.push(mesh);
  }
  const seedWave = acquireWaveMesh(maps.circle);
  releaseWaveMesh(seedWave);

  const broken = [], waves = [], bits = [], flares = [], tracks = [];
  const inverse = new T.Quaternion(), tilt = new T.Quaternion();
  const swordTip = new T.Vector3();
  function face(batch, camera, x, y, z, size, angle, tint, ratio = 1) {
    if (batch.count >= batch.instanceMatrix.count) return;
    if (angle) {
      tilt.set(0, 0, sin(angle * .5), cos(angle * .5));
      inverse.copy(camera.quaternion).multiply(tilt);
    }
    imprint(batch, x, y, z, size, size * ratio, 1, 0, 0, 0, tint, angle ? inverse : camera.quaternion);
  }
  function ripple(type, o, radius, life, height, lean = 0, tintHex = 0xffffff) {
    const mesh = acquireWaveMesh(maps[type] ?? maps.circle, tintHex);
    const vertical = type === "cleave";
    mesh.rotation.set(vertical ? 0 : -Math.PI / 2 + lean, (o.angle ?? o.facing) - (vertical ? Math.PI / 2 : 0), 0, "YXZ");
    mesh.position.set(o.x, height, o.z);
    if (vertical) mesh.translateX(radius * .56);
    mesh.visible = false;
    waves.push({ mesh, radius, life, t: 0, type });
    return mesh;
  }
  function scatter(o, count, kind, tintOverride = null) {
    if (reduced.matches) return;
    const flower = kind === "heal" || kind === "sakura";
    for (let i = 0; i < count && bits.length < 440; i++) {
      const a = i * 2.4 + Math.random(), speed = flower ? 1.2 + Math.random() * 2.5 : 2 + Math.random() * 6;
      const lift = flower ? 1.6 + Math.random() * 2.4 : 1 + Math.random() * 5;
      const snow = kind === "snow" || kind === "brake";
      bits.push({
        x: o.x, snow, y: flower || snow ? .1 : 1, z: o.z, a, speed, lift, flower, brake: kind === "brake",
        life: flower ? .63 + Math.random() * .45 : .19 + Math.random() * .23, t: 0,
        color: tintOverride ?? (flower ? (i % 3 ? 0xffaec9 : 0x90ffda) : i % 2 ? 0xffb213 : 0xfff7bd),
      });
    }
  }
  function react(event, b) {
    const hero = getHero(event.heroId ?? b.heroId);
    const heroTint = hero.flareTint;
    const heavyTint = hero.heavyTint;
    switch (event.type) {
      case "brake":
        if (!reduced.matches) scatter(event, 18, "brake");
        break;
      case "land":
        scatter(event.bell, event.bell.heavy ? 26 : 5, "snow");
        cue("land");
        break;
      case "dash":
        if (!reduced.matches) tracks.push({ type: "dash", x: b.x, y: b.y, z: b.z, angle: b.facing, t: 0, life: .34, tint: heroTint });
        break;
      case "hurt":
        if (event.armored) {
          ripple("quake", b, 2.5, .28, .9, 0, 0xffcc44);
          scatter(b, 16, "hit", 0xffd24c);
        } else if (event.knockdown) {
          ripple("quake", b, event.fatal ? 5.6 : 3.4, event.fatal ? .62 : .42, .8, 0, event.fatal ? 0xff2820 : 0xff6230);
          ripple("three", b, event.fatal ? 6.4 : 3.8, event.fatal ? .55 : .36, .12, 0, 0xc4271b);
          scatter(b, event.fatal ? 56 : 34, "hit", event.fatal ? 0xff3b28 : 0xff8844);
        } else {
          scatter(b, 12, "hit", 0xff6b44);
        }
        break;
      case "slam":
        ripple("quake", event, 2.4, .34, .12, 0, 0xd8e8ff);
        scatter(event, 26, "brake");
        break;
      case "wakeup":
        if (event.roll) {
          ripple("three", b, 2.4, .26, .12, 0, heroTint);
          scatter(b, 14, "snow");
        }
        break;
      case "victoryBurst":
        ripple("ward", b, 6.2, 1.15, .10, 0, 0xffe3a0);
        ripple("bloom", b, 8.4, 1.25, .12, 0, heroTint);
        ripple("ward", b, 10.8, 1.35, .08, 0, 0xffd066);
        scatter(b, 80, "heal", 0xffe3a0);
        scatter(b, 56, "sakura", hero.id === "miko" ? 0xff9ad0 : heroTint);
        break;
      case "defeatBurst":
        ripple("quake", b, 6.8, .95, .11, 0, 0xc4271b);
        ripple("three", b, 8.2, 1.1, .08, 0, 0x5c0c14);
        scatter(b, 64, "hit", 0xe03224);
        break;
      case "heal": {
        const healTint = hero.id === "oni" ? 0xff9244 : hero.id === "tengu" ? 0x52f6c8 : hero.id === "miko" ? 0xff8ec6 : 0xffffff;
        ripple(hero.id === "miko" ? "ward" : "bloom", b, 3.6, .78, .12, 0, healTint);
        scatter(b, 48, "heal", hero.id === "oni" ? 0xffaa44 : hero.id === "tengu" ? 0x58ffd6 : null);
        break;
      }
      case "splash":
        ripple(hero.id === "miko" ? "ward" : "quake", { x: event.x, z: event.z, angle: 0 }, event.radius, .32, .24, 0, heroTint);
        scatter({ x: event.x, z: event.z }, 14, hero.id === "miko" ? "sakura" : "hit", heroTint);
        break;
      case "impact": {
        const c = event.cast;
        if (c.kind === "fan") {
          for (let j = 0; j < 2; j++) ripple(j ? "crest" : "fan", c, c.radius * (1.1 - j * .14), .32 + j * .045, .45 + j * .12, .05 - j * .04);
          break;
        }
        if (c.kind === "circle" || c.kind === "donut") ripple(c.kind, c, c.radius, .3, c.kind === "donut" ? .82 : .24);
        tracks.push({ ...c, type: c.kind, t: 0, life: c.kind === "line" ? .19 : .3 });
        break;
      }
      case "slash": {
        const { move: m, hits } = event;
        // A shot that lands shows its own impact, not the technique that threw it.
        const vfx = m.isProjectile ? "" : m.vfx || "";
        const around = m.arc === -1, spinning = vfx === "whirl" || vfx === "flurry";
        // Directional blows leave their mark in the largest circle that fits the sector they hit.
        const edge = Math.sqrt(1 - (m.arc ?? WIDE) ** 2), ahead = m.reach / (1 + edge);
        const { x, z, angle } = m.sweep ?? { x: b.x, z: b.z, angle: b.facing };
        const at = around ? b : { x: x + sin(angle) * ahead, z: z + cos(angle) * ahead, facing: angle };
        const size = around ? m.reach : ahead * edge;
        const sweep = !around || spinning ? m.sweep : null;
        if (sweep) {
          const key = around ? "windthree" : m.arc === CHOP ? "windchop" : vfx === "slash2" ? "windtwo" : "windone";
          const high = vfx === "slash2";
          const wind = ripple(key, sweep, m.reach, .13, high ? 1.19 : vfx === "slash1" ? .66 : .44, 0, heroTint);
          wind.rotation.set(-Math.PI / 2, sweep.angle + (around ? 0 : key === "windtwo" ? DRIFT : -DRIFT), high ? -.1 : .035, "YZX");
        }
        if (vfx === "beam") {
          tracks.push({ type: "beam", angle: b.facing, x: b.x, z: b.z, width: m.width, radius: m.reach, t: 0, life: .39, tint: heroTint });
        } else if (vfx === "thrust" || vfx === "pillar") {
          tracks.push({ type: "beam", angle: b.facing, x: b.x, z: b.z, width: m.width || 1.8, radius: m.reach, t: 0, life: .26, tint: heroTint });
          if (vfx === "pillar") ripple("ward", at, m.width, .34, .18, 0, heroTint);
        } else if (vfx === "slash3" || vfx === "cleave" || vfx === "rise") {
          ripple("three", at, size, .45, .065, 0, heroTint);
          ripple("cleave", b, 2.05, .24, 1.55, 0, heroTint);
          scatter(at, 22, "snow");
        } else if (vfx === "slam" || vfx === "quake") {
          ripple("three", at, size, .54, .065, 0, heavyTint);
          ripple("quake", at, size, .42, .16, 0, heavyTint);
          scatter(at, 34, "hit", heavyTint);
        } else if (vfx === "moon") {
          ripple("skill", b, m.reach, .54, b.y + 1.24, .18, 0xffffff);
        } else if (spinning) {
          ripple("whirl", at, size, .36, b.y + 1.05, .12, heroTint);
          if (vfx === "flurry") ripple("cleave", b, 2.2, .2, 1.3, 0, heavyTint);
        } else if (vfx === "ward") {
          ripple("ward", at, size, .52, .14, 0, heroTint);
          scatter(at, 26, "sakura", 0xff9ad0);
        } else if (vfx === "nova") {
          ripple("three", b, m.reach, .6, .07, 0, heroTint);
          ripple(hero.id === "miko" ? "ward" : hero.id === "oni" ? "quake" : hero.id === "tengu" ? "whirl" : "skill",
            b, m.reach, .58, .35, .08, heroTint);
          scatter(b, 42, hero.id === "miko" ? "sakura" : "hit", heavyTint);
        }
        for (const [i, e] of hits.entries()) {
          if (e.hp <= 0) broken.push({ x: e.x, z: e.z, kind: e.kind, final: e.id === GOAL, t: -.15, scale: e.heavy ? 1.36 : 1 });
          if (i < 12 || sweep) flares.push({ x: e.x, y: e.heavy ? 1.54 : 1, z: e.z, type: m.name, vfx, t: 0, sweep, tint: heroTint });
          scatter(e, e.hp <= 0 ? 6 : 3, hero.id === "miko" ? "sakura" : m.name, e.hp <= 0 ? heavyTint : null);
        }
        break;
      }
    }
  }
  function clear() {
    for (const w of waves) releaseWaveMesh(w.mesh);
    broken.length = waves.length = bits.length = flares.length = tracks.length = 0;
  }
  const rippleRing = new T.Mesh(new T.RingGeometry(.979, 1, 96), new T.MeshBasicMaterial({
    color: 0xe8b95a, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }));
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.y = .035;
  rippleRing.visible = false;
  scene.add(rippleRing);
  const landing = new T.Group();
  for (const [inner, outer, color] of [[.69, .8, 0x131326], [.735, .77, 0xe8b85b]]) {
    const ring = new T.Mesh(new T.RingGeometry(inner, outer, 80),
      new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .04 + landing.children.length * .002;
    landing.add(ring);
  }
  landing.visible = false;
  scene.add(landing);

  function flourish(b, camera) {
    const k = b.move.age / b.move.duration;
    const fade = Math.min(1, k * 5, (1 - k) * 5);
    const id = b.heroId, count = id === "kitsune" ? 5 : id === "tengu" ? 6 : 12;
    for (let i = 0; i < count; i++) {
      const a = tau * i / count + k * 3.8;
      if (id === "kitsune") {
        const r = .85 + .3 * sin(k * Math.PI);
        face(halos, camera, cos(a) * r, .32 + i * .29 + k * .3, sin(a) * r, .34 * fade, .23 * sin(a), 0x6beeff, 1.7);
      } else if (id === "oni") {
        const u = Math.max(0, k - .28), r = .42 + u * 1.8;
        imprint(chips, cos(a) * r, .08 + u * (4 + i % 3 - 6 * u), sin(a) * r,
          .024 * fade, .085 * fade, .02 * fade, a, 0, a, 0xff8c3a);
      } else if (id === "tengu") {
        const u = (k * 2 + i / 6) % 1;
        face(halos, camera, (u - .5) * 2.6, .28 + i * .26, .3, 1.3 * fade * sin(Math.PI * u), .22, 0x52f6c8, .048);
      } else {
        const r = .64 + sin(Math.PI * k) * .53;
        face(petals, camera, r * cos(a), .28 + i * .14 + .26 * sin(a), r * sin(a), .14 * fade, a, 0xff8ec6, .67);
      }
    }
  }

  let ring = Infinity;
  function frame(b, dt, camera, heroRigObj, title) {
    const heroDef = getHero(b.heroId);
    const { blade, blade2 } = heroRigObj;
    const trailWidth = b.heroId === "oni" ? 1.45 : b.heroId === "miko" ? 1.15 : 1.0;
    trail(b, reduced.matches ? null : blade, heroDef.trailColors, trailWidth);
    trail2(b, reduced.matches ? null : blade2, heroDef.trailColors, .85);
    echo(b, camera, title);
    landing.visible = !reduced.matches && title?.land < .26;
    if (landing.visible) {
      const progress = title.land / .26;
      landing.scale.setScalar(1 - (1 - progress) ** 3);
      for (const line of landing.children) line.material.opacity = 1 - progress * progress;
    }
    for (const batch of batches) batch.count = 0;
    ring = title ? title.ring : ring + dt;
    rippleRing.visible = !reduced.matches && (ring < 1.6 || !!title?.halo);
    if (rippleRing.visible) {
      rippleRing.scale.setScalar(ring < 1.6 ? .5 + 8.5 * ring / 1.6 : .82);
      rippleRing.material.opacity = ring < 1.6 ? .5 * (1 - ring / 1.6) : title.halo;
    }
    if (title && b.move && !reduced.matches) flourish(b, camera);
    if (reduced.matches) broken.length = bits.length = flares.length = tracks.length = 0;
    const t = b.elapsed;
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i], k = (w.t += dt) / w.life;
      if (k >= .985) { releaseWaveMesh(w.mesh); waves.splice(i, 1); continue; }
      w.mesh.visible = true;
      if (w.type.startsWith("wind")) {
        w.mesh.scale.setScalar(w.radius * 2);
        w.mesh.rotation.y += (w.type === "windtwo" ? -1 : 1) * dt * 2 * DRIFT / w.life;
        w.mesh.material.opacity = 1 - k ** 3;
        continue;
      }
      const start = w.type === "skill" || w.type === "whirl" ? .58 : w.type === "three" || w.type === "ward" || w.type === "quake" ? .45 : w.type === "fan" || w.type === "crest" ? .18 : 0;
      const radius = w.type === "cleave" ? w.radius : w.type === "donut" ? (2.4 + (w.radius - 2.4) * k) / .9 : w.radius * (1 - (1 - start) * (1 - k) ** 3);
      w.mesh.scale.setScalar(radius * 2);
      w.mesh.material.opacity = Math.min(1, (1 - k) * 1.75);
      if (w.type === "skill" || w.type === "whirl" || w.type === "ward") {
        w.mesh.rotation.y += dt * tau / w.life * (w.type === "whirl" ? 1.6 : 1);
        if (w.type === "skill") w.mesh.position.y = 1.12 + sin(k * Math.PI) * .71;
      }
    }
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i], k = (f.t += dt) / .23;
      if (k >= 1) { flares.splice(i, 1); continue; }
      const s = (f.type === "ult" ? 2.36 : 1.55) * (1 - k * k);
      if (f.sweep && f.t < .12) {
        const a = Math.atan2(f.x - f.sweep.x, f.z - f.sweep.z) + Math.PI / 2;
        const y = f.vfx === "slash2" ? 1.14 : f.vfx === "slash1" ? .68 : .48;
        const weight = 1 - (f.t / .12) ** 3;
        imprint(lances, f.x, y, f.z, .13 * weight, .067 * weight, s * .74, .12, a, 0, f.tint);
        imprint(lances, f.x, y, f.z, .145 * weight, .031 * weight, s * .68, .12, a, 0, 0xfaffff);
      }
      const tint = f.type === "shot" || f.vfx === "beam" || f.vfx === "thrust" ? f.tint : 0xffaa22;
      face(halos, camera, f.x, f.y, f.z, s * 1.23, 0, tint);
      face(stars, camera, f.x, f.y, f.z, s, f.vfx === "beam" ? .79 : .23, 0xfff8cc);
      if (f.type === "shot") for (const j of [-1, 1]) face(charm, camera, f.x + j * k, f.y + k, f.z, s * .21, j * k * 5, 0xffffff);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const g = bits[i], k = (g.t += dt) / g.life;
      if (k >= 1) { bits.splice(i, 1); continue; }
      const a = g.a + (g.flower ? g.t * 2 : 0), r = (g.flower ? .95 : 0) + g.speed * g.t * (1 - k * .42);
      const x = g.x + r * sin(a), z = g.z + r * cos(a), y = g.y + g.t * (g.lift - (g.flower ? .7 : 10) * g.t);
      if (g.brake) {
        const s = .045 * (1 - k);
        face(halos, camera, x, y, z, s * 11, 0, 0x93bbf9);
        imprint(chips, x, y, z, s, s, s * 1.6, k * 4, a, 0, 0xe2f6ff);
      } else if (g.snow) face(halos, camera, x, y, z, .24 * (1 - k), 0, 0x93bbf9);
      else if (g.flower) face(petals, camera, x, y, z, .28 * (1 - k * k), a + k * 5, g.color);
      else {
        const s = 1 - k;
        imprint(chips, x, y, z, .065 * s, .035 * s, .29 * s, -g.lift * .17 + k * 2, a, k * 5, g.color);
      }
    }
    for (const s of b.shots) {
      const dx = sin(s.angle), dz = cos(s.angle);
      const sHero = getHero(s.heroId ?? b.heroId);
      const sTint = sHero.flareTint;
      if (sHero.id === "oni") {
        // Spinning fiery boulder projectile for Oni.
        face(halos, camera, s.x, 1, s.z, 1.25, 0, 0xff7b28);
        imprint(chips, s.x, 1, s.z, .32, .32, .32, t * 14, s.angle, t * 11, 0x553b34);
      } else if (sHero.id === "tengu") {
        // Sleek glowing emerald wind feather blades for Tengu.
        face(halos, camera, s.x, 1, s.z, .82, 0, 0x3ef7c9);
        imprint(lances, s.x, 1, s.z, .11, .04, .65, 0, s.angle, .2, 0x9effe8);
      } else {
        face(halos, camera, s.x, 1, s.z, .89, 0, sTint);
        face(charm, camera, s.x, 1.1, s.z, .41, .48 * sin(t * 25), sHero.id === "miko" ? 0xffd2ea : 0xffffff, 1.55);
      }
      const tail = Math.min(1.7, (s.move.reach - s.left) * .5);
      for (let i = -1; i <= 1; i++) {
        const d = tail * (i ? 1 : .82);
        imprint(lances, s.x - dx * d + dz * i * .085, 1 + i * .04, s.z - dz * d - dx * i * .085, .067, .081, d, 0, s.angle, 0, i ? sTint : 0xffffff);
      }
    }
    for (let i = tracks.length - 1; i >= 0; i--) {
      const e = tracks[i], k = (e.t += dt) / e.life;
      if (k >= 1) { tracks.splice(i, 1); continue; }
      const dx = sin(e.angle), dz = cos(e.angle), w = (1 - k) ** 2;
      if (e.type === "dash") {
        const x = b.x - e.x, z = b.z - e.z;
        const dTint = e.tint ?? 0x1daaff;
        for (let j = 0; j < 5; j++) {
          const f = (j + 1) / 6;
          face(halos, camera, e.x + x * f, .5 + e.y, e.z + z * f, 1.15 * w, 0, dTint);
          imprint(lances, e.x + x * .5 + dz * (f - .5), .25 + f * .73 + e.y, e.z + z * .5 - dx * (f - .5), .04 * w, .095 * w, Math.hypot(x, z) * .5, 0, e.angle, 0, j % 2 ? 0xe1ffff : dTint);
        }
      } else if (e.type === "line" || e.type === "beam") {
        const beam = e.type === "beam";
        const bTint = e.tint ?? 0x40dfff;
        if (beam) {
          const d = k * e.radius, x = e.x + dx * d, z = e.z + dz * d;
          imprint(lances, x, 1.52, z, .36, 1.64, .69, -.32, e.angle, 0, 0xdfffff);
          face(halos, camera, x, 1.33, z, 1.6, 0, bTint, 2.3);
          imprint(lances, e.x + dx * d * .5, .08, e.z + dz * d * .5, .18 * w, .04, d * .5, 0, e.angle, 0, 0x071a52);
          if (k < .78) scatter({ x, z }, 4, "snow");
        }
        if (!beam) {
          const d = e.radius * Math.min(1, e.t / .15);
          for (const side of [-1, 1]) {
            const x = e.x + dx * d + dz * side * .42, z = e.z + dz * d - dx * side * .42;
            scatter({ x, z }, 3, "snow");
            imprint(chips, x, .1, z, .036, .044, .58, .22, e.angle + side * .27, 0, 0xffcc53);
          }
        }
        const lines = beam ? 4 : 1;
        for (let j = -lines; j <= lines; j++) {
          const offset = e.width * j * (beam ? .22 : .47), d = e.radius * .5;
          const x = e.x + dx * d + dz * offset, z = e.z + dz * d - dx * offset;
          const color = beam ? (j ? bTint : 0xf8ffff) : (j ? 0xff522d : 0xffdfa1);
          const height = beam ? .7 + .45 * cos(j * 4) + k * .35 : .13 + .07 * cos(j * 3);
          imprint(lances, x, height, z, w * (j ? .055 : .14), w * (beam ? j ? .31 : .79 : .095), d, 0, e.angle, 0, color);
          face(halos, camera, x - dx * d * .8, height, z, w * 1.25, 0, color, beam ? 1.6 : .54);
          if (beam && j % 2 === 0) {
            const travel = d * (k * 2 - 1) + cos(j) * .7;
            imprint(lances, x + dx * travel, .59, z + dz * travel, .03 * w, 1.08 * w, .07, 1.13, e.angle, .38, 0xdbffff);
          }
        }
      } else {
        const n = e.type === "donut" ? 24 : 14;
        for (let j = 0; j < n; j++) {
          const a = e.angle + tau * j / n;
          const r = e.type === "donut" ? e.hole + (e.radius - e.hole) * k : e.radius * .97;
          const x = e.x + sin(a) * r, z = e.z + cos(a) * r;
          const high = e.type === "donut";
          const s = high ? .2 * (1 - k) : .42 * (1 - k);
          face(halos, camera, x, high ? .81 : s, z, s * 2, 0, 0xff6832, .74);
          imprint(lances, x, high ? .81 : s, z, .085 * w, s, .085 * w, high ? 0 : .6, a, 0, 0xffdc85);
        }
      }
    }
    for (let i = broken.length - 1; i >= 0; i--) {
      const e = broken[i], age = e.t += dt;
      if (age < 0) {
        if (e.final) {
          const a = Math.atan2(camera.position.x - e.x, camera.position.z - e.z);
          const x = e.x + 1.15 * sin(a), z = e.z + 1.15 * cos(a);
          const length = 1.9 * (1 + age / .15);
          imprint(lances, x, 1.49, z, length, .032, .08, 0, a, .32, 0xfff5bf);
          face(halos, camera, x, 1.49, z, length * 2, .32, 0xffbb44, .15);
        }
        continue;
      }
      if (age >= 1) { broken.splice(i, 1); continue; }
      const fragments = e.kind === "fan" ? copper : bronze;
      const count = e.final ? 21 : 7;
      if (e.final) {
        const burst = Math.min(1, age * 6), fade = 1 - T.MathUtils.smoothstep(age, .2, .74);
        face(halos, camera, e.x, 1.15, e.z, (2 + burst * 3.2) * fade, 0, 0xffac39);
        for (let j = 0; j < 108; j++) {
          const a = j * 2.4, lift = (1 - Math.exp(-age * 6)) * (1.4 + j % 13 * .34);
          const r = (.14 + burst * .7 + age * 2) * (.15 + j % 11 * .074);
          const size = (1 - age) * (.016 + j % 5 * .006);
          const x = e.x + sin(a) * r, z = e.z + cos(a) * r;
          imprint(chips, x, .78 + lift, z, size, size * (1 + 4 * (1 - burst)), size, 0, a, -.18 * sin(a), j % 3 ? 0xffd04f : 0xfffce2);
          if (j % 5 === 0) face(halos, camera, x, .78 + lift, z, size * 8, 0, 0xffb12d);
        }
      }
      const towardHero = Math.atan2(b.x - e.x, b.z - e.z);
      for (let j = 0; j < count; j++) {
        const a = e.final ? towardHero + .81 + j * (tau - 1.62) / (count - 1) : j * tau / count + e.x + e.z;
        const v = 3 + j % 4;
        const fall = (v + Math.sqrt(v * v + 4 * 10 * .78)) / 20;
        const bounce = Math.max(0, age - fall);
        const flight = Math.min(age, fall + .22);
        const r = (.25 + (flight - Math.min(.22, bounce) * .65) * (1.32 + j % 3)) * (e.final ? 2.25 : 1);
        const size = e.final ? [1.05, .63, .36][j % 3] : (j % 3 ? .32 : .8) * (e.kind === "fan" ? 1.65 : 1);
        const s = e.scale * size * Math.min(1, (1 - age) * 7);
        const y = (bounce ? Math.max(0, bounce * (2.2 - 10 * bounce)) : .78 + age * (v - 10 * age));
        if (!j && age >= fall && age - dt < fall) cue("chip");
        const angle = flight * (3 + j % 5);
        const rest = T.MathUtils.smoothstep(bounce, 0, .22);
        const sx = e.x + sin(a) * r, sz = e.z + cos(a) * r;
        imprint(fragments, sx, y + s * (.32 - .16 * rest), sz, s, s * (.68 + j % 4 * .16), s,
          angle * (1 - rest) + Math.PI * .5 * rest, a, flight * 4 + j);
        if (s > .48) imprint(floorShadow, sx, .02, sz, s * 1.42, s * .86, 1, -Math.PI / 2, a, 0);
        const h = age * (2.5 + j * .4);
        const x = e.x + r * .35 * sin(a + h), z = e.z + r * .35 * cos(a + h);
        imprint(chips, x, h + .52, z, .041, .105 * (1 - age), .04, 0, a, .3, 0xffe67a);
        if (!(j % 2)) face(halos, camera, x, h + .52, z, .28 * (1 - age), 0, 0xffad23);
      }
    }
    if (!b.cleared && (b.boost || b.aiming)) {
      blade.updateWorldMatrix(true, false);
      const auraCol = b.boost ? (b.heroId === "oni" ? 0xff7b28 : b.heroId === "tengu" ? 0x45f8c7 : 0xff799f) : heroDef.flareTint;
      for (let j = 0; j < 6; j++) {
        swordTip.set(0, 0, .2 + j * .2 * (LENGTH[b.heroId][0] - .2)).applyMatrix4(blade.matrixWorld);
        face(halos, camera, swordTip.x, swordTip.y, swordTip.z, .31, .1, auraCol);
      }
      face(stars, camera, swordTip.x, swordTip.y, swordTip.z, .31, t * 4, b.boost ? 0xaaffd0 : 0xeaffff);
    }
    for (const batch of batches) {
      const n = batch.count;
      batch.visible = n > 0;
      if (n > 0) {
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, n * 16);
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) {
          batch.instanceColor.clearUpdateRanges();
          batch.instanceColor.addUpdateRange(0, n * 3);
          batch.instanceColor.needsUpdate = true;
        }
      }
    }
  }
  const textures = Object.values(maps).filter(map => map !== maps.circle);
  const warmObjects = [landing, trail.mesh, trail2.mesh, seedWave, ...echo.warmObjects, ...batches];
  return { react, clear, frame, textures, warmObjects, titleObjects: [...echo.titleObjects, rippleRing] };
}
