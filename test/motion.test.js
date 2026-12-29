import { test } from "node:test";
import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { ANATOMY } from "../src/anatomy.js";
import { heroRig, prepareHero } from "../src/avatars/index.js";
import { LENGTH, pose } from "../src/motion.js";
import { PALM } from "../src/rig.js";
import { HERO_IDS, HEROES } from "../src/heroes.js";
import { Battle } from "../src/battle.js";

const swordsman = () => heroRig("kitsune"), solePoint = ({ sole }) => sole.getWorldPosition(new Vector3());

test("the lower foot stays planted as each of the 4 heroes runs", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id), rig = heroRig(id), speeds = [];
    b.facing = 0;
    b.running = 1;
    b.z = -13;
    let last;
    for (let i = 0; i < 240; i++) {
      b.update(1 / 120, { z: 1 });
      pose(rig, b, 1 / 120);
      const feet = rig.limbs.map(solePoint);
      const low = feet[0].y < feet[1].y ? 0 : 1;
      if (last) speeds.push((feet[low].z - last[low].z) * 120);
      last = feet;
    }
    const median = speeds.sort((a, c) => a - c)[speeds.length >> 1];
    assert.ok(Math.abs(median) <= 1.15, `${id} foot speed ${median} m/s`);
  }
});

test("the blade crosses the front bell during hit stop on kitsune cuts", () => {
  for (const name of ["l1", "l2", "l3", "llh"]) {
    const b = new Battle("kitsune"), rig = swordsman();
    b.enemies.length = 0;
    b.spawn(0, -3.2);
    b.enemies[0].hp = 400;
    rig.root.rotation.y = b.facing;
    b.attack(name);
    for (let i = 0; i < 60 && !b.freeze; i++) {
      b.update(1 / 120, {});
      pose(rig, b, 1 / 120);
      assert.ok(rig.blade.scale.z <= 1.5);
    }
    assert.ok(b.freeze > 0, name);
    const e = b.enemies[0];
    const tip = rig.blade.localToWorld(new Vector3(0, .033, LENGTH.kitsune[0]));
    assert.ok(Math.hypot(tip.x - e.x, tip.z - e.z) < .55 && tip.y > .35 && tip.y < 1.55,
      `${name} tip ${tip.toArray()} bell ${e.x},${e.z}`);
  }
});

test("contact speed follows real movement within 4 cm of the floor", () => {
  const b = new Battle(), rig = swordsman(), samples = [];
  b.z = 13;
  let last;
  for (let i = 0; i < 300; i++) {
    b.update(1 / 120, { z: -1 });
    pose(rig, b, 1 / 120);
    const feet = rig.limbs.map(solePoint);
    if (i > 90) feet.forEach((p, k) => samples.push({ y: p.y, v: (last[k].z - p.z) * 120 }));
    last = feet;
  }
  const floor = Math.min(...samples.map(p => p.y));
  const contact = samples.filter(p => p.y <= floor + .04).map(p => p.v).sort((a, c) => a - c);
  assert.ok(Math.abs(contact[contact.length >> 1]) <= .5, "planted foot slides");
  assert.ok(contact.length >= samples.length * .2, "both feet airborne over 60% of the run");
  for (let i = 0; i < samples.length; i += 2) assert.ok(Math.min(samples[i].y, samples[i + 1].y) < .2);
});

test("jump extends the knees on descent and braces on landing and reversal", () => {
  const b = new Battle(), rig = swordsman();
  const step = input => { b.update(1 / 120, input); pose(rig, b, 1 / 120); };
  for (let j = 0; j < 18; j++) step({ jump: true });
  const tucked = rig.limbs[1].shin.rotation.x;
  for (let j = 0; j < 52; j++) step({});
  assert.ok(b.vy < 0 && b.y > 0);
  assert.ok(rig.limbs[1].shin.rotation.x < tucked - .3);
  for (let j = 0; j < 18; j++) step({});
  assert.ok(b.brace > 0);
  for (let j = 0; j < 36; j++) step({ z: -1 });
  assert.equal(b.brace, 0);
  step({ z: 1 });
  assert.ok(b.brace > 0);
  assert.equal(b.events.filter(e => e.type === "brake").length, 2);
});

test("distinct 3D rigs have unique hero anatomy and settle cleanly into victory poses", () => {
  const tenguRig = heroRig("tengu");
  assert.ok(tenguRig.wings?.length === 2, "Tengu must have 2 articulated wings");
  assert.ok(tenguRig.sword2 && tenguRig.blade2, "Tengu must dual-wield second blade");
  const mikoRig = heroRig("miko");
  assert.ok(mikoRig.charms?.children.length === 3, "Miko must have 3 orbiting talismans");

  const rig = swordsman();
  let reference;
  for (const name of ["l1", "llh", "beam", "ult", "shot"]) {
    const b = new Battle("kitsune");
    b.energy = 100;
    b.attack(name);
    b.move.age = b.move.windup;
    b.move.contact = 3;
    pose(rig, b, 1 / 60, 1.75);
    const parts = [rig.hips, rig.chest, rig.head, rig.hair, rig.sword, rig.blade,
      ...rig.limbs.flatMap(l => [l.leg, l.shin, l.arm, l.hand, ...l.tails])];
    const rotations = parts.flatMap(p => p.quaternion.toArray());
    reference ??= rotations;
    assert.ok(rotations.every((value, i) => value === reference[i]), name);
    for (const limb of rig.limbs) assert.ok(Math.abs(solePoint(limb).y) < .01);
    const ribbon = rig.limbs[0].tails[3].rotation.x;
    pose(rig, b, 1 / 60, 2.15);
    assert.notEqual(rig.limbs[0].tails[3].rotation.x, ribbon);
  }
});

test("the four skeletons differ in proportion, not just in scale", () => {
  const ratios = HERO_IDS.map(id => {
    const a = ANATOMY[id];
    return [a.thigh + a.shin, a.upper + a.fore, a.shoulder[0], a.hipW, a.head].map(v => v / a.stature);
  });
  for (let i = 0; i < ratios.length; i++) for (let j = 0; j < i; j++) {
    const widest = Math.max(...ratios[i].map((v, n) => Math.abs(v / ratios[j][n] - 1)));
    assert.ok(widest > .06, `${HERO_IDS[i]} and ${HERO_IDS[j]} share proportions (${widest})`);
  }
});

// How far a point sits from the spine, where 1 is the skin of the trunk at that height.
function trunkDepth(rig, world) {
  const { trunk, chest } = rig.anatomy, p = rig.chest.worldToLocal(world.clone()), y = p.y + chest;
  const n = trunk.findIndex(row => row[0] > y);
  if (n < 1) return Infinity;
  const k = (y - trunk[n - 1][0]) / (trunk[n][0] - trunk[n - 1][0]);
  const [, half, front, back] = trunk[n].map((v, i) => trunk[n - 1][i] + (v - trunk[n - 1][i]) * k);
  return Math.hypot(p.x / half, p.z / (p.z > 0 ? front : back));
}

test("knees, elbows, forearms, soles and weapons stay plausible through every technique", () => {
  const point = new Vector3(), elbow = new Vector3(), wrist = new Vector3();
  for (const id of HERO_IDS) {
    const rig = heroRig(id), names = [...Object.keys(HEROES[id].moves), ...Object.keys(HEROES[id].arts)];
    for (const name of [...names, "dash", "jump", "hurt"]) {
      const b = new Battle(id);
      b.enemies.length = 0;
      b.energy = 100;
      if (names.includes(name)) b.attack(name);
      if (name === "hurt") Object.assign(b, { recoil: .25, away: 1 });
      let loose = 0;
      for (let i = 0; i < 150; i++) {
        b.update(1 / 120, { dash: name === "dash" && !i, jump: name === "jump" && !i, z: name === "dash" ? 1 : 0 });
        b.next = Infinity;
        pose(rig, b, 1 / 120);
        rig.root.updateMatrixWorld(true);
        for (const bone of rig.bones) assert.ok(Number.isFinite(bone.matrixWorld.elements.reduce((a, c) => a + c)), `${id} ${name} ${bone.name}`);
        for (const limb of rig.limbs) {
          assert.ok(limb.shin.rotation.x >= 0 && limb.shin.rotation.x < 2.56, `${id} ${name} knee ${limb.shin.rotation.x}`);
          assert.ok(limb.hand.rotation.x <= 0 && limb.hand.rotation.x > -2.56, `${id} ${name} elbow ${limb.hand.rotation.x}`);
          assert.ok(solePoint(limb).y > -.005, `${id} ${name} sole ${solePoint(limb).y}`);
          limb.hand.getWorldPosition(elbow);
          limb.wrist.getWorldPosition(wrist);
          for (const k of [.3, .6, 1]) {
            const depth = trunkDepth(rig, point.lerpVectors(elbow, wrist, k));
            assert.ok(depth > 1, `${id} ${name} forearm inside the trunk (${depth.toFixed(2)}) at frame ${i}`);
          }
        }
        if (rig.hold > .97 && !rig.sword2) {
          // The palm of the second hand rides on the shaft; one 120 Hz frame may slip while the elbow folds past its limit.
          const size = rig.anatomy.hand / .178;
          rig.blade.worldToLocal(rig.limbs[1].wrist.localToWorld(point.set(-PALM[0] * size, -PALM[1] * size, .004)));
          loose = Math.hypot(point.x, point.y) > .05 ? loose + 1 : 0;
          assert.ok(loose < 3, `${id} ${name} second hand off the shaft (${Math.hypot(point.x, point.y).toFixed(2)}) at frame ${i}`);
        }
        const [front, rear] = LENGTH[id];
        for (const blade of [rig.blade, rig.blade2]) if (blade) for (const z of [front, -rear]) {
          blade.localToWorld(point.set(0, 0, z));
          assert.ok(point.y > -.12, `${id} ${name} weapon end ${point.y} at frame ${i}`);
        }
      }
    }
  }
});

test("a dodge out of a spin and the victory pose both continue from the last frame", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id), rig = heroRig(id), now = new Quaternion(), last = new Quaternion();
    b.enemies.length = 0;
    b.next = Infinity;
    rig.root.rotation.y = b.facing;
    b.attack("llh");
    const step = (input, finale) => {
      if (!finale) b.update(1 / 120, input);
      pose(rig, b, 1 / 120, finale);
      last.copy(now);
      return rig.chest.getWorldQuaternion(now).angleTo(last);
    };
    while (b.move.age < b.move.windup * .55) step({});
    for (let i = 0; i < 12; i++) assert.ok(step({ dash: !i }) < 1.1, `${id} snaps at frame ${i} of the dodge`);
    b.elapsed = 30;
    step({});
    const ring = rig.charms?.rotation.z;
    assert.ok(step({}, .01) < .2, `${id} victory`);
    if (ring !== undefined) assert.ok(Math.abs(rig.charms.rotation.z - ring) < .1, "the slips keep circling");
  }
});

test("oni carries the club within five degrees of his palm", () => {
  const rig = heroRig("oni"), b = new Battle("oni"), axis = new Vector3(0, 0, 1);
  const check = (name, state) => {
    Object.assign(b, state);
    pose(rig, b, 1 / 60);
    const tilt = axis.angleTo(axis.clone().applyQuaternion(rig.sword.quaternion)) * 180 / Math.PI;
    assert.ok(tilt <= 5, `${name}: ${tilt}°`);
  };
  check("idle", {});
  for (let i = 0; i < 24; i++) check("run", { running: 1, stride: i * Math.PI / 12 * 2.6 / 2.732 });
  for (const vy of [8, 0, -8]) check("jump", { running: 0, y: 1, vy });
  check("dodge", { y: 0, vy: 0, dashWait: b.hero.dashWait - .1 });
  check("kneel", { dashWait: 0, kneel: true, recoil: .25 * Math.cbrt(.5) });
});

test("oni plants the crown of the club on the floor in victory", () => {
  const rig = heroRig("oni"), b = new Battle("oni");
  for (const t of [.4, .6, .82, 1.1, 1.4, 1.75, 2.15, 3]) {
    pose(rig, b, 1 / 60, t);
    const tip = rig.blade.localToWorld(new Vector3(0, 0, LENGTH.oni[0]));
    assert.ok(Math.abs(tip.y) <= .015, `victory at ${t}s: ${tip.y} m`);
    const axis = rig.blade.getWorldDirection(new Vector3());
    for (const [i, limit] of [10, 20].entries()) {
      const angle = rig.limbs[i].wrist.getWorldDirection(new Vector3()).angleTo(axis) * 180 / Math.PI;
      assert.ok(angle <= limit, `victory at ${t}s, hand ${i}: ${angle}°`);
    }
  }
});

test("oni swings clear of his head through every attack", () => {
  const rig = heroRig("oni"), body = rig.root.children.find(o => o.isSkinnedMesh);
  const { skinIndex } = body.geometry.attributes, head = [], point = new Vector3();
  for (let i = 0; i < skinIndex.count; i++) {
    if (/^(head|hair)/.test(rig.bones[skinIndex.getX(i)].name)) head.push(i);
  }
  assert.ok(head.length);
  for (const name of Object.keys({ ...HEROES.oni.moves, ...HEROES.oni.arts })) {
    const b = new Battle("oni");
    b.enemies.length = 0;
    b.next = Infinity;
    b.energy = 100;
    pose(rig, b, 1 / 60);
    b.attack(name);
    assert.equal(b.move.name, name);
    for (let frame = 1; b.move; frame++) {
      b.update(1 / 60, {});
      pose(rig, b, 1 / 60);
      rig.root.updateMatrixWorld(true);
      const toClub = rig.blade.matrixWorld.clone().invert().multiply(body.matrixWorld);
      for (const i of head) {
        const { x, y, z } = body.getVertexPosition(i, point).applyMatrix4(toClub);
        if (z < -.206 || z > LENGTH.oni[0]) continue;
        // Grip, rope and flared iron, in the unstretched club's local frame.
        const radius = z < .14 ? .036 : z < .23 ? .086 : Math.min(.11, .05 + .065 * z);
        if (!(x * x + y * y >= radius * radius)) assert.fail(`${name} frame ${frame} vertex ${i}`);
      }
    }
  }
});

test("after the worker fails, waiting and later figures are released and built in place", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let worker;
  globalThis.Worker = class { constructor() { worker = this; } postMessage() {} terminate() { this.stopped = true; } };
  try {
    const first = prepareHero("kitsune");
    worker.onerror();
    await first;
    assert.ok(worker.stopped);
    await prepareHero("oni");
    assert.ok(heroRig("oni").bones.length > 40);
  } finally { delete globalThis.Worker; }
});

test("weapons and slips are a mesh of their own that follows only their own bones", () => {
  for (const id of HERO_IDS) {
    const rig = heroRig(id), [body, gear, ...rest] = rig.root.children.filter(o => o.isSkinnedMesh);
    assert.ok(body && gear && !rest.length, id);
    assert.notEqual(body.material, gear.material);
    const own = /^(blade|charm\d|hips$)/, { skinIndex, skinWeight } = gear.geometry.attributes, used = new Set();
    for (let i = 0; i < skinIndex.array.length; i++) if (skinWeight.array[i]) used.add(rig.bones[skinIndex.array[i]].name);
    assert.ok([...used].every(name => own.test(name)), `${id} ${[...used]}`);
  }
});
