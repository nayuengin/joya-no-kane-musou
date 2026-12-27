import * as T from "three";
import { ANATOMY } from "./anatomy.js";
import { SIDES } from "./sculpt.js";

// Limbs are bound half raised, so neither a lowered nor a lifted arm has to stretch the shoulder far.
export const BIND = .72;
const TAIL_JOINTS = 6;

// Every bone sits on a joint from the anatomy table. Side 0 is the character's right (weapon) hand at -X.
export function skeleton(heroId) {
  const a = ANATOMY[heroId], root = new T.Group(), bones = [], index = {};
  const bone = (name, parent, x, y, z) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    index[name] = bones.length;
    bones.push(b);
    return b;
  };
  const hips = bone("hips", root, 0, a.pelvis, 0);
  const spine = bone("spine", hips, 0, a.spine - a.pelvis, .012);
  const chest = bone("chest", spine, 0, a.chest - a.spine, -.024);
  const neck = bone("neck", chest, 0, a.neck - a.chest, -.008);
  const head = bone("head", neck, 0, a.skull - a.neck, .024);
  const chestZ = -.012, headZ = .004;
  // Hair hangs from the crown at the back; long hair adds joints further down.
  const tie = { kitsune: [.62, -.092], oni: [.5, -.07], tengu: [.5, -.08], miko: [.42, -.085] }[heroId];
  const chin = a.stature - a.head;
  const hair = bone("hair", head, 0, chin + a.head * tie[0] - a.skull, tie[1] - headZ);
  const lock = { kitsune: [.13], oni: [.16], tengu: [], miko: [.17, .17, .17] }[heroId];
  const strands = [hair];
  lock.forEach((d, k) => strands.push(bone("hair" + (k + 1), strands[k], 0, heroId === "kitsune" ? -.02 : -d, heroId === "kitsune" ? -d : heroId === "oni" ? -.06 : -.012)));

  const limbs = SIDES.map((i, k) => {
    const [cx, cy, cz] = a.clav, [sx, sy, sz] = a.shoulder;
    const clav = bone("clav" + k, chest, i * cx, cy - a.chest, cz - chestZ);
    const arm = bone("arm" + k, clav, i * (sx - cx), sy - cy, sz - cz);
    arm.rotation.z = i * BIND;
    const hand = bone("elbow" + k, arm, 0, -a.upper, 0);
    const roll = bone("roll" + k, hand, 0, -a.fore * .5, 0);
    const wrist = bone("wrist" + k, hand, 0, -a.fore, 0);
    const curl = bone("curl" + k, wrist, i * .008, -a.hand * .5, 0);
    const grip = bone("grip" + k, curl, 0, -a.hand * .24, 0);
    const sleeve = bone("sleeve" + k, hand, 0, -a.fore * .35, 0);
    const leg = bone("leg" + k, hips, i * a.hipW, a.ankle + a.shin + a.thigh - a.pelvis, 0);
    const shin = bone("shin" + k, leg, 0, -a.thigh, .004);
    const drape = bone("drape" + k, leg, 0, -a.thigh * .9, 0);
    const foot = bone("foot" + k, shin, 0, -a.shin, -.012);
    const sole = new T.Object3D();
    sole.position.set(0, -a.ankle, a.foot[1] * .42);
    foot.add(sole);
    return { i, clav, arm, hand, roll, wrist, curl, grip, sleeve, leg, shin, drape, foot, sole, tails: [] };
  });

  const weapon = (k, name) => {
    const scale = a.hand / .178;
    const sword = bone("sword" + k, limbs[k].wrist, -SIDES[k] * .026 * scale, -.083 * scale, .004);
    return [sword, bone(name, sword, 0, 0, 0)];
  };
  const [sword, blade] = weapon(0, "blade0");
  const [sword2, blade2] = heroId === "tengu" ? weapon(1, "blade1") : [];

  // Two ribbons per character: scarf ends, back sash, sash ends, hair ribbon.
  const anchor = {
    kitsune: [chest, .07, a.neck - .015, -.085, .118], oni: [hips, .1, a.pelvis + .1, -.15, .105],
    tengu: [hips, .05, a.pelvis + .1, -.105, .09], miko: [head, .045, chin + a.head * .56, -.128, .085],
  }[heroId];
  const parentAt = anchor[0] === chest ? [a.chest, chestZ] : anchor[0] === head ? [a.skull, headZ] : [a.pelvis, 0];
  limbs.forEach((limb, k) => {
    let parent = anchor[0], x = limb.i * anchor[1], y = anchor[2] - parentAt[0], z = anchor[3] - parentAt[1];
    for (let j = 0; j < TAIL_JOINTS; j++) {
      parent = bone(`tail${k}${j}`, parent, x, y, z);
      limb.tails.push(parent);
      x = y = 0;
      z = -anchor[4];
    }
  });

  // The oni's shoulder plates swing with the arm but never roll with it.
  if (heroId === "oni") limbs.forEach((l, k) => { l.plate = bone("plate" + k, l.clav, ...l.arm.position.toArray()); l.plate.rotation.z = l.i * BIND; });

  let wings, charms;
  if (heroId === "tengu") {
    wings = SIDES.map((i, k) => {
      const w = bone("wing" + k, chest, i * .062, a.shoulder[1] - .045 - a.chest, -.108 - chestZ);
      const fore = bone("wingFore" + k, w, i * .2, .17, -.05);
      const tip = bone("wingTip" + k, fore, i * .2, .02, -.02);
      w.joints = [fore, tip];
      return w;
    });
  }
  if (heroId === "miko") {
    charms = bone("charms", chest, 0, .2, -.3 - chestZ);
    // Fanned above the shoulders, so the camera behind her sees them beside her head and not on her back.
    for (let k = 0; k < 3; k++) {
      const t = (k - 1) * 1.05;
      bone("charm" + k, charms, Math.sin(t) * .56, Math.cos(t) * .56, 0);
    }
  }

  root.updateMatrixWorld(true);
  const frame = new T.Skeleton(bones);
  const bind = Object.fromEntries(bones.map(b => [b.name, b.matrixWorld.clone()]));
  for (const { arm, plate } of limbs) { arm.rotation.z = 0; if (plate) plate.rotation.z = 0; }
  return {
    heroId, anatomy: a, root, bones, index, bind, frame, hips, spine, chest, neck, head, hair, strands,
    limbs, sword, blade, sword2, blade2, wings, charms,
  };
}
