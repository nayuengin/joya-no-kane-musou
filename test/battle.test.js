import { test } from "node:test";
import assert from "node:assert/strict";
import { Battle } from "../src/battle.js";
import { LIMIT, verify } from "../src/rules.js";

function advance(battle, seconds, controls = {}) {
  for (let i = 0; i < seconds * 120 && battle.hp > 0; i++) battle.update(1/120, controls);
}

test("idle player is overwhelmed, jumping lands, dash stops at the boundary", () => {
  const b = new Battle();
  advance(b, 0.25, { jump: true, x: 1 });
  assert.ok(b.y > 1 && b.x > 1);
  advance(b, 0.6);
  assert.equal(b.y, 0);
  const start = b.x;
  advance(b, 0.2, { dash: true, x: 1 });
  assert.ok(b.x - start > 3 && b.invincible > 0);
  advance(b, 5, { x: 1 });
  assert.ok(b.x <= 14);
  advance(b, 25);
  assert.equal(b.hp, 0);
});

test("hold chains, skill has a cooldown, ultimate consumes energy once", () => {
  const b = new Battle();
  advance(b, 0.8, { skill: true });
  assert.ok(b.cooldown > 4 && b.kills.length > 0);
  advance(b, 3, { attack: true });
  assert.ok(b.kills.length >= 4 && b.cooldown < 3);
  b.energy = 100;
  advance(b, 0.2, { ult: true });
  assert.equal(b.energy, 0);
  const n = b.kills.length;
  advance(b, 1.6);
  assert.ok(b.kills.length > n);
  assert.ok(verify(b.record()));
});

test("waves grow, stop spawning at capacity and legal combat stays submittable", () => {
  const b = new Battle();
  advance(b, 80, { attack: true, skill: true, ult: true });
  assert.ok(b.ms >= 15000);
  assert.ok(b.enemies.length <= LIMIT && b.kills.length > 15);
  assert.ok(verify(b.record()));
});

test("a short step forward can land the first strike before 200 ms", () => {
  const b = new Battle();
  advance(b, .05, { z: -1 });
  advance(b, .2, { z: -1, attack: true });
  advance(b, 16);
  assert.ok(b.kills[0] < 200);
  assert.ok(verify(b.record()));
});

function duel(kind, z) {
  const b = new Battle();
  b.enemies.length = 0;
  b.spawn(0, z, kind);
  return b;
}

test("each enemy commits to a visible footprint and can miss without a dash", () => {
  for (const [kind,z] of [["circle",-1],["fan",-3],["line",-6],["donut",-4]]) {
    for (const dodge of [false,true]) {
      const b = duel(kind,z);
      advance(b,.24);
      const {cast} = b.enemies[0];
      assert.equal(cast.kind,kind);
      assert.ok(cast.remaining > .48 && b.hp === 100);
      advance(b,cast.remaining+.03,dodge ? (kind==="donut"?{z:-1}:{x:1}) : {});
      assert.equal(b.hp===100, dodge, kind);
      assert.equal(b.events.filter(e=>e.type==="impact").length,1);
    }
  }
});

test("only a dash inside a threat just before impact earns energy, once", () => {
  for (const [lead,bonus] of [[.14,24],[.4,0]]) {
    const b = duel("line",-6);
    advance(b,.1);
    advance(b,b.enemies[0].cast.remaining-lead);
    advance(b,.55,{dash:true,x:1});
    assert.equal(b.hp,100);
    assert.equal(b.energy,bonus);
    assert.equal(b.events.filter(e=>e.type==="perfect").length,Number(!!bonus));
  }
});

test("a ranged shot flies in the aimed direction and hits the front bell only", () => {
  const b = duel("line",-9);
  b.spawn(0,-12,"circle");
  b.spawn(4,0,"circle");
  advance(b,.18,{shot:true,aim:Math.PI});
  assert.equal(b.kills.length,0);
  assert.equal(b.shots.length,1);
  assert.ok(b.shots[0].z<0 && b.shots[0].z>-9);
  advance(b,.34);
  assert.deepEqual(b.enemies.map(e=>e.id),[10,11]);
  assert.equal(b.shots.length,0);
});

test("piercing strike and healing buff have different costs and effects", () => {
  const b = duel("line",-6);
  b.spawn(0,-10,"circle");
  b.spawn(7,0,"circle");
  b.hp=40;
  b.energy=39;
  advance(b,.1,{beam:true,aim:Math.PI});
  assert.equal(b.move,null);
  b.energy=100;
  advance(b,.83,{beam:true,aim:Math.PI});
  assert.equal(b.energy,60);
  assert.equal(b.kills.length,2);
  assert.equal(b.enemies[0].id,11);
  advance(b,.7,{heal:true});
  assert.equal(b.energy,0);
  assert.equal(b.hp,75);
  assert.ok(b.boost>5);
});

test("the clock counts hit stop and freezes on exactly the 108th defeat", () => {
  const b = new Battle();
  b.freeze=.12;
  advance(b,.1);
  assert.ok(b.ms>=99);
  advance(b,90,{attack:true,skill:true,ult:true});
  assert.equal(b.kills.length,108);
  assert.equal(b.ms,b.kills.at(-1));
  assert.equal(b.serial,108);
  assert.ok(b.hp>0 && verify(b.record()));
  const finish=b.ms;
  advance(b,2,{attack:true});
  assert.equal(b.ms,finish);
  assert.equal(b.enemies.length,0);
});

test("the donut bell backs away if the player stays in its safe center", () => {
  const b = duel("donut",-1);
  advance(b,1);
  const { cast } = b.enemies[0];
  assert.ok(cast && Math.hypot(cast.x,cast.z)>=cast.hole);
  assert.equal(b.hp,100);
  advance(b,cast.remaining+.02);
  assert.equal(b.hp,78);
});

test("jumping out of an attack warning during a normal swing keeps the hit", () => {
  const b = duel("circle",-1);
  advance(b,.06,{attack:true});
  advance(b,.19,{jump:true});
  assert.ok(b.y>.72);
  assert.equal(b.kills.length,1);
});
