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
