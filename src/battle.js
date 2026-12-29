import { arrivals, DEFAULT_HERO, DUEL_DELAY, GOAL, heroId, REFILL, summarize, wave } from "./rules.js";
import { getHero, getMove, HEROES, nextComboHints, resolveCombo, WIDE } from "./heroes.js";

export const arts = HEROES[DEFAULT_HERO].arts;

// The reticle and the hit test use the same frozen origin, direction and dimensions.
const patterns = {
  circle: { range: 1.55, radius: 2.45, delay: .88, damage: 13, tint: 0xffffff },
  fan:    { range: 4, radius: 5.8, cos: .67, delay: 1, damage: 17, tint: 0xff8ac8 },
  line:   { range: 9, radius: 12, width: 1.18, delay: .96, damage: 15, tint: 0x97aeff },
  donut:  { range: 5, radius: 6.6, hole: 2.4, delay: 1.14, damage: 22, tint: 0xffc259 },
};
const order = ["circle", "fan", "circle", "line", "circle", "donut", "circle", "fan"];
const bossAttacks = ["fan", "circle", "donut"], eliteAttacks = ["donut", "circle"];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const shotRadius = e => e.heavy ? 1.04 : .77;

// Where a bell stands, seen from a spot looking along `angle`.
function bearing({ x, z, angle }, e) {
  const dx = e.x - x, dz = e.z - z, s = Math.sin(angle), c = Math.cos(angle);
  return { ahead: dx * s + dz * c, aside: Math.abs(dx * c - dz * s), far: Math.hypot(dx, dz) };
}
// A bell overlapping the body has no meaningful direction.
function before(from, e, arc = WIDE) {
  const { ahead, far } = bearing(from, e);
  return far <= .6 || ahead >= arc * far;
}

function inside(cast, p) {
  const x = p.x - cast.x, z = p.z - cast.z;
  const forward = x * Math.sin(cast.angle) + z * Math.cos(cast.angle);
  if (cast.width) return forward >= 0 && forward <= cast.radius &&
    Math.abs(x * Math.cos(cast.angle) - z * Math.sin(cast.angle)) <= cast.width;
  const d = Math.hypot(x, z);
  return d <= cast.radius && d >= (cast.hole || 0) && (!cast.cos || forward >= cast.cos * d);
}

function confine(object, radius) {
  const d = Math.hypot(object.x, object.z);
  if (d > radius) {
    object.x *= radius / d;
    object.z *= radius / d;
  }
}

export class Battle {
  x = 0; y = 0; z = 0; vy = 0; facing = Math.PI;
  heroId = DEFAULT_HERO; hero = HEROES[DEFAULT_HERO];
  maxHp = 100; hp = 100; hitsTaken = 0; energy = 0; cooldown = 0; invincible = 0;
  sprint = 0; dashWait = 0; freeze = 0; slow = 0; boost = 0;
  stride = 0; running = 0; brace = 0; step = 0; chain = 0;
  comboRoute = ""; comboTimer = 0; lastMoveTitle = ""; lastMoveTimer = 0;
  attackQueue = []; dashBuffer = 0; jumpBuffer = 0;
  move = null; elapsed = 0; active = 0; ms = 0;
  enemies = []; shots = []; kills = []; events = [];
  stats = summarize([]);
  serial = 0; next = 1000; wave = 1; castWait = 4.15;
  recoil = 0; recoilDur = .24; knockDist = .4; hitstun = 0; down = 0; downDur = 0; downResist = 0; knockdowns = 0;
  enemyTime = 0; echo = null;
  aim = Math.PI; aiming = false; target = null; danger = Infinity;

  constructor(selectedHero = DEFAULT_HERO) {
    const id = heroId(selectedHero) ?? DEFAULT_HERO;
    this.heroId = id;
    this.hero = getHero(id);
    this.maxHp = this.hero.maxHp;
    this.hp = this.maxHp;
    for (const [x, z] of [[0, -4], [-1.5, -4.3], [1.6, -4.2], [-4, -2], [5, 1], [3, 7], [-7, 5], [1, -10]]) {
      this.spawn(x, z);
    }
  }

  get stance() { return { x: this.x, z: this.z, angle: this.facing }; }
  get cleared() { return this.kills.length === GOAL; }
  record() { return { ms: this.ms, kills: this.kills, hero: this.heroId }; }
  hints() { return nextComboHints(this.hero, this.comboTimer > 0 ? this.comboRoute : "", this.energy); }

  spawn(x, z, kind = order[this.serial % order.length], heavy = false, drop = 0) {
    const id = ++this.serial;
    const speed = Math.min(6.3, 1.8 + this.wave * .33 + id % 5 * .15);
    const tier = Math.max(this.wave, 1 + Math.floor(this.kills.length / 27));
    const hp = id === GOAL ? 1040 : heavy ? 460 : tier === 1 ? 42 : 106 + (Math.min(6, tier) - 2) * 18;
    this.enemies.push({
      x, z, id, kind, tint: patterns[kind].tint, heavy, drop, hp, max: hp, speed, vx: 0, vz: 0,
      cycle: 0, guard: heavy ? Math.ceil(hp * .94) : 0,
      angle: Math.atan2(this.x - x, this.z - z), stun: 0, cast: null, impact: null, wait: 0,
    });
  }

  replenish() {
    if (this.serial === GOAL) return;
    if (this.kills.length === GOAL - 1) {
      if (this.ms - this.kills.at(-1) < DUEL_DELAY) return;
      const angle = Math.atan2(-this.x, -this.z);
      this.spawn(this.x + Math.sin(angle) * 5, this.z + Math.cos(angle) * 5, "fan", true, .4);
      this.events.push({ type: "wave", id: this.serial });
      return;
    }
    while (this.ms >= this.next) {
      const count = arrivals(this.next, this.kills.length, this.enemies.length);
      this.next += REFILL;
      for (let i = 0; i < count; i++) {
        const group = Math.floor(this.serial / 5) * 2.39996;
        const a = this.serial * 2.39996;
        const radius = 5.5 + this.serial % 3 * .9;
        const spot = {
          x: this.x + Math.sin(group) * radius + Math.sin(a) * 1.5,
          z: this.z + Math.cos(group) * radius + Math.cos(a) * 1.5,
        };
        confine(spot, 15);
        const heavy = (this.serial + 1) % 36 === 0;
        this.spawn(spot.x, spot.z, heavy ? "donut" : undefined, heavy, .4);
        if (heavy) this.events.push({ type: "wave", id: this.serial });
      }
    }
  }

  // The aim never bends toward a bell; `target` only tells the reticle what the straight line meets first.
  aimAt(angle) {
    this.aim = angle;
    this.target = null;
    let nearest = this.hero.moves.shot.reach;
    for (const e of this.enemies) {
      const { ahead, aside } = bearing({ x: this.x, z: this.z, angle }, e);
      if (!e.drop && ahead > 0 && ahead < nearest && aside < shotRadius(e)) {
        nearest = ahead;
        this.target = e;
      }
    }
  }

  // Every attack leaves along the current facing. Only the length of the step depends on what stands ahead.
  attack(name, nextRoute = null) {
    const def = getMove(this.hero, name);
    if (!def) return;
    let step = def.lunge ?? (def.cost || name === "shot" ? 0 : .95 + .65 * this.running);
    const from = this.stance;
    if (step > 0 && !def.cost) for (const e of this.enemies) {
      const { ahead, aside } = bearing(from, e);
      if (!e.drop && ahead > 0 && aside < .8) step = Math.min(step, Math.max(0, ahead - 1.55));
    }
    const move = {
      name,
      age: 0,
      step,
      hitIndex: 0,
      hitsCount: def.hits || 1,
      ...def,
      heroId: this.heroId,
    };
    this.move = move;
    if (nextRoute !== null) {
      this.comboRoute = nextRoute;
      this.comboTimer = nextRoute ? Math.max(.95, move.duration + .55) : 0;
    }
    if (name === "l1") this.step = 0;
    else if (name === "l2") this.step = 1;
    else if (name === "l3") this.step = 2;
    else this.step = 2;
    this.lastMoveTitle = def.title || "";
    this.lastMoveTimer = Math.max(.9, move.duration + .35);
    if (move.cost) {
      this.energy = Math.max(0, this.energy - move.cost);
      this.invincible = Math.max(this.invincible, move.duration + .18);
    } else if (this.boost && move.damage) {
      move.damage = Math.round(move.damage * this.hero.boostMult);
    }
    this.events.push({ type: "start", name, title: move.title, isArt: !!move.cost, heroId: this.heroId });
  }

  triggerCombo(btn) {
    const route = this.comboTimer > 0 ? this.comboRoute : "";
    const resolved = resolveCombo(this.hero, route, btn, this.energy);
    if (!resolved) return false;
    this.attack(resolved.move, resolved.nextRoute);
    return true;
  }

  queueAttack(kind, aimAngle = null) {
    // Keep up to 3 buffered inputs in strict FIFO order (supports full 3-hit chords like H-H-L even during dodge).
    const m = this.move;
    const rate = this.boost && m && !m.cost ? this.hero.boostAtkSpeed : 1;
    const toCancel = m && !m.cost ? Math.max(0, ((m.cancelAt ?? m.duration) - m.age) / rate) : this.sprint;
    const ttl = Math.min(.72, Math.max(.34, toCancel + .20));
    if (this.attackQueue.length >= 3) this.attackQueue.shift();
    this.attackQueue.push({ kind, ttl, aim: aimAngle });
  }

  spawnProjectiles(originAngle, spec, move) {
    const count = spec.count || 1;
    const spread = spec.spread || 0;
    const splash = spec.splash || 0;
    const speed = spec.speed || 28;
    const reach = spec.reach || 24;
    const dmg = Math.round((spec.damage ?? move.damage) * (this.boost && !move.cost ? this.hero.boostMult : 1));
    // Sub-projectiles never re-award the parent finisher's energyBonus.
    const projMove = { ...move, damage: dmg, reach, shotSplash: splash, energyBonus: 0, isProjectile: true };
    for (let i = 0; i < count; i++) {
      const offset = spec.fullRing
        ? i * (Math.PI * 2 / count)
        : (i - (count - 1) / 2) * spread;
      const angle = originAngle + offset;
      this.shots.push({
        x: this.x,
        z: this.z,
        from: spec.fullRing ? null : { x: this.x, z: this.z, angle: originAngle },
        arc: move.arc,
        angle,
        left: reach,
        speed,
        splash,
        move: projMove,
        heroId: this.heroId,
      });
    }
  }

  hit(move, hits, finalHit = true) {
    const hitsPerMove = move.hitsCount || 1;
    for (const e of hits) {
      const d = distance(e, this) || .001;
      const basePush = move.push ?? (move.damage >= 100 ? 12 : 2.5);
      const push = finalHit ? basePush : basePush * .22;
      // One opening per committed strike, shared by every projectile and echo.
      const power = e.exposed ? (move.cost || move.sfx === "wide" ? 2.4 : 1.8) : .26;
      e.damage = e.heavy ? Math.min(Math.round(move.damage * power), Math.max(0, e.hp - e.guard)) : move.damage;
      e.hp -= e.damage;
      if (!e.heavy) {
        if (move.pull && d > 1.85) {
          const pullStrength = Math.min(d - 1.5, move.pull);
          e.vx = (this.x - e.x) / d * pullStrength * 3.1;
          e.vz = (this.z - e.z) / d * pullStrength * 3.1;
        } else {
          e.vx = (e.x - this.x) / d * push;
          e.vz = (e.z - this.z) / d * push;
        }
        e.stun = move.launch ? .42 : .27;
        e.launched = !!move.launch;
        e.cast = null;
        e.impact = null;
      }
      if (e.hp <= 0) this.kills.push(this.ms);
    }
    if (hits.length) {
      const effectiveHits = hits.filter(e => e.damage > 0);
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.stats = summarize(this.kills);
      if (!move.cost && effectiveHits.length) {
        const hitGain = (move.isProjectile ? 4.5 : 7.5 / Math.sqrt(hitsPerMove)) * effectiveHits.length;
        const bonus = finalHit ? (move.energyBonus || 0) + (move.isProjectile ? 0 : 2) : 1;
        this.energy = Math.min(100, Math.round(this.energy + (hitGain + bonus) * this.hero.energyGain));
      }
      if (move.name !== "ult" && effectiveHits.length) {
        const stop = move.hitstop ?? (move.name === "shot" ? .02 : .045);
        const scaled = finalHit ? stop : stop * .55;
        this.freeze = Math.max(this.freeze, scaled + (effectiveHits.some(e => e.hp <= 0) ? .02 : 0));
      }
    }
    this.events.push({ type: "slash", hits, move, finalHit, heroId: this.heroId });
  }

  strike(m, hitIdx = 0) {
    const finalHit = hitIdx >= (m.hitsCount || 1) - 1;
    if (m.name === "heal") {
      this.hp = Math.min(this.maxHp, this.hp + (m.heal || 35));
      this.boost = this.hero.boostDuration;
      this.events.push({ type: "heal", heroId: this.heroId });
      return;
    }
    if (m.name === "shot") {
      const bonusSplash = this.heroId === "miko" && this.boost ? .9 : 0;
      this.spawnProjectiles(this.facing, {
        count: m.shotCount || 1,
        spread: m.shotSpread || 0,
        reach: m.reach,
        speed: m.shotSpeed || 28,
        damage: m.damage / (this.boost ? this.hero.boostMult : 1),
        splash: (m.shotSplash || 0) + bonusSplash,
      }, m);
      this.events.push({ type: "shot", heroId: this.heroId });
      return;
    }
    if (m.name === "ult") {
      if (m.heal) this.hp = Math.min(this.maxHp, this.hp + m.heal);
      this.echo = { x: this.x, z: this.z, move: m, struck: new Set(), radius: 0, last: this.serial, speed: m.waveSpeed || 40 };
      this.events.push({ type: "echo", heroId: this.heroId });
      return;
    }
    if (m.fanShots && hitIdx === 0) {
      this.spawnProjectiles(this.facing, m.fanShots, m);
      this.events.push({ type: "shot", heroId: this.heroId });
    }
    const from = this.stance;
    if (!m.width) m.sweep = from;
    const hits = this.enemies.filter(e => {
      if (e.drop || (m.arc !== -1 && !before(from, e, m.arc))) return false;
      const { ahead, aside, far } = bearing(from, e);
      return m.width ? ahead <= m.reach && aside <= m.width : far <= m.reach + (e.heavy ? .6 : 0);
    });
    // For the blade's stretch only.
    if (hits.length && !m.width) m.contact = Math.min(...hits.map(e => distance(e, this)));
    this.hit(m, hits, finalHit);
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], step = Math.min(s.left, dt * (s.speed || 28));
      const allowed = e => !e.drop && (!s.from || before(s.from, e, s.arc));
      // Test the whole stretch flown this tick, so a bell touching the thrower is not skipped.
      const target = this.enemies.find(e => {
        const { ahead, aside } = bearing(s, e);
        return allowed(e) && Math.hypot(Math.max(0, -ahead, ahead - step), aside) < shotRadius(e);
      });
      s.x += Math.sin(s.angle) * step;
      s.z += Math.cos(s.angle) * step;
      s.left -= step;
      if (target) {
        if (s.splash > 0) {
          const splashed = this.enemies.filter(e => allowed(e) && distance(e, s) <= s.splash + (e.heavy ? .5 : 0));
          this.events.push({ type: "splash", x: s.x, z: s.z, radius: s.splash, heroId: this.heroId });
          this.hit(s.move, splashed.length ? splashed : [target], true);
        } else {
          this.hit(s.move, [target], true);
        }
      }
      if (target || !s.left) this.shots.splice(i, 1);
    }
  }

  tryConsumeBuffer(input, amount, direction) {
    // Action lock during hitstun or knockdown, with an active wake-up roll option during the final 0.24s of get-up.
    if (this.down > 0) {
      if (this.down <= .24 && this.dashBuffer > 0 && !this.dashWait) {
        this.dashBuffer = 0;
        this.down = 0;
        this.downDur = 0;
        this.kneel = false;
        this.recoil = 0;
        // Read raw directional input directly since regular movement is locked while downed.
        const rx = input.x || 0, rz = input.z || 0;
        if (rx || rz) this.facing = Math.atan2(rx, rz);
        this.invincible = Math.max(this.invincible, .55);
        this.sprint = .2;
        this.dashWait = this.hero.dashWait;
        this.events.push({ type: "wakeup", roll: true, heroId: this.heroId });
        this.events.push({ type: "dash", heroId: this.heroId });
        return true;
      }
      return false;
    }
    if (this.hitstun > 0) {
      // Allow emergency high-gauge Arts (beam/heal/ult) to reverse out of light hitstun, never basic swings.
      const queued = this.attackQueue[0];
      if (queued && (queued.kind === "L" || queued.kind === "H")) {
        const route = this.comboTimer > 0 ? this.comboRoute : "";
        const preview = resolveCombo(this.hero, route, queued.kind, this.energy);
        if (preview?.isArt) {
          this.attackQueue.shift();
          this.hitstun = 0;
          this.recoil = 0;
          this.facing = queued.aim ?? direction;
          this.triggerCombo(queued.kind);
          return true;
        }
      }
      return false;
    }

    // Dodge lives in its own buffer so a cooldown-blocked dash never blocks or discards attacks.
    if (this.dashBuffer > 0 && !this.dashWait && !this.move?.cost) {
      this.dashBuffer = 0;
      const perfect = this.enemies.some(e => e.cast?.remaining <= .2 && inside(e.cast, this)) && !this.invincible && this.y < .72;
      if (perfect) {
        this.energy = Math.min(100, Math.round(this.energy + 24 * this.hero.energyGain));
        this.slow = .5;
        this.events.push({ type: "perfect", heroId: this.heroId });
      }
      // Dodge offset: keep combo chain alive through a dodge!
      if (this.comboRoute) this.comboTimer = Math.max(this.comboTimer, perfect ? 1.2 : .8);
      this.move = null;
      this.facing = amount ? direction : this.facing;
      this.invincible = .36;
      this.sprint = .2;
      this.dashWait = this.hero.dashWait;
      this.events.push({ type: "dash", heroId: this.heroId });
      return true;
    }

    if (this.sprint) return false;

    const m = this.move;
    const queued = this.attackQueue[0];
    if (queued) {
      const kind = queued.kind;
      const route = this.comboTimer > 0 ? this.comboRoute : "";
      const preview = (kind === "L" || kind === "H") ? resolveCombo(this.hero, route, kind, this.energy) : null;
      const artEarlyCancel = preview?.isArt && m && !m.cost && m.age >= m.windup + .02;
      const canCancel = !m || (!m.cost && m.age >= (m.cancelAt ?? m.duration)) || artEarlyCancel;
      if (canCancel) {
        this.attackQueue.shift();
        this.facing = queued.aim ?? direction;
        if (kind === "shot") this.attack("shot");
        else this.triggerCombo(kind);
        // Refresh any chained follow-up queued behind this move so rapid 3-hit chords (e.g. H-H-L) never expire mid-windup.
        if (this.attackQueue.length && this.move && !this.move.cost) {
          const rate = this.boost ? this.hero.boostAtkSpeed : 1;
          const nextWait = ((this.move.cancelAt ?? this.move.duration) / rate) + .22;
          this.attackQueue[0].ttl = Math.max(this.attackQueue[0].ttl, Math.min(.75, nextWait));
        }
        return true;
      }
    }

    // Smooth hold-to-chain for light attacks (never overrides a queued heavy or fires while aiming).
    if ((input.lightHold || input.attack) && !input.aiming && !this.attackQueue.length) {
      const canAutoChain = !m || (!m.cost && (m.name === "l1" || m.name === "l2") && m.age >= (m.cancelAt ?? m.duration));
      if (canAutoChain) {
        this.facing = direction;
        this.triggerCombo("L");
        return true;
      }
    }
    return false;
  }

  update(dt, input, realTime = dt) {
    if (!this.hp || this.cleared) return;
    this.active += realTime;
    this.ms = Math.floor(this.active * 1000);
    this.wave = wave(this.ms);
    this.replenish();

    if (input.aiming) this.aimAt(input.aim);
    // Always capture fresh edge inputs even during hitstop (order-preserving FIFO + independent dash/jump).
    if (input.dash) this.dashBuffer = .24;
    if (input.jump) this.jumpBuffer = .24;
    if (input.heavy) this.queueAttack("H");
    if (input.light) this.queueAttack("L");
    // A long press carries the camera angle of its release; a tap follows the body.
    if (input.shot) this.queueAttack("shot", input.shotAim);

    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.slow = Math.max(0, this.slow - dt);
    this.elapsed += dt;

    // Only decay the head of the queue (and pause decay during active sprint) so chained chords stay intact.
    if (this.attackQueue.length && !this.sprint) {
      this.attackQueue[0].ttl -= dt;
      if (this.attackQueue[0].ttl <= 0) this.attackQueue.shift();
    }
    const wasDown = this.down > 0;
    for (const key of ["invincible", "cooldown", "sprint", "dashWait", "dashBuffer", "jumpBuffer", "chain", "castWait", "boost", "brace", "comboTimer", "lastMoveTimer", "hitstun", "down", "downResist"]) {
      this[key] = Math.max(0, this[key] - dt);
    }
    if (wasDown && !this.down) {
      this.downDur = 0;
      this.kneel = false;
      this.events.push({ type: "wakeup", roll: false, heroId: this.heroId });
    }
    if (!this.comboTimer && !this.move) this.comboRoute = "";

    const locked = this.down > 0 || this.hitstun > 0;
    const x = locked ? 0 : (input.x || 0), z = locked ? 0 : (input.z || 0), amount = Math.min(1, Math.hypot(x, z));
    const direction = amount ? Math.atan2(x, z) : this.facing;
    const reverse = !locked && !this.y && this.running > .65 && !this.move && !this.sprint && Math.cos(direction - this.facing) < -.65;
    this.aiming = !locked && !!input.aiming;

    this.tryConsumeBuffer(input, amount, direction);

    // Jump can cancel recovery or normal swings cleanly (not while stunned or knocked down).
    if (!locked && this.jumpBuffer > 0 && !this.y && !this.sprint && !this.move?.cost) {
      this.jumpBuffer = 0;
      this.vy = 8.7;
      this.events.push({ type: "jump" });
    }

    // Early move-cancel during attack follow-through for crisp responsiveness.
    if (!locked && this.move && !this.move.cost && amount > .2 && this.move.age >= (this.move.moveCancelAt ?? this.move.duration)) {
      this.move = null;
    }
    if (!locked && !this.move && !this.sprint) {
      this.facing = input.aiming ? this.aim : direction;
    }

    const airborne = this.y > 0;
    this.vy -= 24 * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if (!this.y && (airborne || reverse)) {
      if (this.down > 0 && airborne) {
        this.events.push({ type: "slam", x: this.x, z: this.z, heroId: this.heroId });
      } else {
        this.brace = .14;
        this.events.push({ type: "brake", landed: airborne, x: this.x, z: this.z });
      }
    }
    if (!this.y) this.vy = 0;

    const m = this.move;
    const speedMult = this.boost ? this.hero.boostSpeed : 1;
    let speed = amount * (m || input.aiming ? this.hero.moveSpeed * .44 : this.hero.moveSpeed) * speedMult;
    let angle = direction;
    if (this.sprint) { speed = this.hero.dashSpeed; angle = this.facing; }
    if (m) {
      const atkRate = this.boost && !m.cost ? this.hero.boostAtkSpeed : 1;
      if (m.cost && m.name !== "heal" && !m.lunge) speed = 0;
      if (m.age < m.windup && m.step) {
        speed = (m.step / m.windup) * Math.min(1, (m.windup - m.age) / (dt * atkRate));
        angle = this.facing;
      } else if (m.cost && m.lunge && m.age >= m.windup && m.age < m.windup + .14) {
        speed = m.lunge / .14;
        angle = this.facing;
      }
      const before = m.age;
      m.age += dt * atkRate;
      const totalHits = m.hitsCount || 1;
      const interval = m.hitInterval || .075;
      while (m.hitIndex < totalHits) {
        const triggerAt = m.windup + m.hitIndex * interval;
        if (before < triggerAt && m.age >= triggerAt) {
          const idx = m.hitIndex++;
          this.strike(m, idx);
        } else {
          break;
        }
      }
      if (m.age >= m.duration) this.move = null;
    }

    const prevX = this.x, prevZ = this.z;
    this.x += Math.sin(angle) * speed * dt;
    this.z += Math.cos(angle) * speed * dt;
    if (this.recoil > 0) {
      const step = Math.min(dt, this.recoil);
      const dur = this.recoilDur || .25;
      const dist = this.knockDist || .4;
      const push = dist * ((this.recoil / dur) ** 2 - ((this.recoil - step) / dur) ** 2);
      this.x += Math.sin(this.away) * push;
      this.z += Math.cos(this.away) * push;
      this.recoil -= step;
    }
    confine(this, 14);
    const travel = Math.hypot(prevX - this.x, prevZ - this.z);
    if (!this.sprint && !this.recoil && !this.down && !this.hitstun) this.stride += travel * 2.3;
    const runTarget = (this.recoil || this.down || this.hitstun) ? 0 : Math.min(1, travel / (dt * 5));
    this.running += (runTarget - this.running) * Math.min(1, dt * 19);

    this.updateShots(dt);
    if (this.echo) {
      const echoWave = this.echo;
      echoWave.radius += dt * (echoWave.speed || 40);
      const hits = this.enemies.filter(e => !e.drop && e.id <= echoWave.last &&
        !echoWave.struck.has(e.id) && distance(e, echoWave) <= echoWave.radius);
      for (const e of hits) echoWave.struck.add(e.id);
      if (hits.length) this.hit(echoWave.move, hits, true);
      if (echoWave.radius >= echoWave.move.reach) this.echo = null;
    }
    if (!this.cleared) this.updateEnemies(this.slow ? dt * .2 : dt);
  }

  updateEnemies(dt) {
    this.enemyTime += dt;
    let casting = 0, unseen = null;
    for (const e of this.enemies) if (e.cast) {
      casting++;
      if (e.offscreen && (!unseen || e.cast.remaining < unseen.remaining)) unseen = e.cast;
    }
    this.danger = Infinity;
    for (const e of this.enemies) {
      if (e.drop) {
        e.drop = Math.max(0, e.drop - dt);
        if (!e.drop) {
          e.wait = .5;
          this.events.push({ type: "land", bell: e });
        }
        continue;
      }
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-5 * dt);
      e.vz *= Math.exp(-5 * dt);
      e.stun = Math.max(0, e.stun - dt);
      if (!e.stun) e.launched = false;
      e.wait = Math.max(0, e.wait - dt);
      if (e.stun) continue;
      if (e.impact) {
        const c = e.impact;
        c.age += dt;
        if (c.kind === "line") {
          const travel = (c.radius + .5) * Math.min(1, c.age / .15) - .5;
          e.x = c.x + Math.sin(c.angle) * travel;
          e.z = c.z + Math.cos(c.angle) * travel;
        }
        if (c.age >= .35) e.impact = null;
        continue;
      }
      const d = distance(e, this);
      const boss = e.id === GOAL;
      const pattern = patterns[e.kind];
      if (e.cast) {
        const cast = e.cast;
        if (e.offscreen && unseen !== cast) continue;
        cast.remaining -= dt;
        if (cast.remaining <= 0) {
          e.cast = null;
          e.impact = { ...cast, age: 0 };
          const hit = this.hp > 0 && inside(cast, this) && !this.invincible && this.y < .72;
          if (e.heavy) {
            e.cycle++;
            e.exposed = true;
            const opening = boss ? (hit ? .25 : .4) : (hit ? .36 : .74);
            e.guard = Math.max(0, e.hp - Math.round(e.max * opening));
          }
          e.wait = e.heavy ? 1.19 : cast.kind === "circle" ? .8 : 1.26;
          this.events.push({ type: "impact", cast });
          if (hit) {
            const raw = e.heavy ? (boss ? 54 : 36) : cast.damage + Math.min(9, this.wave - 1);
            const armored = !!(this.move?.armor || (this.boost && this.hero.boostArmor));
            const damage = armored ? Math.round(raw * .65) : raw;
            this.hitsTaken++;
            this.hp = Math.max(0, this.hp - damage);
            const away = Math.atan2(this.x - cast.x, this.z - cast.z);
            const heavyThreshold = e.heavy || damage >= 22 || damage >= this.maxHp * .25;
            const knockdown = !armored && this.hp > 0 && heavyThreshold && this.downResist <= 0;
            if (this.hp <= 0) {
              this.move = null;
              this.comboRoute = "";
              this.comboTimer = 0;
              this.attackQueue.length = 0;
              this.sprint = 0;
              this.away = away;
              this.kneel = true;
              this.down = 1.2;
              this.downDur = 1.2;
              this.hitstun = 0;
              this.invincible = 1.5;
              this.recoil = .42;
              this.recoilDur = .42;
              this.knockDist = e.heavy ? 3.8 : 2.6;
              this.vy = 3.8;
              this.freeze = Math.max(this.freeze, .10);
              this.events.push({ type: "hurt", damage, armored, knockdown: true, fatal: true, heavy: e.heavy, heroId: this.heroId });
            } else if (knockdown) {
              const dur = e.heavy ? .82 : .70;
              this.move = null;
              this.comboRoute = "";
              this.comboTimer = 0;
              this.attackQueue.length = 0;
              this.sprint = 0;
              this.away = away;
              this.kneel = true;
              this.down = dur;
              this.downDur = dur;
              this.downResist = dur + 3.2;
              this.hitstun = 0;
              this.recoil = .34;
              this.recoilDur = .34;
              this.knockDist = e.heavy ? 2.8 : 2.2;
              this.vy = e.heavy ? 4.0 : 3.4;
              this.invincible = dur + .65;
              this.castWait = Math.max(this.castWait, .55);
              if (e.heavy) e.wait = Math.max(e.wait, dur + .65);
              this.freeze = Math.max(this.freeze, .055);
              this.knockdowns++;
              this.events.push({ type: "hurt", damage, armored: false, knockdown: true, heavy: e.heavy, heroId: this.heroId });
            } else if (!armored) {
              const heavyStagger = heavyThreshold && this.downResist > 0;
              if (this.move && !this.move.cost && (heavyStagger || this.move.arc !== -1)) this.move = null;
              if (heavyStagger) { this.comboRoute = ""; this.comboTimer = 0; }
              else if (this.comboRoute) this.comboTimer = Math.max(this.comboTimer, .55);
              this.attackQueue.length = 0;
              this.away = away;
              this.kneel = false;
              this.hitstun = heavyStagger ? .22 : .16;
              this.recoil = heavyStagger ? .28 : .24;
              this.recoilDur = this.recoil;
              this.knockDist = heavyStagger ? 2.0 : 1.35;
              this.invincible = heavyStagger ? 1.18 : .92;
              if (e.heavy) e.wait = Math.max(e.wait, 1.45);
              this.freeze = Math.max(this.freeze, .03);
              this.events.push({ type: "hurt", damage, armored: false, knockdown: false, heavy: e.heavy, heroId: this.heroId });
            } else {
              if (e.heavy) {
                this.away = away;
                this.recoil = .18;
                this.recoilDur = .18;
                this.knockDist = .5;
              }
              this.invincible = .78;
              this.events.push({ type: "hurt", damage, armored: true, knockdown: false, heavy: e.heavy, heroId: this.heroId });
            }
          }
        }
      } else {
        e.angle = Math.atan2(this.x - e.x, this.z - e.z);
        if (!e.heavy && pattern.hole && d < pattern.hole) {
          e.x -= Math.sin(e.angle) * e.speed * dt;
          e.z -= Math.cos(e.angle) * e.speed * dt;
        } else if (d > (e.heavy ? 9 : pattern.range) || (e.wait && d > 1.5)) {
          e.x += Math.sin(e.angle) * e.speed * dt;
          e.z += Math.cos(e.angle) * e.speed * dt;
        } else if (this.down <= .25 && !e.wait && (!this.castWait || (e.heavy && this.elapsed >= 4.15 && this.castWait < .32)) && casting < 3 && !(unseen && e.offscreen)) {
          e.vx = e.vz = 0;
          let kind = e.kind;
          if (e.heavy) {
            const attacks = boss ? bossAttacks : eliteAttacks;
            kind = d > 6 ? "line" : attacks[e.cycle % attacks.length];
            if (kind === "donut" && d < patterns.donut.hole) kind = "fan";
          }
          const cast = e.cast = { ...patterns[kind], kind, x: e.x, z: e.z, angle: e.angle };
          if (e.heavy) {
            e.exposed = false;
            e.guard = Math.max(0, e.hp - Math.round(e.max * .06));
            cast.radius = cast.kind === "line" ? 14 : cast.kind === "circle" ? 5.2 : 8;
            cast.heavy = true;
            cast.delay = boss && e.hp <= e.max / 2 ? .68 : .77;
          }
          cast.remaining = cast.delay;
          this.events.push({ type: "warning", cast, heavy: e.heavy });
          if (cast.kind === "line") {
            const dot = e.x * Math.sin(e.angle) + e.z * Math.cos(e.angle);
            const edge = Math.sqrt(Math.max(0, dot * dot + 16.5 ** 2 - e.x ** 2 - e.z ** 2)) - dot;
            e.cast.radius = Math.min(cast.radius, edge);
          }
          this.castWait = Math.max(.31, .46 - .04 * this.wave);
          casting++;
        }
      }
      if (e.cast && inside(e.cast, this)) this.danger = Math.min(this.danger, e.cast.remaining);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.drop) continue;
      for (let j = 0; j < i; j++) {
        const f = this.enemies[j], dx = f.x - e.x, dz = f.z - e.z;
        if (f.drop) continue;
        const r = e.heavy || f.heavy ? 1.46 : 1.03, dd = dx * dx + dz * dz;
        if (dd >= r * r) continue;
        const force = (r / Math.sqrt(dd || .001) - 1) * .5;
        if (!e.cast && !e.impact) { e.x -= dx * force; e.z -= dz * force; }
        if (!f.cast && !f.impact) { f.x += dx * force; f.z += dz * force; }
      }
      confine(e, 16.5);
    }
  }
}
