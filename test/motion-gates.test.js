import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { HERO_IDS } from "../src/heroes.js";
import { Battle } from "../src/battle.js";
import { heroRig } from "../src/avatars/index.js";
import { model } from "../src/avatars/forge.js";
import { pose } from "../src/motion.js";
import { PALM } from "../src/rig.js";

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

test("kitsune maintains two-handed kenjutsu grip across idle and core slashes", () => {
  const rig = heroRig("kitsune"), sz = rig.anatomy.hand / .178;
  const checkTwoHanded = (label) => {
    rig.root.updateMatrixWorld(true);
    assert.ok(rig.hold > .95, `kitsune ${label}: expected two-handed hold > 0.95, got ${rig.hold.toFixed(2)}`);
    const palm = rig.limbs[1].wrist.localToWorld(new T.Vector3(-PALM[0] * sz, -PALM[1] * sz, .004));
    const local = rig.blade.worldToLocal(palm);
    const radial = Math.hypot(local.x, local.y);
    assert.ok(radial <= .05, `kitsune ${label}: left palm ${(radial * 100).toFixed(1)} cm off tsuka axis (> 5 cm)`);
    assert.ok(local.z >= -.15 && local.z <= .07, `kitsune ${label}: left palm z=${(local.z * 100).toFixed(1)} cm outside tsuka bounds`);
  };
  const b0 = Object.assign(new Battle("kitsune"), { enemies: [], next: Infinity, facing: 0 });
  rig.root.rotation.y = 0; rig.shown = null;
  pose(rig, b0, DT);
  checkTwoHanded("idle");
  for (const mv of ["l1", "l2", "l3", "hh", "llh", "ult"]) {
    const b = Object.assign(new Battle("kitsune"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
    rig.root.rotation.y = 0; rig.shown = null;
    pose(rig, b, DT);
    b.attack(mv);
    let hitChecked = false;
    for (let f = 1; f <= 65; f++) {
      b.events.length = 0; b.update(DT, {});
      const isHit = b.events.some(e => e.type === "slash") || (mv === "ult" && b.move && b.move.age >= b.move.windup);
      pose(rig, b, DT);
      if (isHit) { checkTwoHanded(`${mv} f${f}`); hitChecked = true; break; }
    }
    assert.ok(hitChecked, `kitsune ${mv}: no hit frame observed`);
  }
});

test("tengu wields right kodachi forward-grip and left kodachi reverse-grip cleanly", () => {
  const rig = heroRig("tengu"), Y = new T.Vector3(0, 1, 0);
  const b = Object.assign(new Battle("tengu"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
  const verifyDualGrip = (label) => {
    rig.root.updateMatrixWorld(true);
    assert.ok(Math.abs(rig.blade.rotation.y) < 1e-6, `tengu ${label}: right blade should stay forward-grip`);
    assert.ok(Math.abs(rig.blade2.rotation.y - Math.PI) < 1e-6, `tengu ${label}: left blade should stay reverse-grip (PI)`);
    const qBlade0 = rig.blade.getWorldQuaternion(new T.Quaternion());
    const qSword0 = rig.sword.getWorldQuaternion(new T.Quaternion());
    const qBlade1 = rig.blade2.getWorldQuaternion(new T.Quaternion());
    const qSword1 = rig.sword2.getWorldQuaternion(new T.Quaternion());
    const zR = Z.clone().applyQuaternion(qBlade0), zS0 = Z.clone().applyQuaternion(qSword0);
    const zL = Z.clone().applyQuaternion(qBlade1), zS1 = Z.clone().applyQuaternion(qSword1);
    const yL = Y.clone().applyQuaternion(qBlade1), yS1 = Y.clone().applyQuaternion(qSword1);
    assert.ok(zR.dot(zS0) > .99, `tengu ${label}: right blade misaligned with forward wrist`);
    assert.ok(zL.dot(zS1) < -.99, `tengu ${label}: left blade must oppose wrist +Z for reverse grip`);
    assert.ok(yL.dot(yS1) > .99, `tengu ${label}: left blade spine (+Y) must align with wrist back (+Y) in reverse grip`);
  };
  rig.root.rotation.y = 0; rig.shown = null;
  pose(rig, b, DT);
  verifyDualGrip("idle");
  pose(rig, b, DT, 1.92, null);
  verifyDualGrip("victory");
  rig.shown = null; pose(rig, b, DT); b.attack("l2");
  for (let f = 1; f <= 20; f++) { b.update(DT, {}); pose(rig, b, DT); }
  verifyDualGrip("l2");
});

test("miko keeps idle hands separated without wrist clipping and grips near white wrap on swings", () => {
  const rig = heroRig("miko"), sz = rig.anatomy.hand / .178;
  for (const [label, finale] of [["idle", 0], ["victory", 1.92]]) {
    const b = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0 });
    rig.root.rotation.y = 0; rig.shown = null;
    pose(rig, b, DT, finale);
    rig.root.updateMatrixWorld(true);
    const w0 = rig.limbs[0].wrist.getWorldPosition(new T.Vector3());
    const w1 = rig.limbs[1].wrist.getWorldPosition(new T.Vector3());
    const sep = w0.distanceTo(w1);
    assert.ok(sep >= .12, `miko ${label}: wrists too close (${(sep * 100).toFixed(1)} cm < 12 cm)`);
  }
  for (const mv of ["l1", "l2"]) {
    const b = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
    rig.root.rotation.y = 0; rig.shown = null; pose(rig, b, DT); b.attack(mv);
    let hitChecked = false;
    for (let f = 1; f <= 30; f++) {
      b.events.length = 0; b.update(DT, {});
      const isHit = b.events.some(e => e.type === "slash");
      pose(rig, b, DT);
      if (isHit) {
        rig.root.updateMatrixWorld(true);
        const palm = rig.limbs[0].wrist.localToWorld(new T.Vector3(PALM[0] * sz, -PALM[1] * sz, .004));
        const local = rig.blade.worldToLocal(palm);
        assert.ok(local.z >= -.34 && local.z <= .24, `miko ${mv} hit: right palm z=${(local.z * 100).toFixed(1)} cm outside white-wrap range`);
        hitChecked = true;
        break;
      }
    }
    assert.ok(hitChecked, `miko ${mv}: no hit frame observed`);
  }
});

test("oni commits two hands on heavy strikes and drives hh slam low toward floor", () => {
  const rig = heroRig("oni"), [, gear] = rig.root.children.filter(o => o.isSkinnedMesh);
  for (const mv of ["l1", "l2", "hh", "llh", "ult"]) {
    const b = Object.assign(new Battle("oni"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
    rig.root.rotation.y = 0; rig.shown = null; pose(rig, b, DT); b.attack(mv);
    let hitHold = null, hitYCm = null, minYCm = Infinity;
    for (let f = 1; f <= 65; f++) {
      b.events.length = 0; b.update(DT, {});
      const isHit = b.events.some(e => e.type === "slash") || (mv === "ult" && b.move && b.move.age >= b.move.windup);
      pose(rig, b, DT); rig.root.updateMatrixWorld(true);
      if (mv === "hh") {
        const yCm = minWeaponMeshY(rig, gear, `oni hh f${f}`) * 100;
        minYCm = Math.min(minYCm, yCm);
        if (isHit) hitYCm = yCm;
      }
      if (isHit) { hitHold = rig.hold; if (mv !== "hh") break; }
    }
    assert.ok(hitHold !== null && hitHold >= .85, `oni ${mv} impact: expected two-handed hold >= 0.85, got ${hitHold}`);
    if (mv === "hh") {
      assert.ok(hitYCm !== null && hitYCm >= -.5 && hitYCm <= 25, `oni hh impact height ${hitYCm?.toFixed(1)} cm not in -0.5..25 cm`);
      assert.ok(minYCm >= -.5 && minYCm <= 22, `oni hh min height ${minYCm.toFixed(1)} cm not in -0.5..22 cm`);
    }
  }
});

test("run-transition steadyRun threshold uses elapsed seconds rather than frame count across 30/60/120 fps", () => {
  const sampleAt = (fps) => {
    const step = 1 / fps;
    const rig = heroRig("kitsune"), b = Object.assign(new Battle("kitsune"), { enemies: [], next: Infinity, facing: 0, z: -12, running: 0 });
    rig.root.rotation.y = 0; rig.shown = null;
    pose(rig, b, step);
    b.running = 1;
    let atEarly = null, atAfter = null;
    const totalSteps = Math.round(fps * .20);
    for (let i = 1; i <= totalSteps; i++) {
      b.elapsed += step;
      b.stride += step * 14;
      pose(rig, b, step);
      if (atEarly === null && i * step >= .066 - 1e-6) atEarly = rig.runTime;
      if (atAfter === null && i * step >= .133 - 1e-6) atAfter = rig.runTime;
    }
    return { atEarly, atAfter, runTime: rig.runTime };
  };
  const r30 = sampleAt(30), r60 = sampleAt(60), r120 = sampleAt(120);
  for (const [label, r] of [["30fps", r30], ["60fps", r60], ["120fps", r120]]) {
    assert.ok(r.atEarly < .10, `${label}: expected runTime < 0.10s at 0.067s (even if >= 6 frames at 120fps), got ${r.atEarly}`);
    assert.ok(r.atAfter >= .10, `${label}: expected runTime >= 0.10s at 0.133s (even if < 6 frames at 30fps), got ${r.atAfter}`);
  }
  assert.ok(Math.abs(r30.runTime - r60.runTime) < .01 && Math.abs(r120.runTime - r60.runTime) < .01,
    `runTime diverged across frame rates: 30fps=${r30.runTime.toFixed(4)} 60fps=${r60.runTime.toFixed(4)} 120fps=${r120.runTime.toFixed(4)}`);
});
