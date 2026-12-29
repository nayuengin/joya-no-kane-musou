import * as T from "three";
import { ANATOMY } from "./anatomy.js";
import { SIDES } from "./sculpt.js";

// Figures are bound in the T-pose of their design sheets.
export const BIND = Math.PI / 2;
// Where the weapon lies in a closed hand, from the wrist: below the palm and toward the fingers, for a hand of .178 m.
export const PALM = [.024, .051];
const TAIL_JOINTS = 6;
// Pitch and outward yaw of the hanging ribbons on the sheets.
export const HANG = { kitsune: [-1.425, -.125], oni: [-1.5, 0], tengu: [-1.5, 0], miko: [-1.32, -.27] };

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
  const tie = { kitsune: [.95, -.125], oni: [.45, -.05], tengu: [.5, -.08], miko: [.49, -.07] }[heroId];
  const chin = a.stature - a.head;
  const hair = bone("hair", head, 0, chin + a.head * tie[0] - a.skull, tie[1] - headZ);
  const lock = { kitsune: [.13], oni: [.16], tengu: [], miko: [.2, .2, .2] }[heroId];
  const strands = [hair];
  lock.forEach((d, k) => strands.push(bone("hair" + (k + 1), strands[k], 0, -d, heroId === "kitsune" ? -.1 : heroId === "oni" ? -.06 : -.012)));

  const limbs = SIDES.map((i, k) => {
    const [cx, cy, cz] = a.clav, [sx, sy, sz] = a.shoulder;
    const clav = bone("clav" + k, chest, i * cx, cy - a.chest, cz - chestZ);
    const arm = bone("arm" + k, clav, i * (sx - cx), sy - cy, sz - cz);
    // Half of every shoulder turn happens in the cap: the cloth over the joint folds instead of collapsing.
    const cap = bone("cap" + k, clav, ...arm.position.toArray());
    arm.rotation.z = cap.rotation.z = i * BIND;
    const hand = bone("elbow" + k, arm, 0, -a.upper, 0);
    const roll = bone("roll" + k, hand, 0, -a.fore * .5, 0);
    const wrist = bone("wrist" + k, hand, 0, -a.fore, 0);
    const curl = bone("curl" + k, wrist, 0, -a.hand * .36, 0);
    const grip = bone("grip" + k, curl, 0, -a.hand * .245, 0);
    const tip = bone("tip" + k, grip, 0, -a.hand * .145, 0);
    const thumb = bone("thumb" + k, wrist, 0, -a.hand * .1, a.hand * .24);
    const sleeve = bone("sleeve" + k, hand, 0, -a.fore * .35, 0);
    sleeve.rotation.y = i * BIND;
    const leg = bone("leg" + k, hips, i * a.hipW, a.ankle + a.shin + a.thigh - a.pelvis, 0);
    const shin = bone("shin" + k, leg, 0, -a.thigh, .004);
    const drape = bone("drape" + k, leg, 0, -a.thigh * .9, 0);
    const foot = bone("foot" + k, shin, 0, -a.shin, -.012);
    const sole = new T.Object3D();
    sole.position.set(0, -a.ankle, a.foot[1] * .42);
    foot.add(sole);
    return { i, clav, cap, arm, hand, roll, wrist, curl, grip, tip, thumb, sleeve, leg, shin, drape, foot, sole, tails: [] };
  });

  const weapon = (k, name) => {
    const scale = a.hand / .178;
    const sword = bone("sword" + k, limbs[k].wrist, -SIDES[k] * PALM[0] * scale, -PALM[1] * scale, .004);
    return [sword, bone(name, sword, 0, 0, 0)];
  };
  const [sword, blade] = weapon(0, "blade0");
  const [sword2, blade2] = heroId === "tengu" ? weapon(1, "blade1") : [];

  // Two ribbons per character: scarf ends, back sash, sash ends, hair ribbon.
  const anchor = {
    kitsune: [chest, .09, a.neck - .01, -.1, .084], oni: [hips, .076, a.pelvis + .125, .285, .042],
    tengu: [hips, .05, a.pelvis + .1, .205, .05], miko: [head, .014, chin + a.head * .43, -.12, .028],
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
    limb.tails[0].rotation.set(HANG[heroId][0], limb.i * HANG[heroId][1], 0);
  });

  // The oni's shoulder plates swing with the arm but never roll with it.
  if (heroId === "oni") limbs.forEach((l, k) => { l.plate = bone("plate" + k, l.clav, ...l.arm.position.toArray()); l.plate.rotation.z = l.i * BIND; });

  let wings, charms;
  if (heroId === "tengu") {
    wings = SIDES.map((i, k) => {
      const w = bone("wing" + k, chest, i * .07, a.shoulder[1] + .03 - a.chest, -.105 - chestZ);
      const fore = bone("wingFore" + k, w, i * .19, .225, -.09);
      const tip = bone("wingTip" + k, fore, i * .16, -.18, -.1);
      w.joints = [fore, tip];
      return w;
    });
  }
  if (heroId === "miko") {
    charms = bone("charms", chest, 0, .2, -.3 - chestZ);
    // Fanned above the shoulders, so the camera behind her sees them beside her head and not on her back.
    for (let k = 0; k < 3; k++) {
      const t = (k - 1) * 1.05;
      const slip = bone("charm" + k, charms, Math.sin(t) * .56 - (k === 0 ? .18 : 0), Math.cos(t) * .56, 0);
      slip.home = slip.position.clone();
    }
  }

  if (heroId === "oni") {
    for (const [k, limb] of limbs.entries()) limb.thumbTip = bone("thumbTip" + k, limb.thumb, -limb.i * .031, -.085, .013);
    for (const side of SIDES) bone("bladePaper" + side, blade, side * .091, -.004, .2);
  }
  root.updateMatrixWorld(true);
  const frame = new T.Skeleton(bones);
  const bind = Object.fromEntries(bones.map(b => [b.name, b.matrixWorld.clone()]));
  for (const { arm, cap, sleeve, plate } of limbs) { arm.rotation.z = cap.rotation.z = sleeve.rotation.y = 0; if (plate) plate.rotation.z = 0; }
  return {
    heroId, anatomy: a, root, bones, index, bind, frame, hips, spine, chest, neck, head, hair, strands,
    limbs, sword, blade, sword2, blade2, wings, charms,
  };
}
