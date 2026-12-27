import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { swordsman, pose } from "../src/models.js";
import { Battle } from "../src/battle.js";

test("the lower foot stays planted as the swordsman runs",()=>{
  const b=new Battle(), rig=swordsman(), speeds=[];
  b.facing=0;
  b.running=1;
  let last;
  for(let i=0;i<240;i++){
    b.z+=6.6/120;
    b.stride+=6.6/120*2.65;
    b.elapsed+=1/120;
    pose(rig,b,1/120);
    rig.root.updateWorldMatrix(true,true);
    const feet=rig.limbs.map(l=>new Vector3(0,-.446,.04).applyMatrix4(l.shin.matrixWorld));
    const low=feet[0].y<feet[1].y?0:1;
    if(last) speeds.push((feet[low].z-last[low].z)*120);
    last=feet;
  }
  const median=speeds.sort((a,b)=>a-b)[speeds.length>>1];
  assert.ok(Math.abs(median)<=1,`foot speed ${median} m/s`);
});

test("the blade crosses the front bell during hit stop on all four cuts",()=>{
  for (const name of ["one","two","three","skill"]) {
    const b=new Battle(), rig=swordsman();
    b.enemies.length=0;
    b.spawn(0,-3.2);
    b.enemies[0].hp=400;
    rig.root.rotation.y=b.facing;
    b.attack(name);
    for(let i=0;i<60 && !b.freeze;i++) {
      b.update(1/120,{});
      pose(rig,b,1/120);
    }
    assert.ok(b.freeze>0);
    const e=b.enemies[0];
    const tip=rig.blade.localToWorld(new Vector3(0,.064,.9));
    assert.ok(Math.hypot(tip.x-e.x,tip.z-e.z)<.45 && tip.y>.35 && tip.y<1.55,
      `${name} tip ${tip.toArray()} bell ${e.x},${e.z}`);
  }
});
