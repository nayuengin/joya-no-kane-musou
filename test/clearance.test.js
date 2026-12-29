import { test } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, Ray, Vector3 } from "three";
import { Battle } from "../src/battle.js";
import { heroRig } from "../src/avatars/index.js";
import { model } from "../src/avatars/forge.js";
import { LENGTH, pose } from "../src/motion.js";

const dt = 1 / 60;

function figure(id) {
  const rig = heroRig(id), body = rig.root.children.find(o => o.isSkinnedMesh);
  const toWeapon = new Matrix4();
  const sample = (b, finale) => {
    pose(rig, b, dt, finale);
    rig.root.updateMatrixWorld(true);
    toWeapon.copy(rig.blade.matrixWorld).invert().multiply(body.matrixWorld);
  };
  const vertex = (i, point) => body.getVertexPosition(i, point).applyMatrix4(toWeapon);
  return { rig, body, vertex, sample };
}

const oni = model("oni").parts;
function gap(name, vertex, radius, tip = false) {
  const index = oni.findIndex(part => part.name === name);
  const end = oni[index + 1].from, point = new Vector3();
  let min = Infinity;
  for (let i = tip ? end - oni[index].cols : oni[index].from; i < end; i++) {
    const { x, y, z } = vertex(i, point);
    if (z >= -.206 && z <= LENGTH.oni[0]) min = Math.min(min, Math.hypot(x, y) - radius(z));
  }
  return min;
}

test("oni supports the club on the right pauldron throughout the breathing cycle", () => {
  const { sample, vertex } = figure("oni"), b = new Battle("oni");
  // Sections of the neck, rope and lower shaft in metres.
  const shaft = z => z > .172 && z < .228 ? .086 : z < .257 ? .063 : z < .36 ? .063 - (z - .257) * .0012 / .103 : .0618 + (z - .36) * .0104 / .14;
  for (let frame = 0; frame < 360; frame++) {
    b.elapsed += dt;
    sample(b);
    const shoulder = gap("plate0", vertex, shaft);
    assert.ok(shoulder >= 0 && shoulder <= .01, `frame ${frame}, gap ${shoulder}`);
    for (const horn of ["horn0", "horn1"]) assert.ok(gap(horn, vertex, () => .11) >= .06);
  }
});

test("oni closes the lower thumb on the grip after planting the club", () => {
  const { sample, vertex } = figure("oni"), b = new Battle("oni");
  sample(b);
  for (let frame = 1; frame <= 180; frame++) {
    sample(b, frame * dt);
    if (frame < 24) continue;
    const thumb = gap("thumb0", vertex, () => .0274, true);
    assert.ok(thumb >= -.002 && thumb <= .005, `frame ${frame}, gap ${thumb}`);
  }
});

test("oni closes the upper thumb on the grip throughout the planted victory pose", () => {
  const { sample, vertex } = figure("oni"), b = new Battle("oni");
  sample(b);
  for (let frame = 1; frame <= 180; frame++) {
    b.elapsed += dt;
    sample(b, frame * dt);
    if (frame < 24) continue;
    const thumb = gap("thumb1", vertex, () => .0274, true);
    assert.ok(thumb >= 0 && thumb <= .005, `frame ${frame}, gap ${thumb}`);
  }
});

test("both miko sleeves clear the staff by 5 mm through every attack", () => {
  const { rig, body, sample, vertex } = figure("miko");
  const { index, userData: { sleeves } } = body.geometry;
  const shaft = new Ray(new Vector3(0, 0, -LENGTH.miko[1]), new Vector3(0, 0, 1));
  const hit = new Vector3(), points = [];
  const clear = (a, b) => shaft.distanceSqToSegment(a, b, hit) >= .02 ** 2 || hit.z > .735;
  assert.equal(sleeves.length, 2);
  const { moves, arts } = new Battle("miko").hero;
  for (const name of Object.keys({ ...moves, ...arts })) {
    const b = Object.assign(new Battle("miko"), { enemies: [], next: Infinity, facing: 0, energy: 100 });
    rig.root.rotation.y = 0;
    rig.lastMove = rig.shown = rig.from = null;
    sample(b);
    b.attack(name);
    assert.equal(b.move.name, name);
    for (let frame = 1; b.move; frame++) {
      b.update(dt, {});
      sample(b);
      for (const { start, end, first, last } of sleeves) {
        for (let i = start; i < end; i++) vertex(i, points[i] ??= new Vector3());
        for (let j = first; j < last; j += 3) {
          const a = points[index.getX(j)], b = points[index.getX(j + 1)], c = points[index.getX(j + 2)];
          if (Math.max(a.z, b.z, c.z) < shaft.origin.z || Math.min(a.z, b.z, c.z) > .735) continue;
          if ((shaft.intersectTriangle(a, b, c, false, hit) && hit.z <= .735) ||
              !clear(a, b) || !clear(b, c) || !clear(c, a)) assert.fail(`${name} frame ${frame}, triangle ${j / 3}`);
        }
      }
    }
  }
});

test("the miko cuffs close the outer sides of both sleeves", () => {
  const form = model("miko");
  const { normal } = form.geometry().attributes;
  for (const side of [0, 1]) {
    const cuff = form.parts.find(p => p.name === "cuff" + side);
    // Sample the sewn face in the bind pose, below the wrist opening.
    const outward = side ? 1 : -1;
    for (let row = 1; row <= 5; row++) {
      assert.ok(normal.getX(cuff.from + row * cuff.cols) * outward > 0);
    }
  }
});
