import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { heroRig, swordsman, pose } from "../src/models.js";
import { HERO_IDS } from "../src/heroes.js";
import { Battle } from "../src/battle.js";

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
      rig.root.updateWorldMatrix(true, true);
      const feet = rig.limbs.map(l => new Vector3(0, -.446, .04).applyMatrix4(l.shin.matrixWorld));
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
    const tip = rig.blade.localToWorld(new Vector3(0, .064, .9));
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
    const feet = rig.limbs.map(l => l.shin.localToWorld(new Vector3(0, -.446, .04)));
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
    for (const { shin } of rig.limbs) assert.ok(Math.abs(shin.localToWorld(new Vector3(0, -.446, .04)).y) < .01);
    const ribbon = rig.limbs[0].tails[3].rotation.x;
    pose(rig, b, 1 / 60, 2.15);
    assert.notEqual(rig.limbs[0].tails[3].rotation.x, ribbon);
  }
});
