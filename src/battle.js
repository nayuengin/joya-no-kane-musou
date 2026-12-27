import { arrivals, LIMIT, summarize, wave } from "./rules.js";

const moves = {
  one:   { duration: .31, windup: .095, reach: 3.3, damage: 42, arc: -.18 },
  two:   { duration: .33, windup: .105, reach: 3.6, damage: 54, arc: -.4 },
  three: { duration: .49, windup: .17, reach: 4.4, damage: 102, arc: -1 },
  skill: { duration: .59, windup: .26, reach: 8, damage: 148, arc: -1 },
  ult:   { duration: 1.42, windup: .89, reach: 36, damage: 1080, arc: -1 },
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function confine(object, radius) {
  const d = Math.hypot(object.x, object.z);
  if (d > radius) {
    object.x *= radius / d;
    object.z *= radius / d;
  }
}

export class Battle {
  x = 0; y = 0; z = 0; vy = 0; facing = Math.PI;
  hp = 100; energy = 0; cooldown = 0; invincible = 0;
  sprint = 0; dashWait = 0; freeze = 0;
  stride = 0; running = 0; step = 0; chain = 0;
  move = null; elapsed = 0; ms = 0;
  enemies = []; kills = []; events = [];
  stats = summarize([]);
  serial = 0; next = 1000; wave = 1;

  constructor() {
    for (const [x,z] of [[0,-4],[-3,-5],[4,-5],[-6,-1],[7,1],[3,7],[-7,5],[1,-10]]) {
      this.spawn(x,z);
    }
  }

  record() { return { ms: this.ms, kills: this.kills }; }

  spawn(x, z, heavy = false) {
    const id = ++this.serial;
    const speed = Math.min(6.3, 1.8 + this.wave * .33 + id % 5 * .15);
    const hp = (this.wave === 1 ? 42 : 50 + (this.wave - 2) * 16) * (heavy ? 3 : 1);
    this.enemies.push({ x, z, id, heavy, hp, max: hp, speed, vx: 0, vz: 0,
      angle: Math.atan2(this.x - x, this.z - z), stun: 0, tell: 0, wait: 0 });
  }

  attack(name) {
    const move = moves[name];
    let closest = move.reach + 1;
    for (const e of this.enemies) {
      const d = distance(this,e);
      if (d < closest) {
        this.facing = Math.atan2(e.x - this.x, e.z - this.z);
        closest = d;
      }
    }
    this.move = { name, age: 0, ...move };
    if (name === "skill") { this.cooldown = 6; this.invincible = .52; }
    if (name === "ult") { this.energy = 0; this.invincible = 1.65; }
    this.events.push({ type: "start", name });
  }

  strike(m) {
    const hits = [];
    for (const e of this.enemies) {
      const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx,dz) || .001;
      if (d > m.reach + (e.heavy ? .6 : 0) ||
          (d > 1.35 && dx * Math.sin(this.facing) + dz * Math.cos(this.facing) < m.arc * d)) continue;
      const push = m.damage >= 100 ? 13 : 2;
      e.vx = dx / d * push;
      e.vz = dz / d * push;
      e.hp -= m.damage;
      e.stun = .27;
      e.tell = 0;
      hits.push(e);
      if (e.hp <= 0) this.kills.push(this.ms);
    }
    if (hits.length) {
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.stats = summarize(this.kills);
      if (m.name !== "ult") this.energy = Math.min(100, this.energy + hits.length * 7 + 2);
      this.freeze = m.damage >= 100 ? .087 : .042;
    }
    this.events.push({ type: "slash", hits, move: m });
  }

  update(dt, input) {
    if (this.hp === 0) return;
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.elapsed += dt;
    this.ms = Math.floor(this.elapsed * 1000);
    this.wave = wave(this.ms);
    if (this.ms >= this.next) {
      const boss = this.next % 15000 === 0;
      for (let i = 0; i < arrivals(this.next) && this.enemies.length < LIMIT; i++) {
        const a = this.serial * 2.39996;
        this.spawn(Math.sin(a) * 16, Math.cos(a) * 16, boss && i === 0);
      }
      if (boss) this.events.push({ type: "wave" });
      this.next += 1000;
    }

    for (const key of ["invincible", "cooldown", "sprint", "dashWait", "chain"]) {
      this[key] = Math.max(0, this[key] - dt);
    }
    const x = input.x || 0, z = input.z || 0, amount = Math.min(1, Math.hypot(x,z));
    const direction = amount ? Math.atan2(x,z) : this.facing;
    if (input.dash && !this.dashWait && this.move?.name !== "ult") {
      this.move = null;
      this.facing = direction;
      this.invincible = .36;
      this.sprint = .2;
      this.dashWait = .78;
      this.events.push({ type: "dash" });
    }
    if (this.move && this.move.reach < 5 &&
        ((input.ult && this.energy === 100) || (input.skill && !this.cooldown))) this.move = null;
    if (!this.move && !this.sprint) {
      this.facing = direction;
      if (input.jump && !this.y) this.vy = 8.7;
      if (input.ult && this.energy === 100) this.attack("ult");
      else if (input.skill && !this.cooldown) this.attack("skill");
      else if (input.attack) {
        this.step = this.chain ? (this.step + 1) % 3 : 0;
        this.chain = .85;
        this.attack(["one","two","three"][this.step]);
      }
    }
    this.vy -= 24 * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if (!this.y) this.vy = 0;

    const m = this.move;
    let speed = amount * (m ? 2.8 : 6.6);
    let angle = direction;
    if (this.sprint) { speed = 21; angle = this.facing; }
    if (m) {
      if (m.name === "ult") speed = 0;
      if (m.age < m.windup && m.reach < 5) { speed = 4.6; angle = this.facing; }
      const before = m.age;
      m.age += dt;
      if (before < m.windup && m.age >= m.windup) this.strike(m);
      if (m.age >= m.duration) this.move = null;
    }
    const prevX = this.x, prevZ = this.z;
    this.x += Math.sin(angle) * speed * dt;
    this.z += Math.cos(angle) * speed * dt;
    confine(this,14);
    const travel = Math.hypot(prevX - this.x, prevZ - this.z);
    this.stride += travel * 2.65;
    this.running += (Math.min(1,travel / (dt * 5)) - this.running) * Math.min(1, dt * 19);

    for (const e of this.enemies) {
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-5 * dt);
      e.vz *= Math.exp(-5 * dt);
      e.stun = Math.max(0, e.stun - dt);
      e.wait = Math.max(0, e.wait - dt);
      if (e.stun) continue;
      const d = distance(e, this) || .01;
      const reach = e.heavy ? 2.45 : 1.55;
      if (e.tell > 0) {
        e.tell = Math.max(0, e.tell - dt);
        if (!e.tell) {
          e.wait = .8;
          if (d < reach + .65 && !this.invincible && this.y < .72) {
            this.hp = Math.max(0, this.hp - (e.heavy ? 32 : 12 + Math.min(this.wave, 14)));
            this.invincible = .78;
            this.events.push({ type: "hurt" });
          }
        }
      } else {
        e.angle = Math.atan2(this.x - e.x, this.z - e.z);
        if (d > reach) {
          e.x += Math.sin(e.angle) * e.speed * dt;
          e.z += Math.cos(e.angle) * e.speed * dt;
        } else if (!e.wait) {
          e.tell = Math.max(.29, .58 - this.wave * .035);
        }
      }
    }

    // Resolve only overlapping neighbours. A hard cap bounds the number of pairs.
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      for (let j = 0; j < i; j++) {
        const f = this.enemies[j], dx = f.x - e.x, dz = f.z - e.z;
        const r = e.heavy || f.heavy ? 1.46 : 1.03, dd = dx * dx + dz * dz;
        if (dd >= r * r) continue;
        const force = (r / Math.sqrt(dd || .001) - 1) * .5;
        e.x -= dx * force; e.z -= dz * force;
        f.x += dx * force; f.z += dz * force;
      }
      confine(e,16.5);
    }
  }
}
