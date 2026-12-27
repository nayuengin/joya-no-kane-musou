import { test } from "node:test";
import assert from "node:assert/strict";
import { Battle } from "../src/battle.js";
import { HERO_IDS, resolveCombo, getHero } from "../src/heroes.js";
import { LIMIT, verify } from "../src/rules.js";

function advance(battle, seconds, controls = {}) {
  for (let i = 0; i < seconds * 120 && battle.hp > 0; i++) battle.update(1 / 120, controls);
}

function tap(battle, controls, followSeconds = 0) {
  battle.update(1 / 120, controls);
  if (followSeconds > 0) advance(battle, followSeconds);
}

function duel(kind, z, hero = "kitsune") {
  const b = new Battle(hero);
  b.castWait = 0; // Isolated attack tests start after the opening grace period.
  b.enemies.length = 0;
  b.spawn(0, z, kind);
  return b;
}

test("idle player is overwhelmed, jumping lands, dash stops at the boundary", () => {
  const b = new Battle();
  advance(b, 0.25, { jump: true, x: 1 });
  assert.ok(b.y > 1 && b.x > 1);
  advance(b, 0.6);
  assert.equal(b.y, 0);
  const start = b.x;
  tap(b, { dash: true, x: 1 }, 0.2);
  assert.ok(b.x - start > 3 && b.invincible > 0);
  advance(b, 5, { x: 1 });
  assert.ok(b.x <= 14);
  advance(b, 25);
  assert.equal(b.hp, 0);
});

test("light/heavy combo tree produces distinct finishers and arts ascend cleanly without misfire", () => {
  const hero = getHero("kitsune");
  assert.equal(resolveCombo(hero, "", "L", 100).move, "l1");
  assert.equal(resolveCombo(hero, "L", "L", 100).move, "l2");
  assert.equal(resolveCombo(hero, "LL", "L", 100).move, "l3");
  assert.equal(resolveCombo(hero, "L", "H", 100).move, "lh");
  assert.equal(resolveCombo(hero, "LL", "H", 100).move, "llh");
  assert.equal(resolveCombo(hero, "LLL", "H", 100).move, "lllh");
  assert.equal(resolveCombo(hero, "", "H", 100).move, "h1");
  assert.equal(resolveCombo(hero, "H", "H", 100).move, "hh");
  // Arts never misfire on basic combos, only on their dedicated art finishers when gauge is ready.
  assert.equal(resolveCombo(hero, "H", "L", 39).move, "hl");
  assert.equal(resolveCombo(hero, "H", "L", 40).move, "beam");
  assert.equal(resolveCombo(hero, "HH", "L", 59).move, "hhl");
  assert.equal(resolveCombo(hero, "HH", "L", 60).move, "heal");
  assert.equal(resolveCombo(hero, "LH", "H", 99).move, "lhh");
  assert.equal(resolveCombo(hero, "LH", "H", 100).move, "ult");
  assert.equal(resolveCombo(hero, "LLLH", "H", 100).move, "ult");
});

test("hold light chains, buffered heavy cancels cleanly, and hitstop preserves buffered inputs", () => {
  const b = new Battle("kitsune");
  b.enemies.length = 0;
  b.spawn(0, -3.0);
  b.enemies[0].hp = 500;
  // Light 1 -> hitstop -> buffer Heavy during freeze -> transitions into L-H (飛燕斬) cleanly.
  tap(b, { light: true });
  assert.equal(b.move.name, "l1");
  for (let i = 0; i < 40 && !b.freeze; i++) b.update(1 / 120, {});
  assert.ok(b.freeze > 0);
  // Queue heavy while frozen in hitstop!
  b.update(1 / 120, { heavy: true });
  assert.equal(b.attackQueue[0]?.kind, "H");
  // Advance past freeze and cancel window; heavy combo must trigger automatically.
  let sawLH = false;
  for (let i = 0; i < 60; i++) {
    b.update(1 / 120, {});
    if (b.move?.name === "lh") { sawLH = true; break; }
  }
  assert.ok(sawLH, "buffered heavy during hitstop should cancel into L-H");
});

test("rapid H-H-L input preserves FIFO order and fires heal art instead of beam (including mid-dodge)", () => {
  for (const hero of ["kitsune", "oni"]) {
    for (const fromDodge of [false, true]) {
      const b = new Battle(hero);
      b.enemies.length = 0;
      b.spawn(0, -3.5);
      b.enemies[0].hp = 900;
      b.hp = 50;
      b.energy = 60;
      if (fromDodge) tap(b, { dash: true }, 1 / 60);
      // 0ms H -> 100ms H -> 150ms L
      tap(b, { heavy: true }, .10);
      tap(b, { heavy: true }, .05);
      tap(b, { light: true });
      let sawHeal = false, sawBeam = false;
      for (let i = 0; i < 200; i++) {
        b.update(1 / 120, {});
        if (b.move?.name === "heal") sawHeal = true;
        if (b.move?.name === "beam") sawBeam = true;
      }
      assert.ok(sawHeal, `${hero} (dodge=${fromDodge}): rapid H-H-L must trigger heal art`);
      assert.ok(!sawBeam, `${hero} (dodge=${fromDodge}): rapid H-H-L must not collapse into beam`);
    }
  }
});

test("Oni heavy buffer bridges heavy cancel window even when pressed 16ms after light", () => {
  const b = new Battle("oni");
  b.enemies.length = 0;
  b.spawn(0, -3.6);
  b.enemies[0].hp = 900;
  tap(b, { light: true }, 1 / 60);
  tap(b, { heavy: true });
  let sawLH = false;
  for (let i = 0; i < 90; i++) {
    b.update(1 / 120, {});
    if (b.move?.name === "lh") { sawLH = true; break; }
  }
  assert.ok(sawLH, "Oni L -> (16ms) H must not expire before cancelAt");
});

test("aimed ranged shot fires forward along aimed angle rather than snapping to enemy behind", () => {
  const b = new Battle("kitsune");
  b.enemies.length = 0;
  // Enemy is 6m BEHIND the player (+Z when facing -Z / aim=Math.PI).
  b.spawn(0, 6, "circle");
  advance(b, .12, { aiming: true, aim: Math.PI });
  tap(b, { shot: true, aiming: false, aim: Math.PI }, .15);
  assert.equal(b.shots.length, 1);
  assert.ok(b.shots[0].z < 0, `shot must travel forward (-Z), got z=${b.shots[0].z}`);
});

test("dodge input during dash cooldown does not discard subsequent attack inputs", () => {
  const b = new Battle("kitsune");
  b.enemies.length = 0;
  b.spawn(0, -3.5);
  b.enemies[0].hp = 500;
  b.dashWait = .5;
  tap(b, { dash: true }, .1);
  tap(b, { heavy: true }, .05);
  assert.equal(b.move?.name, "h1", "heavy pressed after cooldown-blocked dash must execute");
});

test("Miko L-L-L-H sub-projectiles cannot farm gauge off 0-damage capped hits on bracing final bell", () => {
  const b = new Battle("miko");
  b.enemies.length = 0;
  b.serial = 107;
  b.kills = Array.from({ length: 107 }, (_, i) => (i + 1) * 200);
  b.spawn(0, -.4, "fan", true, 0); // id=108 final bell at point-blank, bracing (!exposed)
  b.energy = 0;
  b.attack("lllh", "LLLH");
  advance(b, .65);
  assert.ok(b.energy < 40, `bracing final bell must not grant huge gauge from 0-dmg sub-projectiles (got ${b.energy})`);
});

test("dodge cancels attacks immediately and preserves combo chain (dodge offset)", () => {
  const b = new Battle("kitsune");
  b.enemies.length = 0;
  b.spawn(0, -3.2);
  b.enemies[0].hp = 500;
  tap(b, { light: true }, .25);
  tap(b, { light: true }, .05);
  assert.equal(b.comboRoute, "LL");
  // Dodge mid-attack cancels the move immediately but keeps "LL" alive.
  tap(b, { dash: true, x: 1 }, .22);
  assert.equal(b.comboRoute, "LL");
  assert.ok(b.comboTimer > 0);
  // Pressing Heavy after dodge triggers L-L-H (月輪・蒼月)!
  tap(b, { heavy: true });
  assert.equal(b.move?.name, "llh");
});

test("waves grow, stop spawning at capacity and legal combat stays submittable", () => {
  const b = new Battle();
  advance(b, 80, { lightHold: true });
  assert.ok(b.ms >= 15000);
  assert.ok(b.enemies.length <= LIMIT && b.kills.length > 15);
  assert.ok(verify(b.record()));
});

test("a short step forward can land the first strike cleanly and pass verify for all 4 heroes", () => {
  for (const hero of HERO_IDS) {
    const b = new Battle(hero);
    advance(b, .05, { z: -1 });
    advance(b, .5, { z: -1, lightHold: true });
    advance(b, 4);
    assert.ok(b.kills.length >= 1, hero);
    assert.ok(b.kills[0] >= 95 && b.kills[0] < (hero === "kitsune" ? 200 : 500), `${hero} first kill ${b.kills[0]}`);
    assert.ok(verify(b.record()), hero);
  }
});

test("sword wind keeps the tested arc when the blade turns to a closer bell", () => {
  const b = new Battle();
  b.enemies.length = 0;
  b.spawn(0, -3.3);
  b.attack("l1", "L");
  b.spawn(1, 0);
  b.strike(b.move);
  assert.equal(b.events.at(-1).hits.length, 2);
  assert.deepEqual(b.move.sweep, { x: 0, z: 0, angle: Math.PI });
  assert.equal(b.facing, Math.PI / 2);
});

test("each enemy commits to a visible footprint and can miss without a dash", () => {
  for (const [kind, z] of [["circle", -1], ["fan", -3], ["line", -6], ["donut", -4]]) {
    for (const dodge of [false, true]) {
      const b = duel(kind, z);
      advance(b, .24);
      const { cast } = b.enemies[0];
      assert.equal(cast.kind, kind);
      assert.ok(cast.remaining > .48 && b.hp === 100);
      advance(b, cast.remaining + .03, dodge ? (kind === "donut" ? { z: -1 } : { x: 1 }) : {});
      assert.equal(b.hp === 100, dodge, kind);
      assert.equal(b.hitsTaken, dodge ? 0 : 1, kind);
      assert.equal(b.events.filter(e => e.type === "impact").length, 1);
    }
  }
});

test("healing via H-H-L back to full preserves hits and records hero in ranking record", () => {
  const b = duel("circle", -1, "kitsune");
  advance(b, .92);
  assert.ok(b.hp < 100 && b.hitsTaken === 1);
  b.energy = 60;
  // Trigger H -> H -> L (迎春)
  b.comboRoute = "HH";
  b.comboTimer = .9;
  tap(b, { light: true }, .35);
  assert.equal(b.hp, 100);
  assert.equal(b.energy, 0);
  assert.equal(b.hitsTaken, 1);
  assert.deepEqual(b.record(), { ms: b.ms, kills: b.kills, hero: "kitsune" });
});

test("only a dash inside a threat just before impact earns energy, once", () => {
  for (const [lead, bonus] of [[.14, 24], [.4, 0]]) {
    const b = duel("line", -6, "kitsune");
    advance(b, .1);
    advance(b, b.enemies[0].cast.remaining - lead);
    tap(b, { dash: true, x: 1 }, .55);
    assert.equal(b.hp, 100);
    assert.equal(b.energy, bonus);
    assert.equal(b.events.filter(e => e.type === "perfect").length, Number(!!bonus));
  }
});

test("ranged attacks reflect each hero's distinct mechanics (single, splash, twin, 3-way)", () => {
  // Kitsune: single precise talisman hits front bell only.
  const k = duel("line", -9, "kitsune");
  k.spawn(0, -12, "circle");
  k.spawn(4, 0, "circle");
  tap(k, { shot: true, aim: Math.PI }, .18);
  assert.equal(k.shots.length, 1);
  assert.ok(k.shots[0].z < 0 && k.shots[0].z > -9);
  advance(k, .34);
  assert.deepEqual(k.enemies.map(e => e.id), [10, 11]);
  assert.equal(k.shots.length, 0);

  // Oni: explosive boulder splashes nearby bells on impact.
  const o = duel("circle", -8, "oni");
  o.spawn(1.4, -8, "circle");
  tap(o, { shot: true, aim: Math.PI }, .55);
  assert.equal(o.kills.length, 2, "Oni splash boulder should hit both clustered bells");

  // Tengu: fires 2 rapid feather blades.
  const t = duel("line", -10, "tengu");
  tap(t, { shot: true, aim: Math.PI }, .12);
  assert.equal(t.shots.length, 2);

  // Miko: fires 3-way fan of sacred talismans.
  const m = duel("line", -10, "miko");
  tap(m, { shot: true, aim: Math.PI }, .14);
  assert.equal(m.shots.length, 3);
});

test("Oni heavy attacks have super armor reducing damage and preventing recoil", () => {
  const b = duel("circle", -1, "oni");
  assert.equal(b.maxHp, 140);
  advance(b, .72);
  // Start heavy slam right before enemy impact.
  tap(b, { heavy: true }, .22);
  assert.equal(b.hitsTaken, 1);
  assert.equal(b.recoil, 0, "super armor must prevent recoil");
  assert.ok(b.hp > 140 - 13, "super armor must mitigate incoming damage");
});

test("beam (H-L) and heal (H-H-L) arts consume 40 and 60 energy and apply distinct effects", () => {
  const b = duel("line", -6, "kitsune");
  b.spawn(0, -10, "circle");
  b.spawn(7, 0, "circle");
  b.hp = 40;
  b.energy = 39;
  b.comboRoute = "H"; b.comboTimer = .9;
  tap(b, { light: true }, .1);
  assert.equal(b.move.name, "hl", "energy 39 must not fire beam");
  b.move = null;
  b.energy = 100;
  b.comboRoute = "H"; b.comboTimer = .9;
  tap(b, { light: true, aim: Math.PI }, .82);
  assert.equal(b.energy, 60);
  assert.equal(b.kills.length, 2);
  assert.equal(b.enemies[0].id, 11);
  b.comboRoute = "HH"; b.comboTimer = .9;
  tap(b, { light: true }, .65);
  assert.equal(b.energy, 0);
  assert.equal(b.hp, 75);
  assert.ok(b.boost > 5);
});

test("the clock counts hit stop and freezes on exactly the 108th defeat", () => {
  const b = new Battle("kitsune");
  b.freeze = .12;
  advance(b, .1);
  assert.ok(b.ms >= 99);
  for (let i = 0; i < 60 * 120 && !b.cleared; i++) {
    const e = b.enemies[0];
    const canAct = !b.move || (!b.move.cost && b.move.age >= b.move.cancelAt);
    const route = b.comboTimer > 0 ? b.comboRoute : "";
    const heavy = canAct && (route === "LL" || (b.energy >= 100 && route === "LH"));
    const light = canAct && !heavy;
    b.update(1 / 120, { x: e ? e.x - b.x : 0, z: e ? e.z - b.z : 0, light, heavy });
    b.hp = b.maxHp;
  }
  assert.equal(b.kills.length, 108);
  assert.equal(b.ms, b.kills.at(-1));
  assert.equal(b.serial, 108);
  assert.ok(b.hp > 0 && verify(b.record()));
  const finish = b.ms;
  advance(b, 2, { lightHold: true });
  assert.equal(b.ms, finish);
  assert.equal(b.enemies.length, 0);
});

test("the donut bell backs away if the player stays in its safe center", () => {
  const b = duel("donut", -1);
  advance(b, 1);
  const { cast } = b.enemies[0];
  assert.ok(cast && Math.hypot(cast.x, cast.z) >= cast.hole);
  assert.equal(b.hp, 100);
  advance(b, cast.remaining + .02);
  assert.equal(b.hp, 78);
});

test("jumping out of an attack warning during a normal swing keeps the hit", () => {
  const b = duel("circle", -1);
  tap(b, { light: true }, .05);
  tap(b, { jump: true }, .19);
  assert.ok(b.y > .72);
  assert.equal(b.kills.length, 1);
});

test("the opening is safe for five seconds and replacements follow the number left", () => {
  const b = new Battle();
  advance(b, 3);
  assert.equal(b.enemies.some(e => e.cast), false);
  advance(b, 2);
  assert.equal(b.hp, 100);
  const crowd = b.enemies.length;
  assert.ok(crowd >= 12);
  b.attack("llh", "");
  advance(b, 1.1);
  assert.ok(b.kills.length > 0 && b.enemies.length >= crowd);
});

test("a charge travels the warned length, then leaves a counter window", () => {
  const b = duel("line", -6);
  advance(b, .1);
  const e = b.enemies[0], cast = e.cast;
  advance(b, cast.remaining + .16);
  assert.ok(Math.abs(e.z - (cast.z + cast.radius)) < .01);
  assert.ok(e.wait > 0 && !e.cast);
  assert.ok(Math.abs(b.z - .4) < .06 && b.hp === 85);
});

test("only one unseen bell can begin an attack at a time", () => {
  const b = duel("line", -6);
  b.spawn(-2, -6, "line");
  b.enemies.forEach(e => e.offscreen = true);
  advance(b, .64);
  assert.equal(b.enemies.filter(e => e.cast).length, 1);
});

test("the 108th bell appears alone after the 107th defeat", () => {
  const b = new Battle();
  while (b.kills.length < 107 && b.hp && b.ms < 90000) {
    const e = b.enemies[0];
    b.update(1 / 120, { x: e ? e.x - b.x : 0, z: e ? e.z - b.z : 0, lightHold: true });
    b.hp = b.maxHp;
  }
  assert.equal(b.kills.length, 107);
  assert.equal(b.enemies.length, 0);
  advance(b, .6);
  assert.equal(b.enemies.length, 1);
  assert.equal(b.enemies[0].heavy, true);
  assert.equal(b.enemies[0].id, 108);
  assert.equal(verify({ ms: b.ms, kills: [...b.kills, b.kills.at(-1)] }), false);
});

test("the bell wave via L-H-H reaches nearby enemies before distant ones and excludes later arrivals", () => {
  const b = duel("circle", -2, "kitsune");
  b.spawn(0, -13);
  b.energy = 100;
  b.comboRoute = "LH"; b.comboTimer = .9;
  tap(b, { heavy: true }, .68);
  assert.equal(b.energy, 0);
  assert.deepEqual(b.enemies.map(e => e.id), [10]);
  b.spawn(0, -6);
  advance(b, .18);
  assert.deepEqual(b.enemies.map(e => e.id), [11]);
  assert.equal(b.kills.length, 2);
  assert.ok(b.kills[1] > b.kills[0]);
});

test("turning away from two warnings lets the earlier one finish first", () => {
  const b = duel("fan", -3);
  b.spawn(2, -4, "line");
  advance(b, .65);
  const [first, second] = b.enemies;
  const remaining = second.cast.remaining;
  first.offscreen = second.offscreen = true;
  advance(b, .2);
  assert.equal(second.cast.remaining, remaining);
  assert.ok(first.cast.remaining < .2);
  advance(b, .35);
  assert.ok(first.impact && second.cast.remaining < remaining);
});

test("reinforcements show their landing position and leave half a second to react", () => {
  const b = new Battle();
  advance(b, 1.05);
  const bell = b.enemies.find(e => e.id === 9);
  assert.ok(bell.drop > 0);
  b.castWait = 0;
  b.x = bell.x; b.z = bell.z;
  advance(b, .4);
  assert.ok(!bell.drop && !bell.cast && bell.wait > .4);
});

test("all 4 heroes clear legally with deep tactical spread and tightly balanced top times", () => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const bestTimes = {};
  for (const hero of HERO_IDS) {
    const times = {};
    for (const style of ["stand", "llh", "ult"]) {
      const b = new Battle(hero);
      while (!b.cleared && b.active < 60) {
        const e = b.enemies.reduce((a, c) => !a || dist(c, b) < dist(a, b) ? c : a, null);
        const chase = style !== "stand" && e;
        const canAct = !b.move || (!b.move.cost && b.move.age >= b.move.cancelAt);
        const artCancel = b.move && !b.move.cost && b.move.age >= b.move.windup + .02;
        const route = b.comboTimer > 0 ? b.comboRoute : "";
        let light = false, heavy = false, lightHold = false;
        if (style === "stand") {
          lightHold = true;
        } else if (style === "ult" && b.energy >= 100 && (route === "LH" || route === "LLLH") && (canAct || artCancel)) {
          heavy = true;
        } else if (style === "ult" && b.energy >= 100 && route === "L" && canAct) {
          heavy = true;
        } else if (style === "ult" && b.energy >= 100 && route === "" && canAct) {
          light = true;
        } else if (canAct) {
          if (route === "LL") heavy = true;
          else light = true;
        }
        b.update(1 / 120, {
          x: chase ? e.x - b.x : 0, z: chase ? e.z - b.z : 0,
          aim: e ? Math.atan2(e.x - b.x, e.z - b.z) : Math.PI,
          light, heavy, lightHold,
        });
        b.hp = b.maxHp;
        b.events.length = 0;
      }
      assert.ok(b.cleared && verify(b.record()), `${hero}:${style}`);
      times[style] = b.active;
    }
    const heroBest = Math.min(times.llh, times.ult);
    assert.ok(times.stand - heroBest >= 7, `${hero} tactical gap ${(times.stand - heroBest).toFixed(2)}s`);
    assert.ok(times.ult <= times.llh + .5, `${hero} ult should rival or beat plain combo`);
    bestTimes[hero] = heroBest;
  }
  const vals = Object.values(bestTimes);
  const spread = Math.max(...vals) - Math.min(...vals);
  assert.ok(spread <= 1.8, `4-hero balance spread too wide: ${spread.toFixed(2)}s (${JSON.stringify(bestTimes)})`);
});

test("both elite ranks commit through an ultimate and reward escaping the locked area", () => {
  for (const id of [36, 72, 108]) {
    const b = new Battle();
    b.enemies.length = 0;
    b.serial = id - 1;
    b.castWait = 0;
    b.spawn(0, -3, id === 108 ? "fan" : "donut", true);
    const e = b.enemies[0];
    b.updateEnemies(.01);
    const first = e.cast;
    assert.ok(first && Number.isFinite(b.danger));
    b.hit(b.hero.arts.ult, [e]);
    assert.equal(e.cast, first);
    assert.ok(e.hp > 0 && !e.stun);
    const blocked = e.damage;
    b.x = 10;
    b.updateEnemies(first.remaining);
    assert.equal(b.hp, b.maxHp);
    assert.ok(e.exposed);
    b.hit(b.hero.arts.ult, [e]);
    assert.ok(e.damage > blocked);
    b.x = 0;
    for (let i = 0; i < 240 && !e.cast; i++) b.update(1 / 120, {});
    assert.ok(e.cast && e.cast.kind !== first.kind && !e.exposed);
    assert.ok(e.cast.delay > .5);
  }
});

test("holding light alone no longer clears the 108 bells for any hero", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id);
    advance(b, 65, { lightHold: true });
    assert.equal(b.hp, 0, id);
    assert.ok(!b.cleared && verify(b.record()));
  }
});

test("all heroes can survive a full fight using wide finishers and the healing route", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id);
    const dist = e => Math.hypot(e.x - b.x, e.z - b.z);
    let heals = 0;
    while (!b.cleared && b.hp && b.active < 60) {
      const e = b.enemies.reduce((a, c) => !a || dist(c) < dist(a) ? c : a, null);
      const input = e ? { x: e.x - b.x, z: e.z - b.z, aim: Math.atan2(e.x - b.x, e.z - b.z) } : {};
      const route = b.comboTimer ? b.comboRoute : "";
      const ready = !b.move || (!b.move.cost && b.move.age >= b.move.cancelAt);
      if (b.energy >= 60 && route === "HH" && (ready || b.move.age >= b.move.windup + .02)) {
        input.light = true;
      } else if (ready) {
        input.heavy = route === "LL" || (b.energy >= 60 && (!route || route === "H"));
        input.light = !input.heavy;
      }
      b.update(1 / 120, input);
      if (b.events.some(event => event.type === "heal")) heals++;
      b.events.length = 0;
    }
    assert.ok(b.hp && heals && b.cleared && verify(b.record()), id);
  }
});

test("an ultimate wave cannot hit the same bell twice across a guard change", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id);
    b.enemies.length = 0;
    b.serial = 107;
    b.spawn(0, -3, "fan", true);
    b.castWait = 0;
    b.energy = 100;
    b.attack("ult");
    advance(b, 1.7);
    const hits = b.events.filter(e => e.type === "slash" && e.move.name === "ult");
    assert.equal(hits.length, 1, id);
    assert.ok(b.enemies[0].exposed);
  }
});
