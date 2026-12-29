import * as T from "three";
import { buildGeometry } from "./models.js";

const { sin, cos, PI } = Math;
const metal = 0x2b3a3a, gold = 0xa87b35, wood = 0x4a2a1c;
const patina = new T.Color(metal).lerp(new T.Color(0x3f6258), .2);
const turn = -.29, height = 2.3, base = .22, seat = base + .335 * height;

export function templeModels() {
  const bell = buildGeometry(({ add, lathe, ell, ring, sweep }) => {
    const section = (color, points) => lathe(color, points.map(([r, y]) => [height * r, base + height * y]), 64);
    section(metal, [[.322, .025], [.335, .12], [.335, .62], [.33, .78], [.32, .854],
      [.306, .9], [.285, .93], [.253, .952], [.2, .975], [.12, .99], [.12, 1], [0, 1]]);
    section(patina, [[.311, .13], [.315, .008], [.322, 0], [.359, 0], [.365, .008],
      [.365, .037], [.361, .047], [.351, .054], [.343, .09], [.338, .15], [.335, .23]]);
    for (const [y, r] of [[.063,.352], [.14,.34], [.19,.337], [.475,.336], [.516,.336], [.835,.325], [.927,.287]]) {
      section(patina, [[r - .003, y - .008], [r + .005, y - .005], [r + .005, y + .005], [r - .003, y + .008]]);
      section(gold, [[r + .005, y - .002], [r + .006, y], [r + .005, y + .002]]);
    }
    for (let q = 0; q < 4; q++) {
      const axis = q * PI / 2 - turn;
      for (const delta of [-.042, .042]) {
        const a = axis + delta;
        sweep(patina, [[.19,.336],[.52,.336],[.62,.336],[.78,.331],[.835,.325]]
          .map(([y,r]) => [height*r*cos(a), base+height*y, height*r*sin(a), .013]), 8);
      }
      for (let j = 0; j < 3; j++) for (let i = -1; i <= 1; i++) {
        const angle = axis + PI / 4 + i * .355, y = base + (.59 + .087 * j) * height;
        const r = height * (.335 - j * .0018);
        ell(patina, cos(angle)*r, y, sin(angle)*r, .065, .065, .065, 0, 12);
        ell(metal, cos(angle)*(r+.041), y, sin(angle)*(r+.041), .043, .043, .043, 0, 10);
      }
    }
    // Lotus boss, on the same radial axis as the suspended log.
    const boss = buildGeometry(({ ell, ring, cone }) => {
      cone(patina, 0, 0, .756, .225, .232, .071, 0, 48, 1, PI/2);
      ring(gold, 0, 0, .79, .21, .009, 0, 2*PI, 0, 6, 48);
      for (let j = 0; j < 16; j++) {
        const a = j * PI / 8;
        ell(j % 2 ? gold : metal, -.134*sin(a), .134*cos(a), .797, .027, .062, .014, a);
      }
      ring(gold, 0, 0, .797, .082, .009);
      ell(gold, 0, 0, .8, .071, .071, .025);
    });
    boss.rotateY(PI/2 + turn).translate(0, seat, 0);
    // Keep the boss's individual petal colours when joining it to the shell.
    add(boss);
    const top = base + height;
    ring(metal, 0, top + .115, 0, .14, .043, 0, PI, 0, 10, 28);
    for (const side of [-1, 1]) {
      sweep(patina, [[side*.1,top+.21,0,.044],[side*.156,top+.134,0,.052],
        [side*.168,top+.065,0,.055],[side*.23,top+.045,0,.034]], 10);
      ell(metal, side*.2, top+.055, 0, .082, .055, .066);
      ell(patina, side*.245, top+.024, 0, .065, .03, .052);
    }
  });
  const beam = buildGeometry(({ box, add }) => {
    box(wood, .82, 3.21, 0, 5.8, .26, .32);
    box(wood, 1.6*cos(turn), 3.12, -1.6*sin(turn), 3.2, .21, .24, 0, turn);
    box(metal, 0, 3.21, 0, .16, .28, .34);
    for (let i = 0; i < 3; i++) {
      add(new T.TorusGeometry(.108, .024, 8, 24), metal, 0, 2.81 + i*.122, 0, 0, i % 2 ? 0 : PI/2);
    }
  });
  const log = buildGeometry(({ cone, ring }) => {
    cone(wood, .88, 0, 0, .113, .116, 1.76, PI/2, 32);
    for (const [x, c] of [[.105,gold],[.32,metal],[1.47,metal],[1.684,metal]]) {
      cone(c, x, 0, 0, .122, .122, .048, PI/2, 32);
    }
    ring(0x321c16, 0, 0, 0, .084, .004, PI/2, PI*2, PI/2);
  });
  const ropes = buildGeometry(({ cone, sweep }) => {
    for (const x of [.32, 1.47]) {
      const length = 3.2 - seat;
      cone(0x8c6b45, x, length/2, 0, .027, .032, length, 0, 12);
      sweep(0x584027, Array.from({length: 201}, (_, j) => {
        const k = j / 200, a = k * 50 * PI, r = .032 - k * .005;
        return [x + r*sin(a), k*length, r*cos(a), .0036];
      }), 5);
    }
  });
  return { bell, beam, log, ropes };
}

export function temple(scene, glow, models) {
  const shrine = new T.Group(), striker = new T.Group();
  const finish = new T.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x27251c, fog: false });
  const bronze = finish.clone();
  bronze.customProgramCacheKey = () => "bonsho";
  bronze.onBeforeCompile = shader => {
    shader.uniforms.skyTint = { value: new T.Color(0x1b2b52) };
    shader.fragmentShader = "uniform vec3 skyTint;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      float lamp=smoothstep(.02,.96,normal.x);
      outgoingLight+=vec3(1.,.72,.35)*pow(rim,5.)*1.1*lamp;
      outgoingLight=mix(outgoingLight,skyTint,.28);
      outgoingLight*=min(1.,.225/max(.001,dot(outgoingLight,vec3(.2126,.7152,.0722))));
      #include <opaque_fragment>`);
  };
  const bell = new T.Mesh(models.bell, bronze);
  shrine.add(bell, new T.Mesh(models.beam, finish), striker);
  striker.add(new T.Mesh(models.log, finish), new T.Mesh(models.ropes, finish));
  striker.rotation.y = turn;
  const shade = new T.Group();
  for (const [color, opacity, width, depth, z] of [[0x070f20,.35,8,5,0],[0x92b8ac,.12,4.3,7,1.7]]) {
    const floor = new T.Mesh(new T.PlaneGeometry(width, depth), new T.MeshBasicMaterial({
      map: glow, color, transparent: true, opacity, depthWrite: false,
    }));
    floor.rotation.x = -PI / 2;
    floor.position.set(0, .024, z);
    shade.add(floor);
  }
  scene.add(shrine, shade);
  shrine.rotation.y = 0;
  shrine.scale.setScalar(3);
  shrine.visible = shade.visible = false;
  const impact = new T.Vector3();
  function frame(title, reduced, camera) {
    shrine.visible = shade.visible = !!title && title.turn < .62;
    if (!shrine.visible) return;
    const { top, depth, ring, pull, metresPerPixel = 0 } = title;
    // On narrow or short screens keep the whole bell in frame and its foot above the paving.
    const cameraY = top * .49 + .26;
    const mobile = title.portrait || title.wide;
    const scale = title.portrait ? 2.06 : title.wide ? 1.22 : 3;
    const offset = title.portrait ? 2.43 : title.wide ? 2.8 : -1;
    const rim = title.portrait ? .15 : .012;
    const reach = mobile ? cameraY / (rim + .26 / depth + base * scale / 14.7) : 14.7;
    const ratio = reach / 14.7;
    shrine.scale.setScalar(scale * ratio);
    shrine.rotation.y = title.portrait ? -.95 : 0;
    const x = (offset - title.dx * 60 * metresPerPixel) * ratio;
    const y = (mobile ? 0 : cameraY - .63 - reach * .26 / depth) + title.dy * 120 * metresPerPixel * ratio;
    const lift = T.MathUtils.smoothstep(title.turn, .1, .62);
    shrine.position.set(x, y + lift * 11 * ratio, depth - reach);
    const sway = ring < 2.8 ? 1.2 * sin(ring * PI / .28) * Math.max(0, 1 - Math.max(0, ring - .14) / 2.66) ** 2
      : .25 * sin((title.time || 0) * PI / 3);
    bell.rotation.z = reduced ? 0 : sway * PI / 180;
    bell.position.x = sin(bell.rotation.z) * (base + height);
    const radius = .825 + .56 * (reduced ? 1 : pull);
    striker.position.set(radius*cos(turn), seat, -radius*sin(turn));
    if (camera && pull === 0) {
      shrine.localToWorld(impact.set(.825*cos(turn), seat, -.825*sin(turn))).project(camera);
      title.seatX = (1 + impact.x) * camera.view.width / 2;
      title.seatY = (1 - impact.y) * camera.view.height / 2;
    }
    shade.position.set(x, 0, depth - reach);
    shade.scale.setScalar((1 - lift) * ratio);
  }
  return { shrine, shade, bell, frame };
}
