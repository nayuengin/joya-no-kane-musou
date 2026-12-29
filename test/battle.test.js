import { test } from "node:test";
import assert from "node:assert/strict";
import { Battle } from "../src/battle.js";
import { CHOP, HERO_IDS, resolveCombo, getHero } from "../src/heroes.js";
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
  tap(b, { shot: true, shotAim: Math.PI }, .15);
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
  // Mashing on the spot no longer turns the hero, so this player at least walks toward the bells.
  while (!b.cleared && b.active < 80) {
    const e = b.enemies.find(e => !e.drop);
    b.update(1 / 120, { x: e ? e.x - b.x : 0, z: e ? e.z - b.z : 0, lightHold: true });
    b.hp = b.maxHp;
  }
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

const ALL_ROUND = ["llh", "lllh"];
const strikes = hero => Object.entries({ ...getHero(hero).moves, beam: getHero(hero).arts.beam });

test("no attack turns the hero toward a bell, before or after it lands", () => {
  for (const hero of HERO_IDS) for (const [name] of strikes(hero)) for (const at of [0, .9, Math.PI / 2, -2.4]) {
    const b = new Battle(hero);
    b.enemies.length = 0;
    b.energy = 100;
    b.facing = at;
    // Nearer bells stand beside and behind; the one ahead is farther away.
    for (const [turn, d] of [[Math.PI, 1.6], [Math.PI / 2, 1.8], [-Math.PI / 2, 2], [.35, 3]]) {
      b.spawn(Math.sin(at + turn) * d, Math.cos(at + turn) * d);
      b.enemies.at(-1).hp = 9999;
    }
    b.next = Infinity;
    b.attack(name);
    for (let i = 0; i < 100; i++) {
      b.update(1 / 120, {});
      assert.equal(b.facing, at, `${hero} ${name}`);
    }
  }
});

test("bells beside or behind are never struck, except by the two all-round finishers", () => {
  for (const hero of HERO_IDS) for (const [name, def] of strikes(hero)) for (const turn of [Math.PI / 2, -Math.PI / 2, 2.3, -2.3, Math.PI]) for (const d of [.9, 1.3, 2.2, 3]) {
    const b = new Battle(hero);
    b.enemies.length = 0;
    b.energy = 100;
    b.facing = .7;
    b.spawn(Math.sin(.7 + turn) * d, Math.cos(.7 + turn) * d);
    const e = b.enemies[0];
    b.next = Infinity;
    b.attack(name);
    for (let i = 0; i < 90; i++) {
      // Hold the bell at the same bearing, so only the shape of the attack decides.
      Object.assign(e, { x: b.x + Math.sin(.7 + turn) * d, z: b.z + Math.cos(.7 + turn) * d, vx: 0, vz: 0, wait: 9 });
      b.update(1 / 120, {});
    }
    assert.equal(e.hp < e.max, ALL_ROUND.includes(name), `${hero} ${name} at ${turn.toFixed(2)} rad, ${d} m`);
    assert.equal(def.arc === -1, ALL_ROUND.includes(name), `${hero} ${name}`);
  }
});

test("a bell straight ahead is still struck by every attack", () => {
  for (const hero of HERO_IDS) for (const [name] of strikes(hero)) for (const d of [1.2, 2.4, 3.2]) {
    const b = new Battle(hero);
    b.enemies.length = 0;
    b.energy = 100;
    b.facing = -1.1;
    b.spawn(Math.sin(-1.1) * d, Math.cos(-1.1) * d);
    const e = b.enemies[0];
    b.next = Infinity;
    e.wait = 9;
    b.attack(name);
    const move = b.move;
    let stood;
    for (let i = 0; i < 90 && e.hp === e.max; i++) { stood = { x: b.x, z: b.z, angle: b.facing }; b.update(1 / 120, {}); }
    assert.ok(e.hp < e.max, `${hero} ${name} at ${d} m`);
    assert.equal(!!move.sweep, !move.width && !["ult", "shot"].includes(name), `${hero} ${name} keeps its origin`);
    if (move.sweep) {
      // The wind is drawn from the spot and direction that were tested, even after the hero moves on.
      assert.ok(Math.hypot(move.sweep.x - stood.x, move.sweep.z - stood.z) < .3 && move.sweep.angle === stood.angle, `${hero} ${name} wind`);
      const drawn = { ...move.sweep };
      advance(b, .1, { x: 1 });
      assert.deepEqual(move.sweep, drawn);
    }
  }
});

test("shots, their blasts and side pellets stay inside the arc of the attack that threw them", () => {
  const thrown = HERO_IDS.flatMap(hero => Object.entries(getHero(hero).moves).filter(([name, m]) => name === "shot" || m.fanShots && !m.fanShots.fullRing).map(([name, m]) => [hero, name, m]));
  assert.equal(thrown.length, 7);
  for (const [hero, name, m] of thrown) {
    const limit = m.arc === CHOP ? 60 : 75;
    for (const degrees of [limit + 4, -limit - 4, 120, 180]) for (const d of [.8, 1.3, 1.9]) {
      const b = new Battle(hero), turn = degrees * Math.PI / 180;
      b.enemies.length = 0;
      b.next = Infinity;
      b.facing = 0;
      // The bell in front sets off the blast; the other stands within its radius but outside the arc.
      b.spawn(0, .9);
      b.spawn(Math.sin(turn) * d, Math.cos(turn) * d);
      const [front, other] = b.enemies;
      front.hp = front.max = other.hp = other.max = 9999;
      b.attack(name);
      b.move.step = 0;
      for (let i = 0; i < 90; i++) {
        Object.assign(front, { x: b.x, z: b.z + .9, vx: 0, vz: 0, wait: 9 });
        Object.assign(other, { x: b.x + Math.sin(turn) * d, z: b.z + Math.cos(turn) * d, vx: 0, vz: 0, wait: 9 });
        b.update(1 / 120, {});
      }
      assert.ok(front.hp < front.max, `${hero} ${name} front`);
      assert.equal(other.hp, other.max, `${hero} ${name} at ${degrees} degrees, ${d} m`);
    }
  }
});

test("a shot reaches a bell overlapping the body, and one straight ahead at the end of its range", () => {
  for (const hero of HERO_IDS) for (const z of [-.59, getHero(hero).moves.shot.reach - .4]) {
    const b = new Battle(hero);
    b.enemies.length = 0;
    b.next = Infinity;
    b.facing = 0;
    b.spawn(0, z);
    const e = b.enemies[0];
    e.hp = e.max = 9999;
    b.attack("shot");
    for (let i = 0; i < 200; i++) {
      Object.assign(e, { x: b.x, z: b.z + z, vx: 0, vz: 0, wait: 9 });
      b.update(1 / 120, {});
    }
    assert.ok(e.hp < e.max, `${hero} at ${z} m`);
  }
});

test("a strike while aiming goes where the stick points, not where the camera looks", () => {
  for (const button of ["light", "heavy"]) {
    const b = new Battle();
    b.enemies.length = 0;
    b.next = Infinity;
    advance(b, .1, { aiming: true, aim: Math.PI });
    tap(b, { [button]: true, aiming: true, aim: Math.PI, x: 1 }, .02);
    assert.equal(b.facing, Math.PI / 2, button);
  }
});

test("each chained attack follows the stick, and a tapped shot follows the body instead of the camera", () => {
  const b = new Battle();
  b.enemies.length = 0;
  b.next = Infinity;
  tap(b, { light: true, x: 1 }, .02);
  assert.equal(b.facing, Math.PI / 2);
  advance(b, .1, { x: -1 });
  assert.equal(b.facing, Math.PI / 2, "a swing in progress keeps its direction");
  tap(b, { light: true, x: -1 });
  advance(b, .16, { x: -1 });
  assert.equal(b.move.name, "l2");
  assert.equal(b.facing, -Math.PI / 2);
  advance(b, .6);
  tap(b, { shot: true, aim: 0 }, .12);
  assert.equal(b.shots[0].angle, -Math.PI / 2);
});

test("aiming follows the camera exactly and only reports the bell on its line", () => {
  const b = new Battle();
  b.enemies.length = 0;
  b.next = Infinity;
  b.spawn(1.6, -8);
  b.spawn(.4, -11);
  advance(b, .1, { aiming: true, aim: Math.PI });
  assert.equal(b.aim, Math.PI);
  assert.equal(b.facing, Math.PI);
  assert.equal(b.target, b.enemies[1]);
  b.enemies.pop();
  advance(b, .1, { aiming: true, aim: Math.PI });
  assert.equal(b.target, null);
  assert.equal(b.aim, Math.PI);
});

test("a lunge stops short of a bell in its path but ignores one beside it", () => {
  for (const [x, stops] of [[0, true], [2, false]]) {
    const b = duel("circle", -2.6);
    b.enemies[0].x = x;
    b.enemies[0].wait = 9;
    b.attack("h1");
    advance(b, .16);
    assert.equal(b.z > -1.3, stops, `z ${b.z}`);
  }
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

test("a charge travels the warned length, pushes the player back substantially, and leaves a counter window", () => {
  const b = duel("line", -6);
  advance(b, .1);
  const e = b.enemies[0], cast = e.cast;
  advance(b, cast.remaining + .30);
  assert.ok(Math.abs(e.z - (cast.z + cast.radius)) < .01);
  assert.ok(e.wait > 0 && !e.cast);
  assert.ok(Math.abs(b.z - 1.35) < .08 && b.hp === 85, `expected ~1.35m knockback, got z=${b.z.toFixed(2)}`);
  assert.equal(b.hitstun, 0, "hitstun must expire before counter window");
  assert.equal(b.recoil, 0, "recoil must finish before counter window");
  // Verify player can actually counterattack during enemy wait recovery
  tap(b, { light: true }, .05);
  assert.ok(b.move && b.move.name === "l1", "player must be able to counterattack during enemy recovery");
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

test("all 4 heroes clear legally with deep tactical spread and tightly balanced times", () => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // One exact run is chaotic, so each hero is judged by the average of players whose heading wavers differently.
  function average(hero, style, players) {
    const times = [];
    for (let n = 0; n < players; n++) {
      const b = new Battle(hero);
      while (!b.cleared && b.active < 60) {
        const e = b.enemies.reduce((a, c) => !a || dist(c, b) < dist(a, b) ? c : a, null);
        const angle = e ? Math.atan2(e.x - b.x, e.z - b.z) + .15 * Math.sin(n * 1.7 + b.active * 9) * Math.sign(n) : 0;
        const canAct = !b.move || (!b.move.cost && b.move.age >= b.move.cancelAt);
        const artCancel = b.move && !b.move.cost && b.move.age >= b.move.windup + .02;
        const route = b.comboTimer > 0 ? b.comboRoute : "";
        const input = e ? { x: Math.sin(angle), z: Math.cos(angle) } : {};
        if (style === "light") input.lightHold = true;
        else if (style === "ult" && b.energy >= 100 && (route === "LH" || route === "LLLH") && (canAct || artCancel)) input.heavy = true;
        else if (style === "ult" && b.energy >= 100 && (route === "L" || route === "") && canAct) input[route ? "heavy" : "light"] = true;
        else if (canAct) input[route === "LL" ? "heavy" : "light"] = true;
        b.update(1 / 120, input);
        b.hp = b.maxHp;
        b.events.length = 0;
      }
      assert.ok(b.cleared && verify(b.record()), `${hero}:${style}`);
      times.push(b.active);
    }
    return times.reduce((a, c) => a + c) / players;
  }
  const best = {};
  for (const hero of HERO_IDS) {
    best[hero] = average(hero, "ult", 15);
    const light = average(hero, "light", 3), combo = average(hero, "llh", 15);
    assert.ok(best[hero] <= combo + .5, `${hero} ult ${best[hero].toFixed(2)}s should rival or beat plain combo ${combo.toFixed(2)}s`);
    assert.ok(light - best[hero] >= 7, `${hero} tactical gap ${(light - best[hero]).toFixed(2)}s`);
  }
  const spread = Math.max(...Object.values(best)) - Math.min(...Object.values(best));
  assert.ok(spread <= 1.8, `4-hero balance spread too wide: ${spread.toFixed(2)}s (${JSON.stringify(best)})`);
});

test("standing still and mashing cannot clear, because nobody turns the hero", () => {
  for (const id of HERO_IDS) {
    const b = new Battle(id);
    while (!b.cleared && b.active < 60) { b.update(1 / 120, { lightHold: true }); b.hp = b.maxHp; b.events.length = 0; }
    assert.ok(!b.cleared, id);
  }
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

test("half of the players who never dodge still survive with wide finishers and the healing route", () => {
  for (const id of HERO_IDS) {
    let survived = 0;
    for (let n = 0; n < 12; n++) {
      let heals = 0;
      const b = new Battle(id);
      const dist = e => Math.hypot(e.x - b.x, e.z - b.z);
      while (!b.cleared && b.hp && b.active < 60) {
        const e = b.enemies.reduce((a, c) => !a || dist(c) < dist(a) ? c : a, null);
        const angle = e ? Math.atan2(e.x - b.x, e.z - b.z) + .12 * Math.sin(n * 1.7 + b.active * 9) : 0;
        const input = e ? { x: Math.sin(angle), z: Math.cos(angle) } : {};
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
      if (b.cleared && heals && verify(b.record())) survived++;
    }
    assert.ok(survived >= 6, `${id} survived ${survived}/12 with at least one heal`);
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

test("normal hit interrupts non-art attack, applies hitstun and knockback, and grants brief invincibility", () => {
  // Spawn bell behind the hero (+Z when facing -Z) so l1 does not cancel the bell's cast.
  const b = duel("circle", 1, "kitsune");
  b.enemies[0].hp = 500;
  advance(b, .78);
  tap(b, { light: true }, .02);
  assert.equal(b.move?.name, "l1");
  advance(b, .12); // circle hits from behind
  assert.equal(b.hitsTaken, 1);
  assert.equal(b.move, null, "normal hit must interrupt active non-art swing");
  assert.ok(b.hitstun > 0.10, `expected hitstun, got ${b.hitstun}`);
  assert.ok(b.down === 0, "light circle hit should stagger without full knockdown");
  // Attack pressed immediately during hitstun must not execute while stunned
  const zBefore = b.z;
  tap(b, { light: true }, .05);
  assert.equal(b.move, null, "player cannot attack during hitstun");
  advance(b, .28);
  assert.ok(zBefore - b.z > 0.7, `player must be knocked back away from bell (+Z -> -Z), moved ${(zBefore - b.z).toFixed(2)}m`);
  assert.ok(b.invincible > 0, "invincibility must protect immediately after hitstun");
});

test("heavy bell or donut hit causes full knockdown with launch knockback, action lock, anti-pileup i-frames, and wake-up roll", () => {
  // 1. Elite heavy hit causes deep knockdown + big knockback + invincibility through wake-up + grace
  const b = new Battle("kitsune");
  b.enemies.length = 0;
  b.castWait = 0;
  b.serial = 35;
  b.spawn(0, -4.2, "donut", true); // elite bell (36 dmg), player at 0 is cleanly inside donut ring (2.4..8m)
  b.enemies[0].wait = 0;
  advance(b, .05);
  const cast = b.enemies[0].cast;
  assert.ok(cast, "elite must start telegraph");
  // Ensure player stays inside cast
  b.x = 0; b.z = 0;
  advance(b, cast.remaining + .02);
  const hurtEv = b.events.find(e => e.type === "hurt");
  assert.ok(hurtEv?.knockdown, "elite bell hit must emit knockdown hurt event");
  assert.ok(b.down >= 0.75, `elite knockdown must last >=0.75s, got ${b.down}`);
  assert.ok(b.invincible >= b.down + 0.5, "invincibility must cover entire knockdown + wake-up grace");
  assert.equal(b.knockdowns, 1);

  // During airborne launch & grounded down, player is pushed far back and cannot attack
  const startZ = b.z;
  advance(b, .12, { light: true, x: 1 });
  assert.equal(b.move, null, "cannot attack while knocked down");
  assert.ok(b.y > 0.1, "heavy hit should briefly launch hero off the ground");
  advance(b, .28, { light: true, heavy: true });
  assert.equal(b.move, null, "still locked while grounded down");
  assert.ok(b.z - startZ >= 1.8, `heavy knockback must displace >=1.8m, got ${(b.z - startZ).toFixed(2)}m`);

  // Enemy pursuit restriction: another bell cannot start a fresh telegraph while player is deep in knockdown
  b.spawn(0, b.z - 1.2, "circle", false);
  b.castWait = 0;
  advance(b, .12);
  assert.equal(b.enemies.at(-1).cast, null, "enemies must not start new telegraphs on top of a downed player");

  // Wake-up roll cancel in final 0.24s of down respects all 4 directional inputs (Codex HIGH-01)
  for (const [label, inp, expectedFacing, dxSign, dzSign] of [
    ["right", { x: 1, z: 0 }, Math.PI / 2, 1, 0],
    ["left", { x: -1, z: 0 }, -Math.PI / 2, -1, 0],
    ["back", { x: 0, z: 1 }, 0, 0, 1],
    ["neutral", {}, Math.PI, 0, -1],
  ]) {
    const bw = new Battle("kitsune");
    bw.enemies.length = 0;
    bw.facing = Math.PI;
    bw.x = 0; bw.z = 0;
    bw.down = 0.18; bw.downDur = 0.82; bw.kneel = true; bw.dashWait = 0;
    tap(bw, { dash: true, ...inp }, .12);
    assert.equal(bw.down, 0, `${label}: wake-up roll must cancel remaining get-up`);
    assert.ok(bw.sprint > 0 && bw.invincible > 0.3, `${label}: wake-up roll grants sprint + i-frames`);
    assert.ok(Math.abs(Math.atan2(Math.sin(bw.facing - expectedFacing), Math.cos(bw.facing - expectedFacing))) < .05,
      `${label}: expected facing ${expectedFacing.toFixed(2)}, got ${bw.facing.toFixed(2)}`);
    if (dxSign) assert.ok(bw.x * dxSign > .5, `${label}: expected x displacement sign ${dxSign}, got ${bw.x.toFixed(2)}`);
    if (dzSign) assert.ok(bw.z * dzSign > .5, `${label}: expected z displacement sign ${dzSign}, got ${bw.z.toFixed(2)}`);
    assert.ok(bw.events.some(e => e.type === "wakeup" && e.roll), `${label}: must emit wakeup roll event`);
  }

  // Simultaneous fatal hits in the same frame only apply once (Codex MEDIUM-02)
  const bf = new Battle("kitsune");
  bf.enemies.length = 0;
  bf.hp = 10;
  bf.spawn(0, -1, "circle", false);
  bf.spawn(0, 1, "circle", false);
  for (const e of bf.enemies) {
    e.drop = 0; e.wait = 0;
    e.cast = { kind: "circle", x: e.x, z: e.z, radius: 4, angle: 0, remaining: .005, total: .5, damage: 20, heavy: false };
  }
  bf.update(1 / 120, {});
  assert.equal(bf.hp, 0);
  assert.equal(bf.hitsTaken, 1, "simultaneous same-frame fatal hits must only register once");
  assert.equal(bf.events.filter(e => e.type === "hurt").length, 1, "must emit exactly one fatal hurt event");

  // Consecutive boss recovery guarantees wake-up + dodge window AND downResist prevents ragdoll chain (Codex LOW-02)
  const bb = new Battle("miko");
  bb.enemies.length = 0;
  bb.castWait = 0;
  bb.serial = 35;
  bb.spawn(0, -4.2, "donut", true);
  bb.enemies[0].wait = 0;
  advance(bb, .05);
  const c1 = bb.enemies[0].cast;
  bb.x = 0; bb.z = 0;
  advance(bb, c1.remaining + .02);
  assert.ok(bb.down >= 0.75);
  assert.ok(bb.enemies[0].wait >= bb.down + 0.55, "boss recovery wait must outlast player knockdown + wake-up window");
  // Re-hit by heavy bell after invincibility ends while downResist is still active downgrades to heavy stagger (no ragdoll loop)
  bb.hp = bb.maxHp;
  bb.down = 0; bb.y = 0; bb.vy = 0; bb.freeze = 0; bb.invincible = 0;
  assert.ok(bb.downResist > 0, "downResist must still be active right after wake-up");
  bb.enemies[0].cast = { kind: "circle", x: bb.x, z: bb.z - 1, radius: 4, angle: 0, remaining: .005, total: .5, damage: 36, heavy: true };
  bb.enemies[0].wait = 0; bb.enemies[0].impact = null;
  bb.update(1 / 120, {});
  assert.equal(bb.down, 0, "re-hit during downResist must downgrade to heavy stagger instead of consecutive knockdown");
  assert.ok(bb.hitstun >= .20, "downgraded heavy hit must still inflict heavy stagger");
  // Once downResist expires, heavy bell knocks down again
  bb.hp = bb.maxHp; bb.y = 0; bb.vy = 0; bb.freeze = 0; bb.invincible = 0; bb.downResist = 0; bb.hitstun = 0;
  bb.enemies[0].cast = { kind: "circle", x: bb.x, z: bb.z - 1, radius: 4, angle: 0, remaining: .005, total: .5, damage: 36, heavy: true };
  bb.enemies[0].wait = 0; bb.enemies[0].impact = null;
  bb.update(1 / 120, {});
  assert.ok(bb.down >= 0.75, "heavy bell knocks down again once downResist expires");

  // 2. Donut bell (22 dmg) also triggers knockdown on non-armored hero
  const bd = duel("donut", -4, "kitsune");
  advance(bd, .24);
  const dc = bd.enemies[0].cast;
  advance(bd, dc.remaining + .02);
  assert.ok(bd.down >= 0.65, `donut hit (22 dmg) must trigger knockdown, got down=${bd.down}`);
  assert.ok(bd.invincible > bd.down + 0.4);
});

test("Oni super armor resists knockdown from heavy bell while mitigating damage", () => {
  const b = new Battle("oni");
  b.enemies.length = 0;
  b.castWait = 0;
  b.serial = 35;
  b.spawn(0, -4.8, "donut", true); // inside donut ring even after h1 lunge
  advance(b, .05);
  const cast = b.enemies[0].cast;
  assert.ok(cast, "elite bell must start casting");
  advance(b, Math.max(0, cast.remaining - .15));
  tap(b, { heavy: true }, .22);
  assert.equal(b.hitsTaken, 1);
  assert.equal(b.down, 0, "Oni super armor must prevent knockdown even from heavy bell");
  assert.equal(b.hitstun, 0, "Oni super armor must prevent hitstun");
  assert.ok(b.hp > 140 - 36, "super armor must mitigate elite bell damage");
});
