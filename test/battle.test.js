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

test("sword wind keeps the tested arc when the blade turns to a closer bell",()=>{
  const b=new Battle();
  b.enemies.length=0;
  b.spawn(0,-3.3);
  b.attack("one");
  b.spawn(1,0);
  b.strike(b.move);
  assert.equal(b.events.at(-1).hits.length,2);
  assert.deepEqual(b.move.sweep,{x:0,z:0,angle:Math.PI});
  assert.equal(b.facing,Math.PI/2);
});

function duel(kind, z) {
  const b = new Battle();
  b.castWait=0; // Isolated attack tests start after the opening grace period.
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
      assert.equal(b.hitsTaken, dodge?0:1, kind);
      assert.equal(b.events.filter(e=>e.type==="impact").length,1);
    }
  }
});

test("healing back to full preserves hits without changing the ranking record",()=>{
  const b=duel("circle",-1);
  advance(b,.92);
  b.energy=60;
  advance(b,.35,{heal:true});
  assert.equal(b.hp,100);
  assert.equal(b.hitsTaken,1);
  assert.deepEqual(b.record(),{ms:b.ms,kills:b.kills});
  assert.equal(new Battle().hitsTaken,0);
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

test("the opening is safe for five seconds and replacements follow the number left", () => {
  const b = new Battle();
  advance(b,3);
  assert.equal(b.enemies.some(e=>e.cast),false);
  advance(b,2);
  assert.equal(b.hp,100);
  const crowd=b.enemies.length;
  assert.ok(crowd>=12);
  advance(b,1.1,{skill:true});
  assert.ok(b.kills.length>0 && b.enemies.length>=crowd);
});

test("a charge travels the warned length, then leaves a counter window", () => {
  const b=duel("line",-6);
  advance(b,.1);
  const e=b.enemies[0], cast=e.cast;
  advance(b,cast.remaining+.16);
  assert.ok(Math.abs(e.z-(cast.z+cast.radius))<.01);
  assert.ok(e.wait>0 && !e.cast);
  assert.ok(Math.abs(b.z-.4)<.06 && b.hp===85);
});

test("only one unseen bell can begin an attack at a time", () => {
  const b=duel("line",-6);
  b.spawn(-2,-6,"line");
  b.enemies.forEach(e=>e.offscreen=true);
  advance(b,.64);
  assert.equal(b.enemies.filter(e=>e.cast).length,1);
});

test("the 108th bell appears alone after the 107th defeat", () => {
  const b=new Battle();
  while(b.kills.length<107 && b.hp && b.ms<90000) b.update(1/120,{attack:true,skill:true,ult:true});
  assert.equal(b.kills.length,107);
  assert.equal(b.enemies.length,0);
  advance(b,.6);
  assert.equal(b.enemies.length,1);
  assert.equal(b.enemies[0].heavy,true);
  assert.equal(b.enemies[0].id,108);
  assert.equal(verify({ms:b.ms,kills:[...b.kills,b.kills.at(-1)]}),false);
});

test("the bell wave reaches nearby enemies before distant ones and excludes later arrivals",()=>{
  const b=duel("circle",-2);
  b.spawn(0,-13);
  b.energy=100;
  advance(b,.7,{ult:true});
  assert.deepEqual(b.enemies.map(e=>e.id),[10]);
  b.spawn(0,-6);
  advance(b,.16);
  assert.deepEqual(b.enemies.map(e=>e.id),[11]);
  assert.equal(b.kills.length,2);
  assert.ok(b.kills[1]>b.kills[0]);
});

test("turning away from two warnings lets the earlier one finish first",()=>{
  const b=duel("fan",-3);
  b.spawn(2,-4,"line");
  advance(b,.65);
  const [first,second]=b.enemies;
  const remaining=second.cast.remaining;
  first.offscreen=second.offscreen=true;
  advance(b,.2);
  assert.equal(second.cast.remaining,remaining);
  assert.ok(first.cast.remaining<.2);
  advance(b,.35);
  assert.ok(first.impact && second.cast.remaining<remaining);
});

test("reinforcements show their landing position and leave half a second to react",()=>{
  const b=new Battle();
  advance(b,1.05);
  const bell=b.enemies.find(e=>e.id===9);
  assert.ok(bell.drop>0);
  b.castWait=0;
  b.x=bell.x; b.z=bell.z;
  advance(b,.4);
  assert.ok(!bell.drop && !bell.cast && bell.wait>.4);
});

test("following the nearest bell rewards crowd attacks and different finishers",()=>{
  const times={};
  for(const style of ["stand","skill","beam","heal","ult","dodge"]){
    const b=new Battle();
    let frames=0,near=0,empty=0,hits=0,swings=0,brace=false;
    const distance=e=>Math.hypot(e.x-b.x,e.z-b.z);
    while(!b.cleared && b.active<60){
      const e=b.enemies.reduce((a,c)=>!a||distance(c)<distance(a)?c:a,null);
      const chase=style!=="stand" && e;
      b.update(1/120,{
        attack:true,skill:style!=="stand",x:chase?e.x-b.x:0,z:chase?e.z-b.z:0,
        aim:e?Math.atan2(e.x-b.x,e.z-b.z):0,beam:style==="beam" && b.energy>=40,
        heal:style==="heal",ult:style==="ult"||style==="dodge",dash:style==="dodge" && b.danger<=.18,
      });
      b.hp=100;
      if(b.kills.length===107 && b.enemies[0]?.cast) brace=true;
      if(style==="skill"){
        frames++;
        near+=b.enemies.filter(t=>!t.drop && distance(t)<=5).length;
        if(!b.enemies.some(t=>!t.drop && distance(t)<=4.4)) empty++;
        for(const event of b.events) if(event.type==="slash" && ["one","two","three"].includes(event.move.name)){
          swings++; hits+=event.hits.length;
        }
      }
      b.events.length=0;
    }
    assert.ok(b.cleared && verify(b.record()),style);
    assert.ok(brace,style);
    const duel=b.kills[107]-b.kills[106];
    assert.ok(duel>=2500 && duel<=4000,`${style} duel ${duel} ms`);
    if(style==="skill") assert.ok(near/frames>=3 && empty/frames<=.25 && hits/swings>=2);
    times[style]=b.active;
  }
  assert.ok(times.stand-Math.min(times.skill,times.beam,times.ult,times.dodge)>=8);
  for(const art of ["beam","heal","ult"]) assert.ok(times[art]<times.skill,art);
});
