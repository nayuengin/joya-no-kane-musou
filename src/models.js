import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const ink = 0x161937, navy = 0x313566, snow = 0xfff8e5, gold = 0xffbb43, red = 0xf33126;
const bronze = 0x286863, dark = 0x142736, amber = 0xff9024, stone = 0x586388;

const painted = new T.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x353444 });
painted.customProgramCacheKey = () => "painted-toon";
painted.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
    float key=dot(normal,normalize(vec3(-.53,.79,.32)));
    float bands=.62+.26*step(-.15,key)+.23*step(.45,key);
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight=outgoingLight*bands+edge*vec3(.09,.16,.25);
    #include <opaque_fragment>`);
};

const outline = new T.MeshBasicMaterial({ color: 0x100e28, side: T.BackSide });
outline.customProgramCacheKey = () => "ink-outline";
outline.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>",
    "vec3 transformed=position+normal*.012;");
};

// Shared transparent veil materials so circle/line/donut bells reuse one shader program.
export const bellVeilMaterial = painted.clone();
bellVeilMaterial.customProgramCacheKey = () => "painted-toon";
bellVeilMaterial.onBeforeCompile = painted.onBeforeCompile;
bellVeilMaterial.transparent = true;
bellVeilMaterial.depthWrite = false;
bellVeilMaterial.opacity = .16;

const fanMaterial = painted.clone();
fanMaterial.customProgramCacheKey = () => "painted-fan";
fanMaterial.onBeforeCompile = shader => {
  painted.onBeforeCompile(shader);
  shader.vertexShader = "attribute float opening;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
    vec3 transformed=position;
    transformed.y+=opening*smoothstep(.52,.72,position.y)*.28;
    transformed.z+=opening*.12*step(.5,position.z)*step(position.y,.54);`);
};

export const fanVeilMaterial = fanMaterial.clone();
fanVeilMaterial.customProgramCacheKey = () => "painted-fan";
fanVeilMaterial.onBeforeCompile = fanMaterial.onBeforeCompile;
fanVeilMaterial.transparent = true;
fanVeilMaterial.depthWrite = false;
fanVeilMaterial.opacity = .16;

export const outlineMaterial = outline;
export const paintedMaterial = painted;

export function inkOutline(mesh) {
  const shell = new T.Mesh(mesh.geometry, outline);
  mesh.add(shell);
}

function group(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent?.add(node);
  return node;
}

const _color = new T.Color();
const _v = new T.Vector3();

// Bake a single indexed vertex-coloured BufferGeometry per rigid part.
function buildGeometry(draw) {
  const parts = [];
  function add(shape, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (!shape.index) {
      const count = shape.attributes.position.count;
      const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      shape.setIndex(new T.BufferAttribute(idx, 1));
    }
    shape.deleteAttribute("uv");
    const count = shape.attributes.position.count;
    const colors = new Float32Array(count * 3);
    _color.set(color);
    const r = _color.r, g = _color.g, b = _color.b;
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = r; colors[i + 1] = g; colors[i + 2] = b;
    }
    shape.setAttribute("color", new T.BufferAttribute(colors, 3));
    if (rx) shape.rotateX(rx);
    if (ry) shape.rotateY(ry);
    if (rz) shape.rotateZ(rz);
    if (x || y || z) shape.translate(x, y, z);
    parts.push(shape);
  }
  draw({
    ell: (c, x, y, z, a, b, d, rz = 0, n = 10) =>
      add(new T.SphereGeometry(1, n, Math.max(3, Math.floor(n / 2))).scale(a, b, d), c, x, y, z, 0, 0, rz),
    box: (c, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) =>
      add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz),
    cone: (c, x, y, z, top, bottom, h, rz = 0, n = 12, depth = 1) =>
      add(new T.CylinderGeometry(top, bottom, h, n).scale(1, 1, depth), c, x, y, z, 0, 0, rz),
    ring: (c, x, y, z, r, t, rx = 0, arc = Math.PI * 2, rz = 0, radial = 5, tubular = 18) =>
      add(new T.TorusGeometry(r, t, radial, tubular, arc), c, x, y, z, rx, 0, rz),
    sweep: (c, points, n = 6) => {
      const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
      const g = new T.TubeGeometry(curve, points.length - 1, 1, n);
      const a = g.attributes.position;
      for (let k = 0; k < points.length; k++) {
        const center = curve.getPointAt(k / (points.length - 1));
        const rad = points[k][3];
        for (let j = 0; j <= n; j++) {
          const index = k * (n + 1) + j;
          _v.fromBufferAttribute(a, index).sub(center).multiplyScalar(rad).add(center);
          a.setXYZ(index, _v.x, _v.y, _v.z);
        }
      }
      g.computeVertexNormals();
      add(g, c, 0, 0, 0);
    },
    lathe: (c, points, n = 18, gap = 0) =>
      add(new T.LatheGeometry(points.map(p => new T.Vector2(...p)), n, gap, Math.PI * 2 - 2 * gap), c, 0, 0, 0),
  });
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

const sides = [-1, 1];
const katanaMaterial = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
let cachedKatanaGeo = null;

function katanaGeometry() {
  if (cachedKatanaGeo) return cachedKatanaGeo;
  const points = [], colors = [], indices = [];
  const rows = 48;
  const warm = new T.Color(0xffbc75);
  for (const side of sides) {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, z = .14 + .76 * t;
      const tip = Math.max(0, (t - .875) * 8);
      const width = .064 * (1 - .25 * t) * (1 - tip);
      const back = .032 + .055 * t * t - .023 * tip;
      const hamon = .29 + .055 * Math.sin(6 * Math.PI * t);
      const gleam = Math.exp(-((t - .68) ** 2) / .022);
      const bands = [[0, 0, 0xffffff], [.09, .004, 0xfbffff], [hamon - .038, .007, 0xc1d9e8],
        [hamon, .008, 0xffffff], [hamon + .038, .009, 0xe6f3fa], [.74, .014, 0x9aaec4],
        [.79, .014, 0xfafaff], [.89, .011, 0xdde4ea], [.91, .01, 0x4284b2], [1, 0, 0x253c63]];
      const first = points.length / 3;
      for (const [i, [height, x, tint]] of bands.entries()) {
        points.push(side * x * (1 - tip), back - width * (1 - height), z);
        _color.set(tint);
        if (height > .3 && height < .9) _color.lerp(warm, gleam * (height - .22));
        colors.push(_color.r, _color.g, _color.b);
        if (!j || !i) continue;
        const a = first + i - bands.length - 1, b = first + i - 1;
        indices.push(a, a + 1, b);
        if (j < rows) indices.push(b, a + 1, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  cachedKatanaGeo = geometry;
  return geometry;
}

let heroCache = null;

function ensureHeroPart1() {
  if (heroCache?.part1) return;
  heroCache ??= {};
  heroCache.chest = buildGeometry(({ cone, ell, ring, box }) => {
    cone(ink, 0, .19, 0, .217, .145, .42, 0, 14, .68);
    cone(navy, 0, -.04, 0, .168, .232, .24, 0, 14, .77);
    cone(gold, 0, 0, 0, .183, .208, .11, 0, 14, .92);
    cone(0xaa501f, 0, 0, 0, .197, .199, .013, 0, 14, .92);
    box(snow, .081, .211, .09, .117, .353, .037, -.35);
    for (const i of sides) {
      ell(gold, i * .033, 0, .181, .045, .033, .025, 0, 8);
      box(gold, i * .054, -.085, .18, .017, .159, .016, i * .22);
      ell(gold, i * .07, -.165, .18, .021, .037, .017, 0, 8);
    }
    box(gold, -.015, .208, .115, .027, .43, .022, -.45);
    ring(gold, 0, .22, -.136, .111, .014, 0, 5.85, -1.43, 5, 18);
    ell(red, 0, .427, 0, .201, .096, .181, 0, 10);
    ell(0xad102a, 0, .4, .017, .19, .054, .176, .14, 10);
  });
  heroCache.head = buildGeometry(({ ell, cone, sweep }) => {
    ell(0xc8cdec, 0, .097, -.031, .148, .158, .15, 0, 10);
    ell(snow, 0, .077, .066, .138, .173, .141, 0, 12);
    ell(snow, 0, -.012, .127, .074, .076, .094, 0, 10);
    for (const i of sides) {
      cone(snow, i * .101, .229, .068, .006, .073, .248, -i * .13, 8, .68);
      cone(red, i * .102, .226, .094, .003, .044, .17, -i * .13, 8, .6);
      ell(red, i * .067, .081, .192, .071, .035, .01, i * .53, 8);
      ell(red, i * .048, .162, .182, .013, .047, .013, -i * .42, 6);
      ell(red, i * .072, .025, .177, .041, .01, .013, i * .55, 6);
      ell(ink, i * .064, .087, .198, .057, .021, .013, i * .45, 8);
      sweep(snow, [[i * .06, .16, -.09, .07], [i * .124, .115, -.101, .048], [i * .19, .076, -.13, .001]], 6);
      sweep(0xb8c2dc, [[i * .067, .123, -.11, .057], [i * .112, .08, -.105, .042], [i * .167, .024, -.14, .001]], 6);
      ell(gold, i * .061, .087, .203, .023, .009, .007, i * .45, 6);
    }
    ell(ink, 0, -.009, .22, .016, .011, .008, 0, 6);
  });
  heroCache.hair = buildGeometry(({ ell, sweep }) => {
    ell(gold, 0, .017, -.023, .069, .061, .057, 0, 8);
    for (const [x, y, z, r] of [[-.21, .03, -.34, .053], [-.14, -.12, -.41, .07], [.01, -.18, -.47, .078],
      [.22, -.06, -.39, .058], [.14, .04, -.48, .071], [-.05, .12, -.4, .056]]) {
      sweep(y < 0 ? 0xd8dff7 : snow, [[0, .04, -.04, .042], [x * .3, .105 + y * .22, -.15, r],
        [x * .68, .11 + y * .44, z * .63, r * .88], [x * .95, .06 + y * .8, z * .86, r * .46], [x, y, z, .001]], 6);
    }
    for (const i of sides) sweep(gold, [[0, .05, 0, .009], [i * .08, -.06, -.12, .009], [i * .095, -.21, -.16, .005]], 5);
  });
  heroCache.tail = buildGeometry(({ box }) => {
    box(red, 0, 0, -.07, .103, .014, .155);
    box(gold, .044, 0, -.07, .007, .016, .154);
  });
  heroCache.part1 = true;
}

function ensureHeroPart2() {
  if (heroCache?.part2) return;
  heroCache ??= {};
  heroCache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(i > 0 ? snow : ink, 0, 0, 0, .089, .095, .094, 0, 10);
      cone(i > 0 ? snow : ink, 0, -.15, 0, .085, i > 0 ? .14 : .073, .32, 0, 12);
    }),
    hand: buildGeometry(({ cone, ell, box, lathe }) => {
      if (i > 0) {
        lathe(snow, [[.18, -.254], [.17, -.19], [.136, -.07], [.132, .015]], 18);
        lathe(navy, [[.12, 0], [.13, -.115], [.164, -.254]], 18);
        lathe(gold, [[.164, -.24], [.164, -.255], [.182, -.255], [.181, -.23], [.176, -.23]], 18);
        cone(ink, 0, -.137, 0, .057, .046, .21, 0, 10);
        box(gold, .003, -.139, -.145, .012, .15, .012, -.51, 0, -.12);
        for (let k = 0; k < 5; k++) ell(gold, .025 + .026 * Math.sin(k * 1.257), -.16 + .026 * Math.cos(k * 1.257), -.153, .014, .014, .009, 0, 6);
      } else {
        cone(dark, 0, -.117, 0, .063, .05, .264, 0, 10);
        for (const y of [-.02, -.2]) cone(gold, 0, y, 0, .068, .069, .018, 0, 12);
      }
      ell(ink, 0, i > 0 ? -.232 : -.265, 0, .054, .075, .067, 0, 8);
    }),
    leg: buildGeometry(({ cone, sweep }) => {
      cone(navy, 0, -.193, 0, .116, .166, .493, 0, 12, 1.14);
      cone(gold, 0, -.422, 0, .166, .168, .017, 0, 12, 1.14);
      for (const side of sides) {
        for (const x of [-.065, 0, .065]) {
          cone(ink, x, -.26, side * (x === 0 ? .157 : .143), .008, .016, .31, -x * .86, 6, .6);
        }
        for (let j = 0; j < 3; j++) {
          const r = .076 - j * .021;
          const points = Array.from({ length: 7 }, (_, k) => {
            const x = Math.cos(k * Math.PI / 6) * r;
            const y = -.398 + Math.sin(k * Math.PI / 6) * r;
            return [x, y, side * (.191 - Math.abs(x) * .31), .005];
          });
          sweep(gold, points, 4);
        }
      }
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(snow, 0, -.194, 0, .075, .047, .36, 0, 12);
      for (let j = 0; j < 4; j++) cone(0x978da0, 0, -.088 - j * .067, 0, .072 - j * .005, .072 - j * .005, .009, .13 * i, 10);
      ell(ink, 0, -.375, .04, .072, .069, .139, 0, 10);
      ell(gold, 0, -.433, .046, .071, .013, .126, 0, 10);
    }),
  }));
  heroCache.sword = buildGeometry(({ box, ell }) => {
    box(ink, 0, 0, 0, .036, .036, .33);
    ell(gold, 0, 0, .14, .094, .076, .018, 0, 10);
    for (let i = 0; i < 6; i++) box(gold, 0, 0, -.13 + i * .045, .04, .04, .012, .36);
  });
  heroCache.blade = katanaGeometry();
  heroCache.part2 = true;
}

function ensureHeroGeometries() {
  ensureHeroPart1();
  ensureHeroPart2();
  return heroCache;
}

export function warmHeroGeometryPart1() { ensureHeroPart1(); }
export function warmHeroGeometryPart2() { ensureHeroPart2(); }
export function warmHeroGeometry() { ensureHeroGeometries(); }

const _tailWhite = new T.Color(0xffffff);
const _tailMat = new T.Matrix4();
const _tailAcc = new T.Matrix4();

function updateTailBatch(rig) {
  const { hips, chest, limbs, tailBatch } = rig;
  if (!tailBatch) return;
  hips.updateMatrix();
  chest.updateMatrix();
  _tailAcc.multiplyMatrices(hips.matrix, chest.matrix);
  let idx = 0;
  for (let s = 0; s < limbs.length; s++) {
    const tails = limbs[s].tails;
    _tailMat.copy(_tailAcc);
    for (let k = 0; k < tails.length; k++) {
      tails[k].updateMatrix();
      _tailMat.multiply(tails[k].matrix);
      tailBatch.setMatrixAt(idx++, _tailMat);
    }
  }
  tailBatch.instanceMatrix.needsUpdate = true;
}

function buildHeroRig(material, withOutline) {
  const g = ensureHeroGeometries();
  const root = group(), hips = group(root, 0, .85), chest = group(hips, 0, .13);
  const head = group(chest, 0, .48), hair = group(head, 0, .15, -.115);
  const attach = (parent, geo, mat = material, out = withOutline) => {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    if (out) inkOutline(m);
    return m;
  };
  attach(chest, g.chest);
  attach(head, g.head);
  attach(hair, g.hair);
  const limbs = sides.map((i, idx) => {
    const arm = group(chest, i * .178, .35), hand = group(arm, 0, -.284);
    const leg = group(hips, i * .105, 0), shin = group(leg, 0, -.398);
    const ribbon = group(chest, i * .073, .423, -.12);
    attach(arm, g.limbs[idx].arm);
    attach(hand, g.limbs[idx].hand);
    attach(leg, g.limbs[idx].leg);
    attach(shin, g.limbs[idx].shin);
    const tails = [];
    for (let k = 0; k < 6; k++) {
      const joint = k ? group(tails[k - 1], 0, 0, -.14) : ribbon;
      joint.rotation.z = i * .94;
      joint.rotation.x = k ? 0 : -.35;
      tails.push(joint);
    }
    arm.rotation.z = .27 * i;
    leg.rotation.z = .09 * i;
    ribbon.rotation.y = -.38 * i;
    return { i, arm, hand, leg, shin, tails };
  });
  // Batch all 12 scarf segments into one InstancedMesh (12 draw calls -> 1).
  const tailBatch = new T.InstancedMesh(g.tail, material, 12);
  tailBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tailBatch.frustumCulled = false;
  if (withOutline) {
    for (let i = 0; i < 12; i++) tailBatch.setColorAt(i, _tailWhite);
  }
  root.add(tailBatch);

  const sword = group(limbs[0].hand, 0, -.268, 0);
  attach(sword, g.sword, material, false);
  const blade = new T.Mesh(g.blade, withOutline ? katanaMaterial : material);
  sword.add(blade);
  sword.rotation.x = 1.15;
  const rig = { root, hips, chest, head, hair, limbs, sword, blade, tailBatch };
  updateTailBatch(rig);
  return rig;
}

export function swordsman() {
  return buildHeroRig(painted, true);
}

export function swordsmanGhost(material) {
  return buildHeroRig(material, false);
}

export function copyHeroPose(src, dst) {
  dst.root.position.copy(src.root.position);
  dst.root.quaternion.copy(src.root.quaternion);
  dst.hips.position.copy(src.hips.position);
  dst.hips.quaternion.copy(src.hips.quaternion);
  dst.chest.quaternion.copy(src.chest.quaternion);
  dst.head.quaternion.copy(src.head.quaternion);
  dst.hair.quaternion.copy(src.hair.quaternion);
  for (let idx = 0; idx < src.limbs.length; idx++) {
    const a = src.limbs[idx], b = dst.limbs[idx];
    b.arm.quaternion.copy(a.arm.quaternion);
    b.hand.quaternion.copy(a.hand.quaternion);
    b.leg.quaternion.copy(a.leg.quaternion);
    b.shin.quaternion.copy(a.shin.quaternion);
    for (let k = 0; k < a.tails.length; k++) b.tails[k].quaternion.copy(a.tails[k].quaternion);
  }
  dst.sword.quaternion.copy(src.sword.quaternion);
  dst.blade.position.copy(src.blade.position);
  dst.blade.quaternion.copy(src.blade.quaternion);
  dst.blade.scale.copy(src.blade.scale);
  updateTailBatch(dst);
}

export const bellMetal = kind => kind === "fan" ? 0xba5232 : bronze;

const bellGeoCache = new Map();
let commonBellBronzeGeo = null;
let commonBellCopperGeo = null;
let commonEnemyBodyGeo = null;

function ensureCommonBellBase(copper) {
  if (copper && commonBellCopperGeo) return commonBellCopperGeo;
  if (!copper && commonBellBronzeGeo) return commonBellBronzeGeo;
  const metal = copper ? 0xba5232 : bronze;
  const g = buildGeometry(({ lathe, ell, cone, ring, sweep }) => {
    lathe(metal, [[.56, .31], [.63, .32], [.598, .54], [.51, .72], [.76, .765], [.687, .923],
      [.592, 1.3], [.526, 1.74], [.497, 1.88], [.419, 2], [.282, 2.064], [0, 2.088]], 18);
    for (const [y, r, h] of [[.322, .643, .06], [.764, .776, .109], [.911, .712, .035], [1.71, .55, .048], [2.016, .393, .025]]) {
      lathe(gold, [[r - .055, y - .009], [r, y], [r - h * .4, y + h], [r - .06, y + h]], 16);
    }
    ring(bronze, 0, 2.169, 0, .153, .058, 0, Math.PI * 2, 0, 5, 16);
    for (const [y, r, num] of [[1.835, .511, 12], [1.947, .457, 10]]) {
      for (let j = 0; j < num; j++) ell(gold, r * Math.sin(j * 6.283 / num), y, r * Math.cos(j * 6.283 / num), .048, .048, .048, 0, 6);
    }
    ell(dark, 0, 1.504, .514, .353, .191, .084, 0, 8);
    ell(amber, 0, 1.495, .577, .257, .131, .056, 0, 8);
    ell(0xffed73, 0, 1.479, .603, .219, .104, .043, 0, 8);
    ell(ink, 0, 1.52, .65, .028, .123, .018, 0, 6);
    ell(dark, 0, 1.09, .635, .225, .158, .044, 0, 8);
    for (let k = -2; k <= 2; k++) ell(gold, .081 * k, 1.141 - k * k * .022, .683 - .016 * Math.abs(k), .051, .119, .02, -k * .61, 6);
    ell(0xab4b21, 0, 1.083, .7, .041, .037, .018, 0, 6);
    for (const i of sides) {
      sweep(gold, [[0, 1.546, .649, .036], [i * .19, 1.596, .608, .045], [i * .35, 1.73, .44, .012]], 5);
      sweep(gold, [[i * .286, .955, .646, .025], [i * .433, 1.01, .537, .022], [i * .492, 1.124, .431, .023], [i * .574, 1.06, .357, .02]], 5);
    }
    for (let i = 0; i < 12; i++) cone(gold, .697 * Math.sin(i * .524), .753, .697 * Math.cos(i * .524), .09, 0, .116, 0, 4);
  });
  if (copper) commonBellCopperGeo = g;
  else commonBellBronzeGeo = g;
  return g;
}

function ensureCommonEnemyBody() {
  if (commonEnemyBodyGeo) return commonEnemyBodyGeo;
  commonEnemyBodyGeo = buildGeometry(({ ell, cone }) => {
    ell(0x5c1324, 0, .627, .27, .562, .196, .412, 0, 8);
    ell(red, 0, .577, .371, .504, .125, .309, 0, 8);
    for (const i of sides) {
      ell(ink, i * .73, .55, 0, .107, .293, .11, i * .48, 6);
      ell(dark, i * .823, .348, 0, .136, .156, .152, 0, 6);
      cone(gold, i * .789, .471, 0, .14, .135, .072, i * .41, 6);
      ell(ink, i * .323, .24, 0, .131, .245, .16, 0, 6);
      ell(ink, i * .338, .117, .07, .184, .118, .241, 0, 6);
      cone(snow, i * .357, .664, .607, .081, .004, .244, i * .12, 6);
      cone(snow, i * .164, .445, .649, .003, .053, .147, i * .14, 6);
    }
  });
  return commonEnemyBodyGeo;
}

export function bellGeometry(kind) {
  if (bellGeoCache.has(kind)) return bellGeoCache.get(kind);
  const metal = bellMetal(kind);
  const suspended = kind === "shrine";
  const base = ensureCommonBellBase(kind === "fan");
  const extra = buildGeometry(({ lathe, ell, cone, ring, sweep }) => {
    if (kind === "donut") {
      ring(gold, 0, 1.01, 0, 1.1, .094, Math.PI / 2, Math.PI * 2, 0, 5, 20);
      ring(amber, 0, 1.03, 0, 1.24, .032, Math.PI / 2, Math.PI * 2, 0, 5, 20);
      for (const i of sides) cone(gold, i * .85, 1.02, 0, .065, .065, .59, Math.PI / 2, 6);
    }
    if (kind === "fan") {
      lathe(metal, [[.65, .65], [1.09, .22], [1.19, .25], [1.18, .32], [.67, .76]], 18, .82);
      lathe(metal, [[1.09, .22], [1.2, .25], [1.19, .34], [1.05, .45], [.94, .43], [1.09, .22]], 18);
      ring(gold, 0, .28, 0, 1.16, .055, Math.PI / 2, Math.PI * 2, 0, 5, 20);
    }
    if (suspended) {
      lathe(metal, [[.62, .28], [.82, .29], [.81, .4], [.68, .55], [.68, .76]], 20);
      lathe(gold, [[.82, .3], [.84, .32], [.84, .36], [.8, .38]], 20);
      for (let j = 0; j < 16; j++) {
        const a = j * Math.PI / 8;
        ell(gold, .688 * Math.sin(a), .58, .688 * Math.cos(a), .037, .099, .037, 0, 6);
      }
    }
    for (const i of sides) {
      if (kind === "line") sweep(gold, [[i * .35, 1.94, 0, .14], [i * .49, 2.15, .21, .13], [i * .53, 2.41, .52, .089], [i * .46, 2.64, 1.04, .006]], 5);
      else sweep(gold, [[i * .373, 1.934, 0, .114], [i * .529, 1.99, 0, .137], [i * .599, 2.122, 0, .091],
        [i * .567, 2.229, 0, .054], [i * .47, 2.33, 0, .004]], 5);
    }
  });
  const list = suspended ? [base, extra] : [base, ensureCommonEnemyBody(), extra];
  const merged = mergeGeometries(list, false);
  extra.dispose();
  if (kind === "circle") merged.scale(1.14, .81, 1.14);
  if (kind === "line") merged.scale(.76, 1.18, .88);
  bellGeoCache.set(kind, merged);
  return merged;
}

const bellOutlineCache = new Map();
let commonOutlineShell = null;

function ensureCommonOutlineShell() {
  if (commonOutlineShell) return commonOutlineShell;
  commonOutlineShell = buildGeometry(({ lathe, ell, cone, ring }) => {
    lathe(ink, [[.56, .31], [.63, .32], [.598, .54], [.51, .72], [.76, .765], [.687, .923],
      [.592, 1.3], [.526, 1.74], [.497, 1.88], [.419, 2], [.282, 2.064], [0, 2.088]], 16);
    ring(ink, 0, 2.169, 0, .153, .058, 0, Math.PI * 2, 0, 4, 12);
    for (const i of sides) {
      ell(ink, i * .73, .55, 0, .107, .293, .11, i * .48, 6);
      ell(ink, i * .823, .348, 0, .136, .156, .152, 0, 6);
      ell(ink, i * .323, .24, 0, .131, .245, .16, 0, 6);
      ell(ink, i * .338, .117, .07, .184, .118, .241, 0, 6);
    }
  });
  return commonOutlineShell;
}

// Silhouette-only back-face outline geometry cuts enemy outline triangles by ~60% with identical visual edge.
export function bellOutlineGeometry(kind) {
  if (bellOutlineCache.has(kind)) return bellOutlineCache.get(kind);
  const base = ensureCommonOutlineShell();
  const extra = buildGeometry(({ lathe, cone, ring, sweep }) => {
    if (kind === "donut") {
      ring(ink, 0, 1.01, 0, 1.1, .094, Math.PI / 2, Math.PI * 2, 0, 4, 16);
      for (const i of sides) cone(ink, i * .85, 1.02, 0, .065, .065, .59, Math.PI / 2, 5);
    }
    if (kind === "fan") {
      lathe(ink, [[.65, .65], [1.09, .22], [1.19, .25], [1.18, .32], [.67, .76]], 16, .82);
      lathe(ink, [[1.09, .22], [1.2, .25], [1.19, .34], [1.05, .45], [.94, .43], [1.09, .22]], 16);
    }
    for (const i of sides) {
      if (kind === "line") sweep(ink, [[i * .35, 1.94, 0, .14], [i * .49, 2.15, .21, .13], [i * .53, 2.41, .52, .089], [i * .46, 2.64, 1.04, .006]], 5);
      else sweep(ink, [[i * .373, 1.934, 0, .114], [i * .529, 1.99, 0, .137], [i * .599, 2.122, 0, .091],
        [i * .567, 2.229, 0, .054], [i * .47, 2.33, 0, .004]], 5);
    }
  });
  const merged = mergeGeometries([base, extra], false);
  extra.dispose();
  if (kind === "circle") merged.scale(1.14, .81, 1.14);
  if (kind === "line") merged.scale(.76, 1.18, .88);
  bellOutlineCache.set(kind, merged);
  return merged;
}

export function bell(kind) {
  const root = group();
  const geo = bellGeometry(kind);
  const mesh = new T.Mesh(geo, kind === "fan" ? fanMaterial : painted);
  root.add(mesh);
  return root;
}

let cachedLanternGeo = null;

export function lanternGeometry() {
  if (cachedLanternGeo) return cachedLanternGeo;
  cachedLanternGeo = buildGeometry(({ box, cone, ell }) => {
    box(stone, 0, .09, 0, 1, .18, 1);
    box(stone, 0, .274, 0, .79, .19, .79);
    box(snow, 0, .372, 0, .79, .038, .79);
    for (const i of sides) for (const j of sides) box(gold, i * .455, .146, j * .455, .103, .083, .103);
    cone(stone, 0, .65, 0, .249, .443, .59, 0, 4);
    box(stone, 0, 1, 0, .66, .13, .66);
    box(0xffc35c, 0, 1.275, 0, .426, .46, .426);
    for (const i of sides) {
      box(stone, i * .214, 1.265, 0, .082, .436, .512);
      ell(amber, i * .257, 1.265, 0, .007, .123, .114, 0, 8);
      ell(stone, i * .265, 1.272, -.039, .008, .114, .092, 0, 8);
      box(dark, 0, 1.231, i * .221, .373, .017, .025);
      for (const j of sides) box(dark, j * .033, 1.267, i * .221, .016, .443, .025);
    }
    box(ink, 0, 1.497, 0, .766, .101, .766);
    box(stone, 0, 1.547, 0, 1.1, .099, 1.1);
    for (const i of sides) for (const j of sides) box(gold, i * .529, 1.59, j * .529, .127, .108, .127, .25 * i);
    box(snow, 0, 1.613, 0, 1.117, .065, 1.117);
    box(snow, 0, 1.693, 0, .768, .129, .768);
    cone(snow, 0, 1.767, 0, .119, .475, .174, 0, 4);
    ell(gold, 0, 1.852, 0, .184, .07, .184, 0, 8);
    for (let k = 0; k < 7; k++) ell(stone, .111 * Math.cos(k * .898), 1.896, .111 * Math.sin(k * .898), .069, .088, .073, 0, 6);
    ell(snow, 0, 1.967, 0, .129, .128, .129, 0, 8);
  });
  return cachedLanternGeo;
}

export function lantern() {
  const root = group();
  root.add(new T.Mesh(lanternGeometry(), painted));
  return root;
}

const _p1 = new T.Vector3();
const _p2 = new T.Vector3();
const _zAxis = new T.Vector3(0, 0, 1);
const _one = new T.Vector3(1, 1, 1);
const _q1 = new T.Quaternion();

export function pose(model, b, dt, finale = 0) {
  const { root, hips, chest, head, hair, sword, blade, limbs } = model;
  const { sin, cos } = Math;
  const motion = b.move, t = b.elapsed, air = Math.min(1, b.y * 4);
  const tuck = air * T.MathUtils.smoothstep(b.vy, -6, 5);
  const brace = sin(Math.PI * b.brace / .14);
  const p = motion ? Math.min(1, motion.age / motion.duration) : 0;
  const offset = motion ? motion.age - motion.windup : 0;
  const strike = motion ? T.MathUtils.smoothstep(offset, -.085, .085) : 0;
  const amount = motion ? Math.min(1, motion.age * 23, (1 - p) * 3.5) : 0;
  const side = motion?.name === "two" ? -1 : 1;
  const thrust = motion?.name === "shot" || motion?.name === "beam";
  const raise = motion?.name === "heal" || motion?.name === "ult";
  const overhead = motion?.name === "three";
  const charge = motion?.cost ? Math.sin(Math.PI * Math.min(1, motion.age / motion.windup)) : 0;
  const sink = overhead ? Math.sin(Math.PI * T.MathUtils.smoothstep(offset, -.17, -.02)) : charge;
  const cut = motion?.name === "one" || motion?.name === "two";
  const sweep = amount * (thrust ? .34 - strike * .64 : raise ? .2 + .38 * charge : side * (strike * 2 - 1) * (overhead ? .24 : 1));
  const spin = motion?.name === "skill" ? Math.PI * 2 * T.MathUtils.smoothstep(offset, -.215, 0) : 0;
  const hurt = b.recoil ? Math.sin(Math.PI * (b.recoil / .25) ** 2) : 0;
  const kneel = b.kneel ? hurt : 0;
  const away = (b.away ?? 0) - root.rotation.y;
  const dash = Math.max(0, Math.min(1, (.78 - b.dashWait) * 28, (b.dashWait - .5) * 10));
  const plant = motion?.step ? T.MathUtils.smoothstep(Math.abs(offset), 0, .1) : 1;
  const running = b.running * (1 - dash) * plant * (1 - air) * (1 - .78 * brace);
  root.position.set(b.x, b.y, b.z);
  const turn = b.facing - root.rotation.y;
  root.rotation.y += Math.atan2(sin(turn), cos(turn)) * (motion?.contact ? 1 : 1 - Math.exp(-dt * (motion ? 48 : 19)));
  hips.position.y = .85 + .014 * sin(3 * t) * (1 - running) + running * (.055 * cos(b.stride) ** 2 - .068)
    - dash * .16 - amount * .055 - sink * .15 - hurt * (b.kneel ? .34 : .15) - .09 * brace;
  hips.rotation.y = -.09 * sin(b.stride) * running + spin + (cut ? .23 * side * amount : 0);
  chest.rotation.set(.085 + running * .25 + dash * .68 + amount * (raise ? -.18 : .13), sweep * 1.03 + .17 * sin(b.stride) * running, -.12 * sweep - .23 * dash);
  chest.rotation.x += .33 * sink + .99 * (hurt - kneel) * cos(away) + .82 * kneel + .36 * brace + .31 * tuck - .12 * air;
  chest.rotation.z -= .99 * hurt * sin(away);
  if (cut) chest.rotation.y -= side * .48 * amount;
  head.rotation.set(-chest.rotation.x * .59, -chest.rotation.y * .55, .042 * sin(t * 1.9));
  hair.rotation.set(.13 * sin(t * 6) + .1 * running, -.16 * sin(5 * t), .12 * cos(t * 4));
  for (const { i, arm, hand, leg, shin, tails } of limbs) {
    const gait = sin(b.stride) * i * running;
    // Lengthen the swing at the ends without speeding up the planted foot.
    leg.rotation.x = -gait * (.52 + .18 * gait ** 4) - .18 * running - dash * i * .91 - i * .34 * amount;
    leg.rotation.x -= (tuck * .84 + i * air * .48) * (1 - dash) + brace * (.5 + .2 * i);
    leg.rotation.z = i * (.13 + .13 * amount);
    shin.rotation.x = running * (.19 + Math.max(0, cos(b.stride) * i) * 1.07) + (air * .23 + tuck * 1.06) * (1 - dash)
      + dash * (i > 0 ? .95 : .06) + amount * .17 + brace * .98;
    leg.rotation.x -= sink * .63 + .23 * hurt + kneel * (i === 1 ? 1.26 : -.43);
    shin.rotation.x += sink * 1.14 + hurt * .46 + kneel * (i === 1 ? 1.04 : 1.25);
    arm.rotation.x = gait * .66 - .11 - (i < 0 ? (raise ? 2.38 : 1.37) : .48) * amount + dash * (i < 0 ? .88 : -1.45);
    arm.rotation.y = i < 0 ? sweep * 1.31 : -.26 * sweep;
    arm.rotation.z = i * (.245 + .12 * running + .06 * sin(t * 3) + .43 * air + .54 * amount);
    arm.rotation.z += i * 1.04 * (hurt - kneel);
    arm.rotation.x -= hurt * .86 - kneel * (i === 1 ? 1.4 : .3) + i * (tuck - .38 * air) + brace * .34;
    if (i < 0) arm.rotation.x += raise ? charge * .9 : overhead ? amount * (strike * 2.1 - 1.2) : cut ? .44 * side * amount : 0;
    hand.rotation.x = -.12 - running * .32 - amount * .29;
    for (let k = 0; k < tails.length; k++) {
      const joint = tails[k];
      joint.rotation.x = (k === 0 ? -.58 + running * .54 + dash * .18 : .048) + .12 * sin(t * 5.2 - k * .77 + i) + (k === 0 ? amount * .49 : 0);
      joint.rotation.y = k === 0 ? -.47 * i + .33 * sweep : .084 * sin(4 * t - k * .8);
      joint.rotation.z = k === 0 ? i * 1.12 : .09 * cos(t * 4 - k * .79);
    }
  }
  sword.rotation.set(.68 - amount * .5 + running * .92 + dash * 1.52 + (thrust ? amount * 1.55 : 0), -.62 + 1.76 * sweep, -.68 + amount * .8);
  blade.scale.set(1, 1, 1);
  blade.rotation.z = 0;
  blade.position.z = 0;
  if (motion && !raise && !thrust) {
    // Extend only the luminous edge, keeping the guard in the hand.
    const weight = cut ? amount : 1 - T.MathUtils.smoothstep(Math.abs(offset), .009, overhead ? .044 : .094);
    const reach = motion.contact ?? (motion.step ? 1.72 : Math.min(3, motion.reach));
    const arc = cut ? side * (strike - .5) * 2.8 : 0;
    _p1.set(sin(arc) * reach, cut ? 1.02 - .27 * side : 1.02, cos(arc) * reach);
    if (overhead && offset < 0) {
      _p2.set(0, 3.4, .6);
      root.localToWorld(_p2);
      sword.parent.worldToLocal(_p2).sub(sword.position);
      sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p2.normalize()), amount);
    }
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    const length = _p1.length();
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), weight);
    blade.scale.z += weight * T.MathUtils.clamp((length - .9) / .76, 0, .5);
    blade.scale.x = blade.scale.y = 1 + .45 * weight;
    blade.position.z = .14 * (1 - blade.scale.z);
  }
  if (finale > 0) {
    const k = T.MathUtils.smoothstep(finale, 0, .4);
    const settle = (node, x, y, z) => node.rotation.set(
      node.rotation.x * (1 - k) + x * k, node.rotation.y * (1 - k) + y * k, node.rotation.z * (1 - k) + z * k);
    root.position.y *= 1 - k;
    root.rotation.y += Math.atan2(sin(b.facing - root.rotation.y), cos(b.facing - root.rotation.y)) * k;
    hips.position.y = hips.position.y * (1 - k) + .79 * k;
    settle(hips, 0, 0, 0);
    settle(chest, .08 + .027 * sin(finale * 4), -.23, -.05);
    settle(head, -.12, .33 + .035 * cos(finale * 3), .045);
    settle(hair, .26 + .19 * sin(finale * 6), -.53 + .22 * cos(finale * 4), .15 * sin(finale * 5));
    for (const { i, arm, hand, leg, shin, tails } of limbs) {
      settle(leg, -.22 + i * .18, 0, i * .26);
      settle(shin, .44, 0, 0);
      settle(arm, i < 0 ? -.78 : .51, 0, i * (i < 0 ? .76 : .48));
      settle(hand, i < 0 ? -.38 : -.28, 0, 0);
      tails.forEach((joint, j) => {
        const wind = finale * 5 - j * .88 + i * .58;
        settle(joint, (j ? .03 : .22) + .18 * sin(wind), j ? .11 * cos(wind) : -.96 - i * .29,
          j ? .12 * sin(wind) : i * .87);
      });
    }
    _p1.set(-1.32, .42, .68);
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), k);
    blade.scale.lerp(_one, k);
    blade.rotation.z = 1.1 * k;
    blade.position.z *= 1 - k;
  }
  updateTailBatch(model);
}

export function bellPose(e, time) {
  const cast = e.cast, age = e.impact?.age;
  const power = cast ? 1 - cast.remaining / cast.delay : 0;
  const release = age === undefined ? 0 : 1 - T.MathUtils.smoothstep(age, 0, .35);
  const bounce = Math.sin(time * 7 + e.id);
  let x = e.x, z = e.z, y = .05 + Math.abs(bounce) * .16 + e.stun;
  let pitch = -e.stun * .8, yaw = e.angle, roll = bounce * .09, stretch = 1;
  if (e.drop) y = 6 * (1 - (1 - e.drop / .4) ** 2);
  if (cast || e.impact) {
    y = .05;
    roll = 0;
    if (e.kind === "line") {
      const back = cast ? .5 * power * power : 0;
      x -= Math.sin(yaw) * back;
      z -= Math.cos(yaw) * back;
      pitch = power ** 3 * .68 + release * .92;
      stretch = 1 - .25 * power;
    } else if (e.kind === "circle") {
      if (cast) {
        const left = cast.remaining;
        y += 1.64 * T.MathUtils.smoothstep(power, 0, .84) * Math.min(1, left * 30);
      }
      stretch = 1 - .3 * release + .08 * Math.sin((age || 0) * 32) * release;
    } else if (e.kind === "fan") {
      yaw += power * 1.28 + release * (1.28 - 2.77 * T.MathUtils.smoothstep(age || 0, 0, .095));
      pitch = -.48 * power ** 2 + release * .42;
      roll = -power * .61 + release * .48;
    } else {
      y += .41 * (1 - power) + .21 * Math.sin(time * 54) ** 2 * (power + release);
      stretch += .14 * Math.sin(time * 54) * power - .42 * power + .19 * release;
    }
  }
  return { x, y, z, pitch, yaw, roll, stretch, glow: Math.max(power, release, e.stun / .27) };
}
