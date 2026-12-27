import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DEFAULT_HERO } from "./rules.js";

const ink = 0x161937, navy = 0x313566, snow = 0xfff8e5, gold = 0xffbb43, red = 0xf33126;
const bronze = 0x286863, dark = 0x142736, amber = 0xff9024, stone = 0x586388;
const iron = 0x252633, crimson = 0xc81e2b, vermilion = 0xe83b28, teal = 0x155d63, cyan = 0x56f5d2, sakura = 0xff9ac9, skin = 0xffe9dc, jet = 0x151522;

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
    cone: (c, x, y, z, top, bottom, h, rz = 0, n = 12, depth = 1, rx = 0) =>
      add(new T.CylinderGeometry(top, bottom, h, n).scale(1, 1, depth), c, x, y, z, rx, 0, rz),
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

function makeBladeGeometry(length = .76, baseWidth = .064, curve = .055, tintA = 0xc1d9e8, tintB = 0x4284b2, warmHex = 0xffbc75) {
  const points = [], colors = [], indices = [];
  const rows = 44;
  const warm = new T.Color(warmHex);
  for (const side of sides) {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, z = .14 + length * t;
      const tip = Math.max(0, (t - .875) * 8);
      const width = baseWidth * (1 - .25 * t) * (1 - tip);
      const back = .032 + curve * t * t - .023 * tip;
      const hamon = .29 + .055 * Math.sin(6 * Math.PI * t);
      const gleam = Math.exp(-((t - .68) ** 2) / .022);
      const bands = [[0, 0, 0xffffff], [.09, .004, 0xfbffff], [hamon - .038, .007, tintA],
        [hamon, .008, 0xffffff], [hamon + .038, .009, 0xe6f3fa], [.74, .014, 0x9aaec4],
        [.79, .014, 0xfafaff], [.89, .011, 0xdde4ea], [.91, .01, tintB], [1, 0, 0x253c63]];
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
  return geometry;
}

// Per-hero lazy geometry caches so unselected heroes never add load/start cost.
const heroCaches = new Map();

function buildKitsunePart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, ring, box }) => {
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
  cache.head = buildGeometry(({ ell, cone, sweep }) => {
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
  cache.hair = buildGeometry(({ ell, sweep }) => {
    ell(gold, 0, .017, -.023, .069, .061, .057, 0, 8);
    for (const [x, y, z, r] of [[-.21, .03, -.34, .053], [-.14, -.12, -.41, .07], [.01, -.18, -.47, .078],
      [.22, -.06, -.39, .058], [.14, .04, -.48, .071], [-.05, .12, -.4, .056]]) {
      sweep(y < 0 ? 0xd8dff7 : snow, [[0, .04, -.04, .042], [x * .3, .105 + y * .22, -.15, r],
        [x * .68, .11 + y * .44, z * .63, r * .88], [x * .95, .06 + y * .8, z * .86, r * .46], [x, y, z, .001]], 6);
    }
    for (const i of sides) sweep(gold, [[0, .05, 0, .009], [i * .08, -.06, -.12, .009], [i * .095, -.21, -.16, .005]], 5);
  });
  cache.tail = buildGeometry(({ box }) => {
    box(red, 0, 0, -.07, .103, .014, .155);
    box(gold, .044, 0, -.07, .007, .016, .154);
  });
}

function buildKitsunePart2(cache) {
  cache.limbs = sides.map(i => ({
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
  cache.sword = buildGeometry(({ box, ell }) => {
    box(ink, 0, 0, 0, .036, .036, .33);
    ell(gold, 0, 0, .14, .094, .076, .018, 0, 10);
    for (let i = 0; i < 6; i++) box(gold, 0, 0, -.13 + i * .045, .04, .04, .012, .36);
  });
  cache.blade = makeBladeGeometry();
}

// === ONI (金剛): Broad iron armor, twin crimson/gold horns, thick shimenawa back rope, spiked iron kanabo ===
function buildOniPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, box, ring, sweep }) => {
    // Broad iron cuirass + crimson under-robe.
    cone(iron, 0, .21, 0, .29, .21, .46, 0, 12, .78);
    cone(crimson, 0, -.04, 0, .22, .27, .24, 0, 12, .82);
    // Tiger-stripe gold & black waist sash.
    cone(gold, 0, .02, 0, .24, .25, .13, 0, 12, .88);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      box(jet, Math.sin(a) * .23, .02, Math.cos(a) * .20, .036, .13, .03, 0, a);
    }
    // Layered armored shoulder pauldrons.
    for (const i of sides) {
      box(iron, i * .29, .38, 0, .19, .12, .24, -i * .35);
      box(gold, i * .32, .34, 0, .18, .032, .25, -i * .35);
      box(crimson, i * .26, .43, 0, .14, .05, .20, -i * .25);
      ell(gold, i * .12, .27, .19, .05, .05, .025, 0, 8);
    }
    // Sacred thick shimenawa braided rope arched behind shoulders.
    sweep(snow, [[-.28, .28, -.17, .052], [-.18, .48, -.22, .068], [0, .56, -.24, .076],
      [.18, .48, -.22, .068], [.28, .28, -.17, .052]], 7);
    for (let k = -2; k <= 2; k++) {
      ring(gold, k * .11, .48 - Math.abs(k) * .055, -.22, .072, .014, .35, Math.PI * 2, k * .45, 4, 10);
    }
    ell(crimson, 0, .45, 0, .23, .09, .19, 0, 10);
  });
  cache.head = buildGeometry(({ ell, cone, sweep }) => {
    ell(jet, 0, .11, -.02, .165, .17, .165, 0, 10);
    // Fierce vermilion Oni mask with gold brow and white fangs.
    ell(vermilion, 0, .085, .07, .155, .175, .145, 0, 12);
    ell(iron, 0, -.01, .14, .095, .055, .07, 0, 8);
    for (const i of sides) {
      // Sweeping twin Oni horns rising high.
      sweep(gold, [[i * .09, .21, .07, .042], [i * .16, .34, .09, .032], [i * .19, .48, .12, .014], [i * .17, .55, .14, .003]], 6);
      cone(crimson, i * .095, .23, .07, .038, .046, .08, -i * .3, 8);
      // Glowing gold eyes & dark brows.
      ell(jet, i * .065, .11, .195, .06, .028, .016, -i * .35, 8);
      ell(amber, i * .062, .102, .205, .036, .015, .01, -i * .35, 6);
      // White tusks jutting up from jaw.
      cone(snow, i * .06, .02, .195, .003, .022, .09, i * .18, 6);
    }
  });
  cache.hair = buildGeometry(({ sweep, ell }) => {
    ell(gold, 0, .04, -.02, .075, .065, .06, 0, 8);
    // Wild spiky black mane.
    for (const [x, y, z, r] of [[-.26, .16, -.22, .068], [-.15, .24, -.28, .072], [0, .28, -.31, .078],
      [.15, .24, -.28, .072], [.26, .16, -.22, .068], [-.18, -.06, -.32, .064], [.18, -.06, -.32, .064]]) {
      sweep(jet, [[0, .03, -.03, .05], [x * .5, y * .55, z * .55, r], [x, y, z, .005]], 5);
    }
  });
  cache.tail = buildGeometry(({ box }) => {
    // Shide zig-zag paper talismans & gold cords fluttering from the back shimenawa.
    box(snow, 0, 0, -.07, .09, .014, .14);
    box(vermilion, 0, 0, -.07, .022, .018, .14);
  });
}

function buildOniPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell, box }) => {
      ell(iron, 0, 0, 0, .115, .115, .11, 0, 10);
      cone(crimson, 0, -.15, 0, .10, .095, .32, 0, 10);
      box(gold, i * .07, -.14, 0, .04, .18, .13);
    }),
    hand: buildGeometry(({ cone, ell }) => {
      cone(iron, 0, -.12, 0, .085, .072, .27, 0, 10);
      for (const y of [-.02, -.2]) cone(gold, 0, y, 0, .092, .092, .024, 0, 10);
      ell(vermilion, 0, -.265, 0, .072, .08, .078, 0, 8);
    }),
    leg: buildGeometry(({ cone, box }) => {
      cone(iron, 0, -.195, 0, .135, .185, .49, 0, 10, 1.12);
      cone(gold, 0, -.415, 0, .186, .188, .028, 0, 10, 1.12);
      box(crimson, 0, -.25, .16, .14, .28, .035);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(iron, 0, -.19, 0, .095, .068, .36, 0, 10);
      for (let j = 0; j < 3; j++) cone(gold, 0, -.09 - j * .09, 0, .094 - j * .008, .094 - j * .008, .018, 0, 10);
      ell(jet, 0, -.375, .04, .088, .07, .15, 0, 10);
      ell(gold, 0, -.433, .046, .085, .015, .135, 0, 10);
    }),
  }));
  // Kanabo handle + pommel ring.
  cache.sword = buildGeometry(({ cone, ring, ell }) => {
    cone(crimson, 0, 0, 0, .034, .036, .38, 0, 8, 1, Math.PI / 2);
    ring(gold, 0, 0, -.19, .055, .013, Math.PI / 2, Math.PI * 2, 0, 5, 12);
    ell(gold, 0, 0, .17, .072, .072, .032, 0, 10);
  });
  // Huge spiked iron Kanabo head (extends along +Z to match blade contact reach).
  cache.blade = buildGeometry(({ cone, ell }) => {
    cone(iron, 0, 0, .59, .092, .052, .86, 0, 8, 1, Math.PI / 2);
    ell(iron, 0, 0, 1.02, .09, .09, .06, 0, 8);
    // Gold reinforcement bands.
    for (const [z, r] of [[.26, .062], [.58, .078], [.88, .096]]) {
      cone(gold, 0, 0, z, r, r, .042, 0, 8, 1, Math.PI / 2);
    }
    // Iron/gold spikes jutting radially along the club.
    for (let row = 0; row < 4; row++) {
      const z = .36 + row * .18;
      const baseR = .058 + row * .011;
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + (row % 2) * (Math.PI / 4);
        ell(gold, Math.cos(a) * (baseR + .026), Math.sin(a) * (baseR + .026), z, .024, .024, .024, 0, 5);
      }
    }
  });
}

// === TENGU (疾風): Sleek yamabushi gear, beaked Tengu mask, flapping twin black-cyan wings, dual short blades ===
function buildTenguPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, box }) => {
    cone(snow, 0, .19, 0, .20, .14, .41, 0, 12, .68);
    cone(teal, 0, -.04, 0, .155, .21, .23, 0, 12, .74);
    cone(ink, 0, 0, 0, .17, .19, .09, 0, 12, .88);
    // Crossed yamabushi gold yuigesa sash + white pom-poms (bonten).
    for (const i of sides) {
      box(gold, i * .075, .21, .11, .042, .40, .024, i * .36);
      ell(snow, i * .10, .33, .135, .044, .044, .04, 0, 7);
      ell(snow, i * .075, .17, .145, .042, .042, .038, 0, 7);
    }
    ell(teal, 0, .42, 0, .18, .08, .16, 0, 10);
  });
  cache.head = buildGeometry(({ ell, cone }) => {
    ell(jet, 0, .10, -.02, .142, .152, .145, 0, 10);
    // Crimson Karasu-Tengu mask with sharp projecting beak & black-gold tokin cap.
    ell(crimson, 0, .08, .065, .135, .16, .135, 0, 10);
    // Prominent sharp bird beak along +Z.
    cone(jet, 0, .055, .22, .005, .052, .17, 0, 6, .75, Math.PI / 2 + .18);
    cone(gold, 0, .06, .165, .044, .054, .04, 0, 6, .75, Math.PI / 2);
    // Yamabushi tokin pillbox cap on forehead.
    cone(jet, 0, .245, .095, .055, .062, .095, 0, 8, 1, .32);
    cone(gold, 0, .22, .095, .066, .066, .016, 0, 8, 1, .32);
    for (const i of sides) {
      ell(jet, i * .06, .105, .188, .055, .022, .014, i * .42, 6);
      ell(cyan, i * .058, .105, .196, .032, .012, .008, i * .42, 6);
    }
  });
  cache.hair = buildGeometry(({ sweep }) => {
    for (const [x, y, z, r] of [[-.19, .08, -.28, .042], [0, .14, -.36, .052], [.19, .08, -.28, .042],
      [-.11, -.04, -.34, .048], [.11, -.04, -.34, .048]]) {
      sweep(jet, [[0, .04, -.04, .036], [x * .55, .08 + y * .5, z * .55, r], [x, y, z, .003]], 5);
    }
  });
  // Twin articulated crow wings (one per side, built for side = +1 and mirrored via geometry for -1).
  cache.wings = sides.map(i => buildGeometry(({ box, sweep }) => {
    // Wing arm spar.
    sweep(jet, [[0, 0, 0, .035], [i * .32, .16, -.10, .042], [i * .66, .24, -.16, .025], [i * .92, .12, -.22, .006]], 6);
    // Layered primary feathers (jet black with glowing cyan tips).
    for (let f = 0; f < 6; f++) {
      const fx = i * (.18 + f * .13);
      const fy = .14 + Math.sin(f * .5) * .08 - f * .02;
      const fz = -.08 - f * .024;
      const len = .48 - f * .035;
      box(f % 2 ? jet : 0x1e2742, fx, fy - len * .42, fz, .095, len, .022, i * (.18 + f * .11), -i * .2);
      box(cyan, fx + i * (.04 + f * .02), fy - len * .82, fz - .01, .052, .11, .016, i * (.18 + f * .11), -i * .2);
    }
  }));
  cache.tail = buildGeometry(({ box }) => {
    box(teal, 0, 0, -.07, .078, .012, .15);
    box(cyan, .03, 0, -.07, .012, .015, .15);
  });
}

function buildTenguPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(teal, 0, 0, 0, .082, .086, .084, 0, 8);
      cone(snow, 0, -.15, 0, .078, .07, .31, 0, 10);
    }),
    hand: buildGeometry(({ cone, ell }) => {
      cone(jet, 0, -.12, 0, .058, .048, .26, 0, 8);
      for (const y of [-.03, -.19]) cone(cyan, 0, y, 0, .064, .064, .016, 0, 10);
      ell(jet, 0, -.265, 0, .052, .072, .062, 0, 8);
    }),
    leg: buildGeometry(({ cone }) => {
      cone(snow, 0, -.193, 0, .108, .152, .49, 0, 10, 1.1);
      cone(teal, 0, -.42, 0, .152, .154, .026, 0, 10, 1.1);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(jet, 0, -.194, 0, .07, .045, .36, 0, 10);
      for (let j = 0; j < 3; j++) cone(snow, 0, -.09 - j * .08, 0, .072 - j * .006, .072 - j * .006, .014, .14 * i, 8);
      ell(jet, 0, -.375, .04, .068, .066, .135, 0, 8);
      ell(cyan, 0, -.433, .046, .066, .013, .122, 0, 8);
    }),
  }));
  cache.sword = buildGeometry(({ box, ell }) => {
    box(jet, 0, 0, 0, .032, .032, .26);
    ell(gold, 0, 0, .12, .072, .056, .016, 0, 8);
  });
  cache.blade = makeBladeGeometry(.58, .058, .032, 0x7efce0, 0x199e8a, 0x90ffff);
}

// === MIKO (桜花): White haori, flowing crimson hakama, big red-white camellia ribbon, floating charms, golden shakujo ===
function buildMikoPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, box }) => {
    // Crisp white kosode bodice + red collar trim.
    cone(snow, 0, .20, 0, .195, .145, .41, 0, 14, .72);
    box(crimson, .06, .24, .11, .036, .31, .022, -.32);
    box(crimson, -.06, .24, .11, .036, .31, .022, .32);
    // Flowing crimson hakama upper skirt + gold obi.
    cone(crimson, 0, -.06, 0, .165, .285, .28, 0, 14, .88);
    cone(gold, 0, .04, 0, .178, .192, .085, 0, 14, .90);
    // Big ornamental bow on back of obi.
    for (const i of sides) {
      ell(snow, i * .11, .04, -.19, .095, .055, .042, i * .25, 8);
      ell(gold, i * .11, .04, -.21, .042, .028, .024, i * .25, 6);
    }
    ell(crimson, 0, .04, -.20, .045, .042, .045, 0, 8);
    ell(snow, 0, .41, 0, .17, .07, .155, 0, 10);
  });
  cache.head = buildGeometry(({ ell, box }) => {
    // Glossy jet-black hair crown + fair face + subtle shrine maiden features.
    ell(jet, 0, .105, -.025, .152, .16, .152, 0, 12);
    ell(skin, 0, .072, .06, .132, .155, .13, 0, 12);
    // Fringe bangs.
    ell(jet, 0, .19, .08, .145, .062, .11, 0, 10);
    // Big camellia red-white ribbon + golden bells atop head!
    for (const i of sides) {
      ell(crimson, i * .135, .265, .02, .105, .062, .042, i * .35, 8);
      ell(snow, i * .115, .275, .045, .068, .036, .03, i * .35, 6);
      ell(gold, i * .07, .225, .075, .028, .028, .028, 0, 6);
      // Crisp eyes & brows.
      ell(jet, i * .05, .078, .182, .026, .02, .01, 0, 6);
      ell(sakura, i * .05, .074, .188, .014, .012, .006, 0, 6);
    }
    ell(gold, 0, .25, .035, .042, .042, .042, 0, 8);
    ell(crimson, 0, .005, .182, .018, .009, .008, 0, 6);
    box(sakura, 0, .155, .18, .035, .035, .01, Math.PI / 4);
  });
  cache.hair = buildGeometry(({ ell, sweep }) => {
    ell(crimson, 0, .02, -.02, .068, .058, .052, 0, 8);
    // Long flowing black shrine hair.
    for (const [x, y, z, r] of [[-.15, -.36, -.16, .062], [-.06, -.44, -.20, .07], [.06, -.44, -.20, .07],
      [.15, -.36, -.16, .062], [0, -.48, -.22, .072]]) {
      sweep(jet, [[x * .25, .04, -.04, .045], [x * .65, -.16, -.13, r], [x, y, z, .012]], 6);
    }
  });
  // 3 floating glowing talisman charms orbiting behind Miko.
  cache.charm = buildGeometry(({ box }) => {
    box(snow, 0, 0, 0, .14, .28, .016);
    box(crimson, 0, 0, .01, .10, .22, .008);
    box(gold, 0, 0, -.01, .10, .22, .008);
  });
  cache.tail = buildGeometry(({ box }) => {
    box(snow, 0, 0, -.07, .085, .013, .15);
    box(sakura, 0, 0, -.07, .032, .016, .15);
  });
}

function buildMikoPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(snow, 0, 0, 0, .086, .09, .09, 0, 10);
      cone(snow, 0, -.15, 0, .084, .135, .31, 0, 12);
    }),
    hand: buildGeometry(({ lathe, cone, ell }) => {
      // Wide flowing miko furisode sleeves on both arms!
      lathe(snow, [[.175, -.245], [.165, -.18], [.132, -.065], [.128, .015]], 14);
      lathe(crimson, [[.118, 0], [.126, -.11], [.160, -.245]], 14);
      lathe(gold, [[.160, -.235], [.160, -.248], [.178, -.248], [.176, -.228]], 14);
      cone(skin, 0, -.14, 0, .048, .04, .21, 0, 8);
      ell(skin, 0, -.255, 0, .048, .062, .055, 0, 8);
    }),
    leg: buildGeometry(({ cone }) => {
      // Wide pleated crimson hakama legs.
      cone(crimson, 0, -.193, 0, .13, .21, .493, 0, 12, 1.15);
      cone(gold, 0, -.424, 0, .208, .21, .018, 0, 12, 1.15);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      // White tabi socks + crimson zori sandals.
      cone(snow, 0, -.194, 0, .072, .046, .36, 0, 10);
      ell(snow, 0, -.375, .04, .068, .066, .135, 0, 10);
      ell(crimson, 0, -.433, .046, .07, .014, .126, 0, 10);
    }),
  }));
  // Shakujo staff shaft.
  cache.sword = buildGeometry(({ cone, ell }) => {
    cone(jet, 0, 0, -.12, .022, .022, .72, 0, 8, 1, Math.PI / 2);
    ell(gold, 0, 0, -.48, .034, .034, .034, 0, 8);
    cone(gold, 0, 0, .22, .034, .026, .08, 0, 8, 1, Math.PI / 2);
  });
  // Ornate golden Shakujo finial ring + 6 jingling gold rings + crimson tassel along +Z.
  cache.blade = buildGeometry(({ cone, ring, ell }) => {
    cone(gold, 0, 0, .42, .024, .028, .44, 0, 8, 1, Math.PI / 2);
    ring(gold, 0, 0, .82, .165, .022, Math.PI / 2, Math.PI * 2, 0, 6, 18);
    // Central sacred lotus core inside the ring.
    ell(sakura, 0, 0, .82, .052, .032, .075, 0, 8);
    ell(gold, 0, 0, .99, .038, .038, .058, 0, 8);
    // 6 small golden chime rings threaded around the finial.
    for (const side of sides) {
      for (let k = 0; k < 3; k++) {
        const a = (.45 + k * .58) * side;
        ring(0xffe788, Math.sin(a) * .17, 0, .82 + Math.cos(a) * .15, .044, .011, 0, Math.PI * 2, 0, 5, 10);
      }
    }
    // Red silk tassel below the finial.
    cone(crimson, 0, -.07, .58, .024, .045, .18, 0, 8);
  });
}

function getHeroCache(heroId = DEFAULT_HERO) {
  let c = heroCaches.get(heroId);
  if (!c) { c = {}; heroCaches.set(heroId, c); }
  return c;
}

function ensureHeroPart1(heroId = DEFAULT_HERO) {
  const cache = getHeroCache(heroId);
  if (cache.part1) return;
  if (heroId === "oni") buildOniPart1(cache);
  else if (heroId === "tengu") buildTenguPart1(cache);
  else if (heroId === "miko") buildMikoPart1(cache);
  else buildKitsunePart1(cache);
  cache.part1 = true;
}

function ensureHeroPart2(heroId = DEFAULT_HERO) {
  const cache = getHeroCache(heroId);
  if (cache.part2) return;
  if (heroId === "oni") buildOniPart2(cache);
  else if (heroId === "tengu") buildTenguPart2(cache);
  else if (heroId === "miko") buildMikoPart2(cache);
  else buildKitsunePart2(cache);
  cache.part2 = true;
}

function ensureHeroGeometries(heroId = DEFAULT_HERO) {
  ensureHeroPart1(heroId);
  ensureHeroPart2(heroId);
  return getHeroCache(heroId);
}

export function warmHeroGeometryPart1(heroId = DEFAULT_HERO) { ensureHeroPart1(heroId); }
export function warmHeroGeometryPart2(heroId = DEFAULT_HERO) { ensureHeroPart2(heroId); }
export function warmHeroGeometry(heroId = DEFAULT_HERO) { ensureHeroGeometries(heroId); }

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

function buildHeroRig(heroId, material, withOutline) {
  const g = ensureHeroGeometries(heroId);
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

  const armX = heroId === "oni" ? .24 : heroId === "miko" ? .165 : .178;
  const legX = heroId === "oni" ? .128 : .105;

  const limbs = sides.map((i, idx) => {
    const arm = group(chest, i * armX, .35), hand = group(arm, 0, -.284);
    const leg = group(hips, i * legX, 0), shin = group(leg, 0, -.398);
    const ribbon = group(chest, i * (heroId === "oni" ? .16 : .073), heroId === "miko" ? .06 : .423, heroId === "oni" ? -.20 : -.12);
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

  // Hero-specific articulated back features: Tengu flapping wings, Miko orbiting charms.
  let wings = null;
  if (g.wings) {
    wings = sides.map((i, idx) => {
      const wing = group(chest, i * .10, .33, -.14);
      attach(wing, g.wings[idx]);
      return wing;
    });
  }
  let charms = null;
  if (g.charm) {
    charms = group(chest, 0, .28, -.28);
    for (let k = 0; k < 3; k++) {
      const a = k * (Math.PI * 2 / 3);
      const cNode = group(charms, Math.sin(a) * .36, Math.cos(a) * .24, -.08);
      attach(cNode, g.charm, withOutline ? katanaMaterial : material, false);
    }
  }

  const tailBatch = new T.InstancedMesh(g.tail, material, 12);
  tailBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tailBatch.frustumCulled = false;
  if (withOutline) {
    for (let i = 0; i < 12; i++) tailBatch.setColorAt(i, _tailWhite);
  }
  root.add(tailBatch);

  const sword = group(limbs[0].hand, 0, -.268, 0);
  attach(sword, g.sword, material, false);
  const useBasicBlade = (heroId === "kitsune" || heroId === "tengu") && withOutline;
  const blade = new T.Mesh(g.blade, useBasicBlade ? katanaMaterial : material);
  if (withOutline && !useBasicBlade) inkOutline(blade);
  sword.add(blade);
  sword.rotation.x = 1.15;

  // Dual-wield second short blade in left hand for Tengu!
  let sword2 = null, blade2 = null;
  if (heroId === "tengu") {
    sword2 = group(limbs[1].hand, 0, -.268, 0);
    attach(sword2, g.sword, material, false);
    blade2 = new T.Mesh(g.blade, useBasicBlade ? katanaMaterial : material);
    sword2.add(blade2);
    sword2.rotation.x = 1.15;
  }

  const rig = { heroId, root, hips, chest, head, hair, limbs, sword, blade, sword2, blade2, tailBatch, wings, charms };
  updateTailBatch(rig);
  return rig;
}

export function heroRig(heroId = DEFAULT_HERO) {
  return buildHeroRig(heroId, painted, true);
}

export function heroGhost(heroId = DEFAULT_HERO, material) {
  return buildHeroRig(heroId, material, false);
}

export function swordsman() { return heroRig("kitsune"); }
export function swordsmanGhost(material) { return heroGhost("kitsune", material); }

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
  if (src.sword2 && dst.sword2) {
    dst.sword2.quaternion.copy(src.sword2.quaternion);
    dst.blade2.position.copy(src.blade2.position);
    dst.blade2.quaternion.copy(src.blade2.quaternion);
    dst.blade2.scale.copy(src.blade2.scale);
  }
  if (src.wings && dst.wings) {
    for (let i = 0; i < src.wings.length; i++) dst.wings[i].quaternion.copy(src.wings[i].quaternion);
  }
  if (src.charms && dst.charms) {
    dst.charms.quaternion.copy(src.charms.quaternion);
    dst.charms.scale.copy(src.charms.scale);
  }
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
  const { heroId, root, hips, chest, head, hair, sword, blade, sword2, blade2, limbs, wings, charms } = model;
  const { sin, cos } = Math;
  const motion = b.move, t = b.elapsed, air = Math.min(1, b.y * 4);
  const tuck = air * T.MathUtils.smoothstep(b.vy, -6, 5);
  const brace = sin(Math.PI * b.brace / .14);
  const p = motion ? Math.min(1, motion.age / motion.duration) : 0;
  const offset = motion ? motion.age - motion.windup : 0;
  const strike = motion ? T.MathUtils.smoothstep(offset, -.085, .085) : 0;
  const amount = motion ? Math.min(1, motion.age * 23, (1 - p) * 3.5) : 0;
  const vfx = motion?.vfx || "";
  const side = (vfx === "slash2" || motion?.name === "l2" || motion?.name === "hl") ? -1 : 1;
  const thrust = vfx === "shot" || vfx === "beam" || vfx === "thrust" || vfx === "barrage";
  const raise = vfx === "heal" || vfx === "ult" || vfx === "ward" || vfx === "pillar";
  const overhead = vfx === "slash3" || vfx === "cleave" || vfx === "slam" || vfx === "quake";
  const spinMove = vfx === "moon" || vfx === "whirl" || vfx === "nova" || vfx === "flurry";
  const charge = motion?.cost ? Math.sin(Math.PI * Math.min(1, motion.age / motion.windup)) : 0;
  const sink = overhead ? Math.sin(Math.PI * T.MathUtils.smoothstep(offset, -.17, -.02)) : charge;
  const cut = vfx === "slash1" || vfx === "slash2" || vfx === "rise";
  const sweep = amount * (thrust ? .34 - strike * .64 : raise ? .2 + .38 * charge : side * (strike * 2 - 1) * (overhead ? .24 : 1));
  const spin = spinMove ? Math.PI * 2 * (vfx === "flurry" ? 2 : 1) * T.MathUtils.smoothstep(offset, -.215, 0) : 0;
  const hurt = b.recoil ? Math.sin(Math.PI * (b.recoil / .25) ** 2) : 0;
  const kneel = b.kneel ? hurt : 0;
  const away = (b.away ?? 0) - root.rotation.y;
  const dashWaitMax = b.hero?.dashWait ?? .78;
  const dash = Math.max(0, Math.min(1, (dashWaitMax - b.dashWait) * 28, (b.dashWait - (dashWaitMax - .28)) * 10));
  const plant = motion?.step ? T.MathUtils.smoothstep(Math.abs(offset), 0, .1) : 1;
  const running = b.running * (1 - dash) * plant * (1 - air) * (1 - .78 * brace);

  // Per-hero posture personality: Oni stands broader/lower, Tengu leans eagerly forward, Miko stays upright and poised.
  const idleLean = heroId === "tengu" ? .18 : heroId === "oni" ? .12 : heroId === "miko" ? .03 : .085;
  const hipBase = heroId === "oni" ? .83 : .85;

  root.position.set(b.x, b.y, b.z);
  const turn = b.facing - root.rotation.y;
  root.rotation.y += Math.atan2(sin(turn), cos(turn)) * (motion?.contact ? 1 : 1 - Math.exp(-dt * (motion ? 48 : 19)));
  hips.position.y = hipBase + .014 * sin(3 * t) * (1 - running) + running * (.055 * cos(b.stride) ** 2 - .068)
    - dash * .16 - amount * .055 - sink * .15 - hurt * (b.kneel ? .34 : .15) - .09 * brace;
  hips.rotation.y = -.09 * sin(b.stride) * running + spin + (cut ? .23 * side * amount : 0);
  chest.rotation.set(idleLean + running * (heroId === "tengu" ? .36 : .25) + dash * .68 + amount * (raise ? -.18 : .13),
    sweep * 1.03 + .17 * sin(b.stride) * running, -.12 * sweep - .23 * dash);
  chest.rotation.x += .33 * sink + .99 * (hurt - kneel) * cos(away) + .82 * kneel + .36 * brace + .31 * tuck - .12 * air;
  chest.rotation.z -= .99 * hurt * sin(away);
  if (cut) chest.rotation.y -= side * .48 * amount;
  head.rotation.set(-chest.rotation.x * .59, -chest.rotation.y * .55, .042 * sin(t * 1.9));
  hair.rotation.set(.13 * sin(t * 6) + .1 * running, -.16 * sin(5 * t), .12 * cos(t * 4));

  for (const { i, arm, hand, leg, shin, tails } of limbs) {
    const gait = sin(b.stride) * i * running;
    leg.rotation.x = -gait * (.52 + .18 * gait ** 4) - .18 * running - dash * i * .91 - i * .34 * amount;
    leg.rotation.x -= (tuck * .84 + i * air * .48) * (1 - dash) + brace * (.5 + .2 * i);
    leg.rotation.z = i * (.13 + .13 * amount);
    shin.rotation.x = running * (.19 + Math.max(0, cos(b.stride) * i) * 1.07) + (air * .23 + tuck * 1.06) * (1 - dash)
      + dash * (i > 0 ? .95 : .06) + amount * .17 + brace * .98;
    leg.rotation.x -= sink * .63 + .23 * hurt + kneel * (i === 1 ? 1.26 : -.43);
    shin.rotation.x += sink * 1.14 + hurt * .46 + kneel * (i === 1 ? 1.04 : 1.25);

    // Hero-specific arm stances (Oni shoulders kanabo, Tengu slashes with both hands, Miko plants shakujo).
    const dualActive = heroId === "tengu" && i > 0;
    const oniRest = heroId === "oni" && i < 0 && !motion ? -.52 : 0;
    const mikoStaffPlant = heroId === "miko" && (vfx === "ward" || vfx === "nova") && i < 0 ? amount * (strike * 1.8 - .6) : 0;
    arm.rotation.x = gait * .66 - .11 + oniRest - (i < 0 || dualActive ? (raise ? 2.32 : 1.35) : .48) * amount
      + dash * (i < 0 ? .88 : -1.45) + mikoStaffPlant;
    arm.rotation.y = i < 0 ? sweep * 1.31 : dualActive ? -sweep * 1.25 : -.26 * sweep;
    arm.rotation.z = i * (.245 + .12 * running + .06 * sin(t * 3) + .43 * air + .54 * amount);
    arm.rotation.z += i * 1.04 * (hurt - kneel);
    arm.rotation.x -= hurt * .86 - kneel * (i === 1 ? 1.4 : .3) + i * (tuck - .38 * air) + brace * .34;
    if (i < 0) arm.rotation.x += raise ? charge * .9 : overhead ? amount * (strike * 2.1 - 1.2) : cut ? .44 * side * amount : 0;
    if (dualActive && motion) arm.rotation.x += (vfx === "flurry" ? sin(motion.age * 42) * .9 : -.44 * side * amount);
    hand.rotation.x = -.12 - running * .32 - amount * .29;
    for (let k = 0; k < tails.length; k++) {
      const joint = tails[k];
      joint.rotation.x = (k === 0 ? -.58 + running * .54 + dash * .18 : .048) + .12 * sin(t * 5.2 - k * .77 + i) + (k === 0 ? amount * .49 : 0);
      joint.rotation.y = k === 0 ? -.47 * i + .33 * sweep : .084 * sin(4 * t - k * .8);
      joint.rotation.z = k === 0 ? i * 1.12 : .09 * cos(t * 4 - k * .79);
    }
  }

  // Tengu wings flap dynamically with running, jumping, dashing and attacks.
  if (wings) {
    const flap = sin(t * (air ? 18 : 6.5)) * (.22 + .35 * air + .25 * amount) + dash * .55;
    for (let idx = 0; idx < 2; idx++) {
      const i = sides[idx];
      wings[idx].rotation.set(.12 + running * .25 + dash * .4, i * (.38 + flap * .55), i * (-.12 + flap * .35));
    }
  }
  // Miko orbiting talismans float and expand when casting arts or wards.
  if (charms) {
    charms.rotation.z = t * (amount ? 5.2 : 1.5);
    const sc = 1 + amount * .45 + (b.boost ? .25 : 0);
    charms.scale.setScalar(sc);
  }

  const oniShoulder = heroId === "oni" && !motion ? -.75 : 0;
  sword.rotation.set(.68 + oniShoulder - amount * .5 + running * .92 + dash * 1.52 + (thrust ? amount * 1.55 : 0),
    -.62 + 1.76 * sweep, -.68 + amount * .8);
  blade.scale.set(1, 1, 1);
  blade.rotation.z = 0;
  blade.position.z = 0;
  if (sword2 && blade2) {
    sword2.rotation.set(.85 - amount * .55 + running * .7 + dash * 1.4, .55 - 1.55 * sweep, .62 - amount * .7);
    blade2.scale.set(1, 1, 1);
    blade2.position.z = 0;
  }

  if (motion && !raise && !thrust) {
    const weight = cut ? amount : 1 - T.MathUtils.smoothstep(Math.abs(offset), .009, overhead ? .044 : .094);
    const reach = motion.contact ?? (motion.step > 0 ? 1.72 : Math.min(3, motion.reach));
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
    blade.scale.x = blade.scale.y = 1 + (heroId === "oni" ? .28 : .45) * weight;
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
      const armX = heroId === "oni" && i < 0 ? -1.45 : heroId === "miko" && i < 0 ? -.45 : (i < 0 ? -.78 : .51);
      settle(arm, armX, 0, i * (i < 0 ? .76 : .48));
      settle(hand, i < 0 ? -.38 : -.28, 0, 0);
      tails.forEach((joint, j) => {
        const wind = finale * 5 - j * .88 + i * .58;
        settle(joint, (j ? .03 : .22) + .18 * sin(wind), j ? .11 * cos(wind) : -.96 - i * .29,
          j ? .12 * sin(wind) : i * .87);
      });
    }
    if (wings) {
      for (let idx = 0; idx < 2; idx++) {
        const i = sides[idx];
        settle(wings[idx], .15, i * .12, i * (.28 + .08 * sin(finale * 4)));
      }
    }
    const targetTip = heroId === "oni" ? [-.75, 1.55, -.25] : heroId === "miko" ? [-.82, 1.48, .55] : [-1.32, .42, .68];
    _p1.set(targetTip[0], targetTip[1], targetTip[2]);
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
  const launchArc = e.launched && e.stun ? Math.sin(Math.PI * Math.min(1, e.stun / .42)) * 1.45 : 0;
  let x = e.x, z = e.z, y = .05 + Math.abs(bounce) * .16 + e.stun + launchArc;
  let pitch = -e.stun * (e.launched ? 1.5 : .8), yaw = e.angle, roll = bounce * .09, stretch = 1;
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
