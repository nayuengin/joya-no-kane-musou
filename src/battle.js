import { arrivals, GOAL, LIMIT, summarize, wave } from "./rules.js";

export const arts = {
  ult:  { title:"百八響", cost:100, duration:1.04, windup:.65, reach:36, damage:1080, arc:-1 },
  beam: { title:"天破", cost:40, duration:.76, windup:.4, reach:36, damage:420, width:2.65 },
  heal: { title:"迎春", cost:60, duration:.56, windup:.3 },
};
const moves = {
  one:   { duration:.31, windup:.095, reach:3.3, damage:42, arc:-.18 },
  two:   { duration:.33, windup:.105, reach:3.6, damage:54, arc:-.4 },
  three: { duration:.49, windup:.17, reach:4.4, damage:102, arc:-1 },
  skill: { duration:.59, windup:.26, reach:8, damage:148, arc:-1 },
  shot:  { duration:.33, windup:.105, reach:26, damage:72 },
  ...arts,
};

// The reticle and the hit test use the same frozen origin, direction and dimensions.
const patterns = {
  circle: { range:1.55, radius:2.45, delay:.88, damage:13, tint:0xffffff },
  fan:    { range:4, radius:5.8, cos:.67, delay:1, damage:17, tint:0xff8ac8 },
  line:   { range:9, radius:12, width:1.18, delay:.96, damage:15, tint:0x97aeff },
  donut:  { range:5, radius:6.6, hole:2.4, delay:1.14, damage:22, tint:0xffc259 },
};
const order = ["circle","fan","circle","line","circle","donut","circle","fan"];
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

function inside(cast, p) {
  const x=p.x-cast.x, z=p.z-cast.z;
  const forward=x*Math.sin(cast.angle)+z*Math.cos(cast.angle);
  if (cast.width) return forward>=0 && forward<=cast.radius &&
    Math.abs(x*Math.cos(cast.angle)-z*Math.sin(cast.angle))<=cast.width;
  const d=Math.hypot(x,z);
  return d<=cast.radius && d>=(cast.hole||0) && (!cast.cos || forward>=cast.cos*d);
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
  hp = 100; energy = 0; cooldown = 0; invincible = 0;
  sprint = 0; dashWait = 0; freeze = 0; slow = 0; boost = 0;
  stride = 0; running = 0; step = 0; chain = 0;
  move = null; elapsed = 0; active = 0; ms = 0;
  enemies = []; shots = []; kills = []; events = [];
  stats = summarize([]);
  serial = 0; next = 1000; wave = 1; castWait = 0;
  aim = Math.PI; aiming = false; target = null; danger = Infinity;

  constructor() {
    for (const [x,z] of [[0,-4],[-3,-5],[4,-5],[-6,-1],[7,1],[3,7],[-7,5],[1,-10]]) {
      this.spawn(x,z);
    }
  }

  get cleared() { return this.kills.length === GOAL; }
  record() { return { ms: this.ms, kills: this.kills }; }

  spawn(x, z, kind = order[this.serial % order.length], heavy = false) {
    const id = ++this.serial;
    const speed = Math.min(6.3, 1.8 + this.wave * .33 + id % 5 * .15);
    const hp = (this.wave === 1 ? 42 : 50 + (Math.min(6,this.wave) - 2) * 16) * (heavy ? 3 : 1);
    this.enemies.push({ x, z, id, kind, tint:patterns[kind].tint, heavy, hp, max:hp, speed, vx:0, vz:0,
      angle:Math.atan2(this.x-x,this.z-z), stun:0, cast:null, wait:0 });
  }

  aimAt(angle) {
    this.aim=angle;
    this.target=null;
    let best=.93;
    for (const e of this.enemies) {
      const direction=Math.atan2(e.x-this.x,e.z-this.z);
      const alignment=Math.cos(direction-angle)-distance(e,this)*.001;
      if (alignment>best && distance(e,this)<=moves.shot.reach) {
        best=alignment;
        this.aim=direction;
        this.target=e;
      }
    }
  }

  attack(name) {
    const move = moves[name];
    if (name==="beam" || name==="shot") this.facing=this.aim;
    else if (!move.cost) {
      let closest = move.reach + 1;
      for (const e of this.enemies) {
        const d = distance(this,e);
        if (d < closest) {
          this.facing = Math.atan2(e.x - this.x, e.z - this.z);
          closest = d;
        }
      }
    }
    this.move = { name, age:0, ...move };
    if (name === "skill") { this.cooldown = 6; this.invincible = .52; }
    if (move.cost) {
      this.energy-=move.cost;
      this.invincible=move.duration+.18;
    } else if (this.boost) this.move.damage*=2;
    this.events.push({ type:"start", name });
  }

  hit(move,hits) {
    for (const e of hits) {
      const d=distance(e,this)||.001, push=move.damage>=100?13:2;
      e.vx=(e.x-this.x)/d*push;
      e.vz=(e.z-this.z)/d*push;
      e.hp-=move.damage;
      e.stun=.27;
      e.cast=null;
      if (e.hp<=0) this.kills.push(this.ms);
    }
    if (hits.length) {
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.stats = summarize(this.kills);
      if (!move.cost) this.energy = Math.min(100, this.energy + hits.length * 7 + 2);
      this.freeze = move.name==="shot"?.02:move.damage >= 100 ? .087 : .042;
    }
    this.events.push({ type:"slash", hits, move });
  }

  strike(m) {
    if (m.name==="heal") {
      this.hp=Math.min(100,this.hp+35);
      this.boost=6;
      this.events.push({type:"heal"});
      return;
    }
    if (m.name==="shot") {
      this.shots.push({x:this.x,z:this.z,angle:this.facing,left:m.reach,move:m});
      this.events.push({type:"shot"});
      return;
    }
    const hits = this.enemies.filter(e=>{
      if (m.width) return inside({x:this.x,z:this.z,angle:this.facing,radius:m.reach,width:m.width},e);
      const dx=e.x-this.x, dz=e.z-this.z, d=distance(this,e);
      return d<=m.reach+(e.heavy?.6:0) &&
        (m.arc===-1 || d<=1.35 || dx*Math.sin(this.facing)+dz*Math.cos(this.facing)>=m.arc*d);
    });
    this.hit(m,hits);
  }

  updateShots(dt) {
    for (let i=this.shots.length-1;i>=0;i--) {
      const s=this.shots[i], step=Math.min(s.left,dt*28);
      s.x+=Math.sin(s.angle)*step;
      s.z+=Math.cos(s.angle)*step;
      s.left-=step;
      const target=this.enemies.find(e=>distance(e,s)<(e.heavy?1.04:.77));
      if (target) this.hit(s.move,[target]);
      if (target || !s.left) this.shots.splice(i,1);
    }
  }

  update(dt, input, realTime=dt) {
    if (!this.hp || this.cleared) return;
    this.active+=realTime;
    this.ms=Math.floor(this.active*1000);
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.slow=Math.max(0,this.slow-dt);
    this.elapsed += dt;
    this.wave = wave(this.ms);
    if (this.ms >= this.next && this.serial < GOAL) {
      const boss = this.next % 15000 === 0;
      const count = Math.min(arrivals(this.next,this.kills.length), LIMIT-this.enemies.length, GOAL-this.serial);
      for (let i = 0; i < count; i++) {
        const a = this.serial * 2.39996;
        const heavy=boss && i===0;
        this.spawn(Math.sin(a)*16,Math.cos(a)*16,heavy?"donut":undefined,heavy);
      }
      if (boss) this.events.push({ type:"wave" });
      this.next += 1000;
    }

    for (const key of ["invincible","cooldown","sprint","dashWait","chain","castWait","boost"]) {
      this[key] = Math.max(0, this[key] - dt);
    }
    const x = input.x || 0, z = input.z || 0, amount = Math.min(1, Math.hypot(x,z));
    const direction = amount ? Math.atan2(x,z) : this.facing;
    this.aiming=!!input.aiming;
    if (this.aiming || input.shot || input.beam) this.aimAt(input.aim ?? this.facing);
    if (input.dash && !this.dashWait && !this.move?.cost) {
      if (this.enemies.some(e=>e.cast?.remaining<=.2 && inside(e.cast,this)) && !this.invincible && this.y<.72) {
        this.energy=Math.min(100,this.energy+24);
        this.slow=.3;
        this.events.push({type:"perfect"});
      }
      this.move = null;
      this.facing = direction;
      this.invincible = .36;
      this.sprint = .2;
      this.dashWait = .78;
      this.events.push({ type:"dash" });
    }
    const art = input.ult && this.energy>=arts.ult.cost ? "ult" :
      input.beam && this.energy>=arts.beam.cost ? "beam" : input.heal && this.energy>=arts.heal.cost ? "heal" : null;
    const skill=input.skill && !this.cooldown;
    if (this.move && !this.move.cost && this.move.name!=="skill" && (art||skill)) this.move=null;
    if (input.jump && !this.y && !this.sprint && !this.move?.cost && !art) this.vy = 8.7;
    if (!this.move && !this.sprint) {
      this.facing = input.aiming ? this.aim : direction;
      if (art) this.attack(art);
      else if (skill) this.attack("skill");
      else if (input.shot) this.attack("shot");
      else if (input.attack && !input.aiming) {
        this.step = this.chain ? (this.step + 1) % 3 : 0;
        this.chain = .85;
        this.attack(["one","two","three"][this.step]);
      }
    }
    this.vy -= 24 * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if (!this.y) this.vy = 0;

    const m = this.move;
    let speed = amount * (m || input.aiming ? 2.8 : 6.6);
    let angle = direction;
    if (this.sprint) { speed = 21; angle = this.facing; }
    if (m) {
      if (m.cost && m.name!=="heal") speed=0;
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
    if (!this.sprint) this.stride += travel * 2.65;
    this.running += (Math.min(1,travel / (dt * 5)) - this.running) * Math.min(1, dt * 19);

    this.updateShots(dt);
    if (!this.cleared) this.updateEnemies(this.slow?dt*.5:dt);
  }

  updateEnemies(dt) {
    let casting=0;
    for (const e of this.enemies) if(e.cast) casting++;
    this.danger=Infinity;
    for (const e of this.enemies) {
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-5 * dt);
      e.vz *= Math.exp(-5 * dt);
      e.stun = Math.max(0, e.stun - dt);
      e.wait = Math.max(0, e.wait - dt);
      if (e.stun) continue;
      const d = distance(e, this);
      const pattern = patterns[e.kind];
      if (e.cast) {
        const cast=e.cast;
        cast.remaining-=dt;
        if (cast.remaining<=0) {
          e.cast=null;
          e.wait=e.kind==="circle"?.86:1.45;
          this.events.push({type:"impact",cast});
          if (inside(cast,this) && !this.invincible && this.y<.72) {
            const damage=e.heavy?32:pattern.damage+Math.min(9,this.wave-1);
            this.hp=Math.max(0,this.hp-damage);
            this.invincible=.78;
            this.events.push({type:"hurt",damage});
          }
        }
      } else {
        e.angle = Math.atan2(this.x - e.x, this.z - e.z);
        if (pattern.hole && d<pattern.hole) {
          e.x -= Math.sin(e.angle)*e.speed*dt;
          e.z -= Math.cos(e.angle)*e.speed*dt;
        } else if (d > pattern.range || (e.wait && d>1.5)) {
          e.x += Math.sin(e.angle) * e.speed * dt;
          e.z += Math.cos(e.angle) * e.speed * dt;
        } else if (!e.wait && !this.castWait && casting<3) {
          e.cast={...pattern,kind:e.kind,x:e.x,z:e.z,angle:e.angle,remaining:pattern.delay};
          this.castWait=Math.max(.32,.52-.045*this.wave);
          casting++;
        }
      }
      if (e.cast && inside(e.cast,this)) this.danger=Math.min(this.danger,e.cast.remaining);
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
