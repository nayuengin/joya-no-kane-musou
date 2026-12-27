import { arrivals, DUEL_DELAY, GOAL, REFILL, summarize, wave } from "./rules.js";

export const arts = {
  ult:  { title:"百八響", cost:100, duration:1.04, windup:.5, reach:36, damage:1080, arc:-1 },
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
  hp = 100; hitsTaken = 0; energy = 0; cooldown = 0; invincible = 0;
  sprint = 0; dashWait = 0; freeze = 0; slow = 0; boost = 0;
  stride = 0; running = 0; brace = 0; step = 0; chain = 0;
  move = null; elapsed = 0; active = 0; ms = 0;
  enemies = []; shots = []; kills = []; events = [];
  stats = summarize([]);
  serial = 0; next = 1000; wave = 1; castWait = 4.15;
  recoil = 0; enemyTime = 0; echo = null;
  aim = Math.PI; aiming = false; target = null; danger = Infinity;

  constructor() {
    for (const [x,z] of [[0,-4],[-1.5,-4.3],[1.6,-4.2],[-4,-2],[5,1],[3,7],[-7,5],[1,-10]]) {
      this.spawn(x,z);
    }
  }

  get cleared() { return this.kills.length === GOAL; }
  record() { return { ms: this.ms, kills: this.kills }; }

  spawn(x, z, kind = order[this.serial % order.length], heavy = false, drop = 0) {
    const id = ++this.serial;
    const speed = Math.min(6.3, 1.8 + this.wave * .33 + id % 5 * .15);
    const tier = Math.max(this.wave,1+Math.floor(this.kills.length/27));
    const hp = id===GOAL ? 460 : (tier === 1 ? 42 : 98 + (Math.min(6,tier) - 2) * 16) * (heavy ? 3 : 1);
    this.enemies.push({ x, z, id, kind, tint:patterns[kind].tint, heavy, drop, hp, max:hp, speed, vx:0, vz:0,
      angle:Math.atan2(this.x-x,this.z-z), stun:0, cast:null, impact:null, wait:0 });
  }

  replenish() {
    if (this.serial===GOAL) return;
    if (this.kills.length===GOAL-1) {
      if (this.ms-this.kills.at(-1)<DUEL_DELAY) return;
      const angle=Math.atan2(-this.x,-this.z);
      this.spawn(this.x+Math.sin(angle)*5,this.z+Math.cos(angle)*5,"fan",true,.4);
      this.events.push({type:"wave"});
      return;
    }
    while (this.ms>=this.next) {
      const count=arrivals(this.next,this.kills.length,this.enemies.length);
      this.next+=REFILL;
      for (let i=0;i<count;i++) {
        const group=Math.floor(this.serial/5)*2.39996;
        const a=this.serial*2.39996;
        const radius=5.5+this.serial%3*.9;
        const spot={x:this.x+Math.sin(group)*radius+Math.sin(a)*1.5,
          z:this.z+Math.cos(group)*radius+Math.cos(a)*1.5};
        confine(spot,15);
        const heavy=(this.serial+1)%36===0;
        this.spawn(spot.x,spot.z,heavy?"donut":undefined,heavy,.4);
        if (heavy) this.events.push({type:"wave"});
      }
    }
  }

  aimAt(angle) {
    this.aim=angle;
    this.target=null;
    let best=.93;
    for (const e of this.enemies) {
      if(e.drop) continue;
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
    let step=0;
    if (name==="beam" || name==="shot") this.facing=this.aim;
    else if (!move.cost) {
      let closest = move.reach + 1;
      for (const e of this.enemies) {
        if(e.drop) continue;
        const d = distance(this,e);
        if (d < closest) {
          this.facing = Math.atan2(e.x - this.x, e.z - this.z);
          closest = d;
        }
      }
      if(closest<move.reach+1 && closest<=4.5) step=Math.max(0,closest-1.72);
    }
    this.move = { name, age:0, step, ...move };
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
      // The last bell braces through hits, then exposes its core as it swings.
      e.damage=e.id===GOAL && move.name!=="ult"
        ? (e.exposed ? move.damage*2 : Math.min(88,move.damage)) : move.damage;
      e.hp-=e.damage;
      if(e.id!==GOAL){
        e.vx=(e.x-this.x)/d*push;
        e.vz=(e.z-this.z)/d*push;
        e.stun=.27;
        e.cast=null;
        e.impact=null;
      }
      if (e.hp<=0) this.kills.push(this.ms);
    }
    if (hits.length) {
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.stats = summarize(this.kills);
      if (!move.cost) this.energy = Math.min(100, this.energy + hits.length * 8 + 2);
      if (move.name!=="ult") {
        const stop=move.name==="shot"?.02:move.name==="one"||move.name==="two"?.042:.087;
        this.freeze=Math.max(this.freeze,stop+(hits.some(e=>e.hp<=0)?.024:0));
      }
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
      this.shots.push({x:this.x-.4*Math.cos(this.facing),z:this.z+.4*Math.sin(this.facing),
        angle:this.facing,left:m.reach,move:m});
      this.events.push({type:"shot"});
      return;
    }
    if (m.name==="ult") {
      this.echo={x:this.x,z:this.z,move:m,radius:0,last:this.serial};
      this.events.push({type:"echo"});
      return;
    }
    // The blade turns toward the closest hit after testing the original arc.
    if(m.name==="one" || m.name==="two" || m.name==="three") {
      m.sweep={x:this.x,z:this.z,angle:this.facing};
    }
    const hits = this.enemies.filter(e=>{
      if(e.drop) return false;
      if (m.width) return inside({x:this.x,z:this.z,angle:this.facing,radius:m.reach,width:m.width},e);
      const dx=e.x-this.x, dz=e.z-this.z, d=distance(this,e);
      return d<=m.reach+(e.heavy?.6:0) &&
        (m.arc===-1 || d<=1.35 || dx*Math.sin(this.facing)+dz*Math.cos(this.facing)>=m.arc*d);
    });
    if (hits.length && !m.width) {
      const target=hits.reduce((a,b)=>distance(a,this)<distance(b,this)?a:b);
      this.facing=Math.atan2(target.x-this.x,target.z-this.z);
      m.contact=distance(target,this);
    }
    this.hit(m,hits);
  }

  updateShots(dt) {
    for (let i=this.shots.length-1;i>=0;i--) {
      const s=this.shots[i], step=Math.min(s.left,dt*28);
      s.x+=Math.sin(s.angle)*step;
      s.z+=Math.cos(s.angle)*step;
      s.left-=step;
      const target=this.enemies.find(e=>!e.drop && distance(e,s)<(e.heavy?1.04:.77));
      if (target) this.hit(s.move,[target]);
      if (target || !s.left) this.shots.splice(i,1);
    }
  }

  update(dt, input, realTime=dt) {
    if (!this.hp || this.cleared) return;
    this.active+=realTime;
    this.ms=Math.floor(this.active*1000);
    this.wave = wave(this.ms);
    this.replenish();
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.slow=Math.max(0,this.slow-dt);
    this.elapsed += dt;

    for (const key of ["invincible","cooldown","sprint","dashWait","chain","castWait","boost","brace"]) {
      this[key] = Math.max(0, this[key] - dt);
    }
    const x = input.x || 0, z = input.z || 0, amount = Math.min(1, Math.hypot(x,z));
    const direction = amount ? Math.atan2(x,z) : this.facing;
    const reverse=!this.y && this.running>.65 && !this.move && !this.sprint && Math.cos(direction-this.facing)<-.65;
    this.aiming=!!input.aiming;
    if (this.aiming || input.shot || input.beam) this.aimAt(input.aim ?? this.facing);
    if (input.dash && !this.dashWait && !this.move?.cost) {
      if (this.enemies.some(e=>e.cast?.remaining<=.2 && inside(e.cast,this)) && !this.invincible && this.y<.72) {
        this.energy=Math.min(100,this.energy+24);
        this.slow=.5;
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
    const airborne=this.y>0;
    this.vy -= 24 * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if(!this.y && (airborne || reverse)) {
      this.brace=.14;
      this.events.push({type:"brake",x:this.x,z:this.z});
    }
    if (!this.y) this.vy = 0;

    const m = this.move;
    let speed = amount * (m || input.aiming ? 2.8 : 6.6);
    let angle = direction;
    if (this.sprint) { speed = 21; angle = this.facing; }
    if (m) {
      if (m.cost && m.name!=="heal") speed=0;
      if (m.age < m.windup && (m.step || m.reach < 5)) {
        speed = m.step ? m.step/m.windup*Math.min(1,(m.windup-m.age)/dt) : 4.6;
        angle = this.facing;
      }
      const before = m.age;
      m.age += dt;
      if (before < m.windup && m.age >= m.windup) this.strike(m);
      if (m.age >= m.duration) this.move = null;
    }
    const prevX = this.x, prevZ = this.z;
    this.x += Math.sin(angle) * speed * dt;
    this.z += Math.cos(angle) * speed * dt;
    if (this.recoil) {
      const step=Math.min(dt,this.recoil);
      const push=.4*((this.recoil/.25)**2-((this.recoil-step)/.25)**2);
      this.x+=Math.sin(this.away)*push;
      this.z+=Math.cos(this.away)*push;
      this.recoil-=step;
    }
    confine(this,14);
    const travel = Math.hypot(prevX - this.x, prevZ - this.z);
    if (!this.sprint) this.stride += travel * 2.3;
    this.running += (Math.min(1,travel / (dt * 5)) - this.running) * Math.min(1, dt * 19);

    this.updateShots(dt);
    if (this.echo) {
      const wave=this.echo;
      wave.radius+=dt*40;
      const hits=this.enemies.filter(e=>!e.drop && e.id<=wave.last && distance(e,wave)<=wave.radius);
      if (hits.length) this.hit(wave.move,hits);
      if (wave.radius>=wave.move.reach) this.echo=null;
    }
    if (!this.cleared) this.updateEnemies(this.slow?dt*.2:dt);
  }

  updateEnemies(dt) {
    this.enemyTime+=dt;
    let casting=0, unseen=null;
    for (const e of this.enemies) if(e.cast) {
      casting++;
      if (e.offscreen && (!unseen || e.cast.remaining<unseen.remaining)) unseen=e.cast;
    }
    this.danger=Infinity;
    for (const e of this.enemies) {
      if(e.drop) {
        e.drop=Math.max(0,e.drop-dt);
        if(!e.drop) {
          e.wait=.5;
          this.events.push({type:"land",bell:e});
        }
        continue;
      }
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.vx *= Math.exp(-5 * dt);
      e.vz *= Math.exp(-5 * dt);
      e.stun = Math.max(0, e.stun - dt);
      e.wait = Math.max(0, e.wait - dt);
      if (e.stun) continue;
      if (e.impact) {
        const c=e.impact;
        c.age+=dt;
        if (c.kind==="line") {
          const travel=(c.radius+.5)*Math.min(1,c.age/.15)-.5;
          e.x=c.x+Math.sin(c.angle)*travel;
          e.z=c.z+Math.cos(c.angle)*travel;
        }
        if (c.age>=.35) e.impact=null;
        continue;
      }
      const d = distance(e, this);
      const pattern = patterns[e.kind];
      if (e.cast) {
        const cast=e.cast;
        // A pan can put two committed casts behind the player. Keep both footprints locked.
        if (e.offscreen && unseen!==cast) continue;
        cast.remaining-=dt;
        if (cast.remaining<=0) {
          e.cast=null;
          e.impact={...cast,age:0};
          if(e.id===GOAL) e.exposed=true;
          e.wait=e.kind==="circle"?.86:1.45;
          this.events.push({type:"impact",cast});
          if (inside(cast,this) && !this.invincible && this.y<.72) {
            const damage=e.heavy?32:pattern.damage+Math.min(9,this.wave-1);
            this.hitsTaken++;
            this.hp=Math.max(0,this.hp-damage);
            this.recoil=.25;
            this.away=Math.atan2(this.x-cast.x,this.z-cast.z);
            this.kneel=e.heavy;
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
        } else if (!e.wait && !this.castWait && casting<3 && !(unseen && e.offscreen)) {
          e.vx=e.vz=0;
          if(e.id===GOAL) e.exposed=false;
          e.cast={...pattern,kind:e.kind,x:e.x,z:e.z,angle:e.angle,remaining:pattern.delay};
          if (e.kind==="line") {
            const dot=e.x*Math.sin(e.angle)+e.z*Math.cos(e.angle);
            const edge=Math.sqrt(Math.max(0,dot*dot+16.5**2-e.x**2-e.z**2))-dot;
            e.cast.radius=Math.min(pattern.radius,edge);
          }
          this.castWait=Math.max(.32,.52-.045*this.wave);
          casting++;
        }
      }
      if (e.cast && inside(e.cast,this)) this.danger=Math.min(this.danger,e.cast.remaining);
    }

    // Resolve only overlapping neighbours. A hard cap bounds the number of pairs.
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if(e.drop) continue;
      for (let j = 0; j < i; j++) {
        const f = this.enemies[j], dx = f.x - e.x, dz = f.z - e.z;
        if(f.drop) continue;
        const r = e.heavy || f.heavy ? 1.46 : 1.03, dd = dx * dx + dz * dz;
        if (dd >= r * r) continue;
        const force = (r / Math.sqrt(dd || .001) - 1) * .5;
        if (!e.cast && !e.impact) { e.x -= dx * force; e.z -= dz * force; }
        if (!f.cast && !f.impact) { f.x += dx * force; f.z += dz * force; }
      }
      confine(e,16.5);
    }
  }
}
