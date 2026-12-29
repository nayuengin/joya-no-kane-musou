import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { HERO_IDS } from "../src/heroes.js";
import { Battle } from "../src/battle.js";
import { heroRig } from "../src/avatars/index.js";
import { model } from "../src/avatars/forge.js";
import { pose } from "../src/motion.js";

const DT = 1 / 60, RAD = 180 / Math.PI, Z = new T.Vector3(0, 0, 1);
const FOOT_PARTS = {
  kitsune: [["sole0", "shoe0"], ["sole1", "shoe1"]],
  oni: [["sandal0", "foot0"], ["sandal1", "foot1"]],
  tengu: [["tooth00", "tooth10", "board0"], ["tooth01", "tooth11", "board1"]],
  miko: [["zori0", "zorimat0", "tabi0"], ["zori1", "zorimat1", "tabi1"]],
};

function partIndices(id, names) {
  const parts = model(id).parts, out = [];
  for (const name of names) {
    const i = parts.findIndex(p => p.name === name);
    assert.notEqual(i, -1, `${id}: missing part ${name}`);
    const end = i + 1 < parts.length ? parts[i + 1].from : model(id).geometry().attributes.position.count;
    for (let v = parts[i].from; v < end; v++) out.push(v);
  }
  assert.ok(out.length > 0, `${id}: empty part indices for ${names.join(",")}`);
  return out;
}

function assertFiniteVec(v, label) {
  assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `non-finite vertex in ${label}`);
}

function minSoleMeshY(rig, body, footIdx, label) {
  const p = new T.Vector3();
  let minY = Infinity, count = 0;
  for (const side of [0, 1]) {
    assert.ok(footIdx[side].length > 0, `${label} side ${side} has no foot vertices`);
    for (const i of footIdx[side]) {
      body.getVertexPosition(i, p).applyMatrix4(body.matrixWorld);
      assertFiniteVec(p, `${label} sole[${side}]:${i}`);
      if (p.y < minY) minY = p.y;
      count++;
    }
  }
  assert.ok(count > 0, `${label} measured 0 sole vertices`);
  return minY;
}

function minWeaponMeshY(rig, gear, label) {
  const p = new T.Vector3(), { skinIndex } = gear.geometry.attributes;
  let minY = Infinity, count = 0;
  for (let i = 0; i < skinIndex.count; i++) {
    if (!/^blade[01]$/.test(rig.bones[skinIndex.getX(i)].name)) continue;
    gear.getVertexPosition(i, p).applyMatrix4(gear.matrixWorld);
    assertFiniteVec(p, `${label} weapon:${i}`);
    if (p.y < minY) minY = p.y;
    count++;
  }
  assert.ok(count > 0, `${label} measured 0 weapon vertices`);
  return minY;
}

test("real foot meshes never sink more than 3 mm below floor across dash, kneel, jump and attacks", () => {
  for (const id of HERO_IDS) {
    const rig = heroRig(id), [body] = rig.root.children.filter(o => o.isSkinnedMesh);
    const footIdx = FOOT_PARTS[id].map(n => partIndices(id, n));
    for (const mode of ["dash", "kneel", "down", "defeat", "jump", "h1", "hh", "llh", "lhh"]) {
      const b = Object.assign(new Battle(id), { enemies: [], next: Infinity, facing: 0, away: Math.PI, energy: 100 });
      rig.root.rotation.y = 0; rig.lastMove = rig.from = rig.shown = null;
      if (mode === "kneel") Object.assign(b, { kneel: true, recoil: .25 });
      else if (mode === "down") Object.assign(b, { kneel: true, down: 1.12, downDur: 1.12, recoil: .38, recoilDur: .38, knockDist: 3.6, vy: 4.4 });
      else if (mode === "defeat") Object.assign(b, { hp: 0, kneel: true, down: 1.2, downDur: 1.2, recoil: .42, recoilDur: .42, knockDist: 3.2, vy: 3.4 });
      else if (mode !== "dash" && mode !== "jump") b.attack(mode);
      pose(rig, b, DT);
      let worst = Infinity;
      const steps = mode === "down" ? 75 : mode === "jump" || mode === "defeat" ? 65 : 45;
      for (let f = 1; f <= steps; f++) {
        if (mode === "defeat") {
          // Mirror production main.js defeat slow-mo collapse progression including b.down decrement (Codex MEDIUM-06)
          const slowDt = DT * (f * DT < .72 ? .30 : .65);
          b.elapsed += slowDt;
          if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - slowDt);
          b.vy -= 24 * slowDt;
          b.y = Math.max(0, b.y + b.vy * slowDt);
          if (!b.y) b.vy = 0;
          b.down = Math.max(.001, b.down - slowDt);
        } else {
          b.update(DT, {
            dash: mode === "dash" && f === 1,
            jump: mode === "jump" && f === 1,
            z: mode === "dash" ? 1 : 0,
          });
        }
        pose(rig, b, DT);
        rig.root.updateMatrixWorld(true);
        worst = Math.min(worst, minSoleMeshY(rig, body, footIdx, `${id} ${mode} f${f}`));
      }
      if (mode === "defeat") {
        assert.ok(b.downDur - b.down > .25, `${id} defeat test must reach full collapsed pose (downElapsed=${(b.downDur - b.down).toFixed(3)})`);
      }
      assert.ok(worst >= -.003, `${id} ${mode} sole mesh sank to ${(worst * 1000).toFixed(1)} mm`);
    }
  }
});

test("weapon meshes clear the floor and oni llh strikes the earth on impact", () => {
  for (const [id, mv, minCm, maxHitCm] of [
    ["miko", "llh", 0, null],
    ["miko", "hh", -.5, null],
    ["oni", "h1", -.5, null],
    ["oni", "hh", -.5, null],
    ["oni", "llh", -1.0, .5],
  ]) {
    const rig = heroRig(id), [, gear] = rig.root.children.filter(o => o.isSkinnedMesh);
    const b = Object.assign(new Battle(id), { enemies: [], next: Infinity, facing: 0, energy: 100 });
    rig.root.rotation.y = 0; rig.lastMove = rig.from = rig.shown = null;
    pose(rig, b, DT);
    b.attack(mv);
    let worst = Infinity, hitY = Infinity;
    for (let f = 1; f <= 50; f++) {
      b.events.length = 0;
      b.update(DT, {});
      const isHit = b.events.some(e => e.type === "slash");
      pose(rig, b, DT);
      rig.root.updateMatrixWorld(true);
      const yCm = minWeaponMeshY(rig, gear, `${id} ${mv} f${f}`) * 100;
      worst = Math.min(worst, yCm);
      if (isHit) hitY = Math.min(hitY, yCm);
    }
    assert.ok(worst >= minCm, `${id} ${mv} weapon mesh ${worst.toFixed(2)} cm < ${minCm} cm`);
    if (maxHitCm != null) assert.ok(hitY <= maxHitCm && hitY >= minCm, `${id} ${mv} impact weapon ${hitY.toFixed(2)} cm`);
  }
});

test("idle, portrait and victory grips stay clean from transition through settle for all 4 heroes", () => {
  for (const id of HERO_IDS) {
    const rig = heroRig(id), b = Object.assign(new Battle(id), { enemies: [], next: Infinity, facing: 0 });
    const check = (label, finale, title, limitDeg) => {
      pose(rig, b, DT, finale, title);
      for (const w of [rig.sword, rig.sword2]) if (w) {
        const tilt = Z.angleTo(Z.clone().applyQuaternion(w.quaternion)) * RAD;
        assert.ok(tilt <= limitDeg, `${id} ${label} palm tilt ${tilt.toFixed(1)}° > ${limitDeg}°`);
      }
    };
    rig.root.rotation.y = 0; rig.lastMove = rig.from = rig.shown = null;
    check("idle", 0, null, 10);
    rig.root.rotation.y = 0; rig.lastMove = rig.from = rig.shown = null;
    check("portrait", 0, { portrait: true, turn: 0 }, 10);
    // Continuous victory sweep from start through settled salute
    rig.root.rotation.y = 0; rig.lastMove = rig.from = rig.shown = null;
    pose(rig, b, DT, 0, null);
    for (let f = 1; f <= 96; f++) {
      b.elapsed += DT;
      const fin = f * DT;
      check(`victory@${fin.toFixed(2)}s`, fin, null, fin >= 0.4 ? 10 : 35);
    }
  }
});

test("running gait maintains smooth knees >= 10 deg and pelvis shifts toward supporting foot", () => {
  for (const id of HERO_IDS) {
    const rig = heroRig(id), b = Object.assign(new Battle(id), { enemies: [], next: Infinity, facing: 0, z: -12, running: 1 });
    rig.root.rotation.y = 0;
    for (let i = 0; i < 60; i++) { b.update(DT, { z: 1 }); pose(rig, b, DT); if (b.z > 8) b.z = -12; }
    let minKnee = Infinity, maxKneeStep = 0, prevK0 = null, prevK1 = null, midStanceHipX = null, bestZ = Infinity;
    for (let i = 0; i < 60; i++) {
      b.update(DT, { z: 1 });
      pose(rig, b, DT);
      rig.root.updateMatrixWorld(true);
      const k0 = rig.limbs[0].shin.rotation.x * RAD, k1 = rig.limbs[1].shin.rotation.x * RAD;
      minKnee = Math.min(minKnee, k0, k1);
      if (prevK0 !== null) maxKneeStep = Math.max(maxKneeStep, Math.abs(k0 - prevK0), Math.abs(k1 - prevK1));
      prevK0 = k0; prevK1 = k1;
      const sole0 = rig.limbs[0].sole.getWorldPosition(new T.Vector3());
      if (sole0.y < .015 && Math.abs(sole0.z - rig.root.position.z) < bestZ) {
        bestZ = Math.abs(sole0.z - rig.root.position.z);
        midStanceHipX = rig.hips.position.x;
      }
    }
    assert.ok(minKnee >= 10, `${id} run min knee ${minKnee.toFixed(1)}° < 10°`);
    assert.ok(maxKneeStep <= 28, `${id} run knee jump ${maxKneeStep.toFixed(1)}°/f > 28°/f`);
    assert.ok(midStanceHipX !== null && midStanceHipX < 0, `${id} pelvis did not shift over right stance foot (hipX=${midStanceHipX})`);
  }
});

test("dropped frames skipping straight to impact still show impact pose rather than idle", () => {
  const rig = heroRig("oni"), [, gear] = rig.root.children.filter(o => o.isSkinnedMesh);
  const b = Object.assign(new Battle("oni"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
  b.spawn(0, -2.5);
  b.enemies[0].hp = 400;
  rig.root.rotation.y = b.facing;
  pose(rig, b, DT);
  b.attack("llh");
  // Advance simulation without calling pose() until impact occurs (simulating severe frame drop).
  for (let i = 0; i < 60; i++) {
    b.events.length = 0;
    b.update(DT, {});
    if (b.events.some(e => e.type === "slash")) break;
  }
  assert.ok(b.move && b.move.age >= b.move.windup, "expected oni llh to reach impact");
  pose(rig, b, DT);
  rig.root.updateMatrixWorld(true);
  const yCm = minWeaponMeshY(rig, gear, "oni dropped-frame llh") * 100;
  assert.ok(yCm <= 1.0 && yCm >= -1.0, `dropped-frame oni llh weapon should strike floor, got ${yCm.toFixed(2)} cm`);
});

test("same-timestamp re-evaluation is deterministic and rig time-rewind resets stale state", () => {
  const rig = heroRig("kitsune"), fresh = heroRig("kitsune");
  const b = Object.assign(new Battle("kitsune"), { enemies: [], next: Infinity, facing: 0 });
  rig.root.rotation.y = 0;
  pose(rig, b, DT);
  // Start a jump and evaluate twice at the exact same battle timestamp with positive dt.
  b.update(DT, { jump: true });
  pose(rig, b, DT);
  const snap1 = rig.bones.map(bn => bn.quaternion.toArray());
  const air1 = rig.air;
  pose(rig, b, DT);
  const snap2 = rig.bones.map(bn => bn.quaternion.toArray());
  assert.equal(rig.air, air1, "rig.air must not drift when re-evaluated at the exact same timestamp");
  for (let i = 0; i < snap1.length; i++) {
    for (let c = 0; c < 4; c++) {
      assert.equal(snap1[i][c], snap2[i][c], `bone ${i} drifted on same-timestamp re-eval`);
    }
  }
  // Mid-turn root rotation & miko free-hand follow must also be bit-identical on same-timestamp re-eval.
  const mRig = heroRig("miko"), mb = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0 });
  mRig.root.rotation.y = 0;
  pose(mRig, mb, DT);
  mb.attack("l1");
  for (let f = 0; f < 6; f++) { mb.update(DT, {}); pose(mRig, mb, DT); }
  mb.move = null; mb.facing = 1.2; mb.update(DT, {});
  pose(mRig, mb, DT);
  const mYaw1 = mRig.root.rotation.y, mHand1 = mRig.limbs[1].wrist.quaternion.toArray();
  pose(mRig, mb, DT);
  assert.equal(mRig.root.rotation.y, mYaw1, "root.rotation.y must not drift on same-timestamp re-eval");
  assert.deepEqual(mRig.limbs[1].wrist.quaternion.toArray(), mHand1, "miko free hand must not drift on same-timestamp re-eval");

  // Now reuse the same rig on a brand-new battle (elapsed rewinds back to 0) and compare against a fresh rig.
  const bNew = Object.assign(new Battle("kitsune"), { enemies: [], next: Infinity, facing: 0 });
  bNew.update(DT, {});
  fresh.root.rotation.y = 0;
  pose(rig, bNew, DT);
  pose(fresh, bNew, DT);
  for (let i = 0; i < rig.bones.length; i++) {
    const qa = rig.bones[i].quaternion.toArray(), qb = fresh.bones[i].quaternion.toArray();
    for (let c = 0; c < 4; c++) {
      assert.ok(Math.abs(qa[c] - qb[c]) < 1e-12, `reused rig bone ${i} diverged from fresh rig after battle swap`);
    }
  }
  // Also test same-Battle time rewind (elapsed decreases).
  bNew.elapsed = 0;
  pose(rig, bNew, DT);
  const fresh0 = heroRig("kitsune");
  fresh0.root.rotation.y = 0;
  pose(fresh0, bNew, DT);
  for (let i = 0; i < rig.bones.length; i++) {
    const qa = rig.bones[i].quaternion.toArray(), qb = fresh0.bones[i].quaternion.toArray();
    for (let c = 0; c < 4; c++) {
      assert.ok(Math.abs(qa[c] - qb[c]) < 1e-12, `bone ${i} diverged after same-battle time rewind`);
    }
  }
});

test("miko staff rests within 0..1 cm of floor on idle, portrait, victory and l3 hit without breaking llh", () => {
  const rig = heroRig("miko"), [, gear] = rig.root.children.filter(o => o.isSkinnedMesh);
  for (const [label, finale, title] of [["idle", 0, null], ["portrait", 0, { portrait: true, turn: 0 }], ["victory", 1.5, null]]) {
    const b = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0 });
    rig.root.rotation.y = 0; rig.shown = null;
    pose(rig, b, DT, finale, title);
    rig.root.updateMatrixWorld(true);
    const yCm = minWeaponMeshY(rig, gear, `miko ${label}`) * 100;
    assert.ok(yCm >= 0 && yCm <= 1.0, `miko ${label} staff height ${yCm.toFixed(2)} cm not in 0..1 cm`);
  }
  const b = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
  rig.root.rotation.y = 0; rig.shown = null; pose(rig, b, DT); b.attack("l3");
  let l3HitY = Infinity;
  for (let f = 1; f <= 45; f++) {
    b.events.length = 0; b.update(DT, {});
    const isHit = b.events.some(e => e.type === "slash");
    pose(rig, b, DT); rig.root.updateMatrixWorld(true);
    if (isHit) l3HitY = Math.min(l3HitY, minWeaponMeshY(rig, gear, `miko l3 f${f}`) * 100);
  }
  assert.ok(l3HitY >= 0 && l3HitY <= 1.0, `miko l3 hit staff height ${l3HitY.toFixed(2)} cm not in 0..1 cm`);
});

test("spin and flurry finishers face the target within 30 deg on every hit frame", () => {
  const fwd = new T.Vector3(), qW = new T.Quaternion(), invR = new T.Quaternion();
  for (const id of HERO_IDS) {
    const rig = heroRig(id);
    for (const mv of ["llh", "lllh"]) {
      const b = Object.assign(new Battle(id), { enemies: [], next: Infinity, facing: 0, energy: 100 });
      rig.root.rotation.y = 0; rig.shown = null; pose(rig, b, DT); b.attack(mv);
      let hitsSeen = 0;
      for (let f = 1; f <= 55; f++) {
        b.events.length = 0; b.update(DT, {});
        const isHit = b.events.some(e => e.type === "slash");
        pose(rig, b, DT); rig.root.updateMatrixWorld(true);
        if (isHit) {
          hitsSeen++;
          invR.copy(rig.root.quaternion).invert();
          fwd.set(0, 0, 1).applyQuaternion(rig.hips.getWorldQuaternion(qW)).applyQuaternion(invR);
          const yawDeg = Math.abs(Math.atan2(fwd.x, fwd.z) * RAD);
          assert.ok(yawDeg <= 30, `${id} ${mv} hit #${hitsSeen} (f${f}) pelvis faces ${yawDeg.toFixed(1)}° away from target (> 30°)`);
        }
      }
      assert.ok(hitsSeen > 0, `${id} ${mv} recorded no hit frames`);
    }
  }
});
