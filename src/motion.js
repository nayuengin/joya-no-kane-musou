import * as T from "three";
import { BIND, HANG, PALM } from "./rig.js";
import { SIDES, abs, clamp, cos, ease, max, min, mix, sin, sqrt, PI, TAU } from "./sculpt.js";

// A plan is a flat list of targets: where the pelvis, wrists, blades and soles go. Joint angles follow by IK.
// Hands: from the shoulder in arm lengths, chest frame [inward, up, forward]. Weapons: [inward azimuth, elevation, edge roll].
// Slip: metres the hand slides from the balance point toward the butt of the staff.
// Feet: soles on the ground in metres [outward, up, forward, toe-out, pitch], scaled by leg length.
const LAYOUT = { hips: 3, turn: 3, bend: 3, look: 3, R: 3, r: 3, L: 3, l: 3, hold: 1, curl: 1, F: 5, G: 5, slip: 1 };
const AT = {};
let size = 0;
for (const [name, n] of Object.entries(LAYOUT)) { AT[name] = size; size += n; }

const plan = (parts, base) => {
  const p = base ? base.slice() : new Array(size).fill(0);
  for (const [name, values] of Object.entries(parts)) {
    if (typeof values === "number") p[AT[name]] = values;
    else values.forEach((v, n) => { p[AT[name] + n] = v; });
  }
  return p;
};
const blend = (p, q, k) => { if (k) for (let n = 0; n < size; n++) p[n] = p[n] * (1 - k) + q[n] * k; return p; };

const GUARD = {
  // Right foot drawn back, blade low.
  kitsune: plan({ hips: [0, -.05, -.01], turn: [.02, -.42, 0], bend: [.09, .1, 0], look: [.02, 0, 0], R: [-.1, -.72, .3], r: [-.42, -.4, .3], L: [-.16, -.67, .57], l: [.35, -.1, 0], curl: .52,
    F: [.13, 0, -.23, .62, 0], G: [.11, 0, .19, .12, 0] }),
  // Broad base, club on the shoulder.
  oni: plan({ hips: [0, -.07, 0], turn: [.02, -.22, -.035], bend: [.08, .1, .096], look: [.05, 0, 0], R: [-.09, -.2, .8], r: [-2.9, .72, 3.16], L: [0, -.70, .32], l: [.5, -.05, 0], curl: .8, slip: .075,
    F: [.27, 0, -.17, .55, 0], G: [.27, 0, .16, .35, 0] }),
  // Low and light, both blades down.
  tengu: plan({ hips: [0, -.085, .01], turn: [.1, -.3, 0], bend: [.17, .1, 0], look: [.0, 0, 0], R: [-.34, -.66, .3], r: [-.5, -.5, .3], L: [-.3, -.6, .42], l: [-.42, -.42, .3], curl: 1,
    F: [.13, 0, -.21, .5, 0], G: [.11, 0, .2, .15, 0] }),
  // Upright, staff planted beside her.
  miko: plan({ hips: [0, -.012, 0], turn: [0, -.06, 0], bend: [.02, 0, 0], look: [.02, 0, 0], R: [-.3, -.6, .5], r: [0, 1.53, 0], L: [.52, -.48, .45], l: [.3, .08, 0], curl: .26, slip: -.17,
    F: [.075, 0, -.03, .16, 0], G: [.075, 0, .03, .12, 0] }),
};

// Each runs differently. cycle: metres per two steps, reach: how long a sole stays down in leg lengths, lift and kick: the swinging foot,
// sway: hips and shoulders twisting against each other, bob: metres of rise and fall, wide: feet apart in metres.
const RUN = {
  // Low sprint of a swordsman, blade trailing.
  kitsune: { lean: .4, R: [-.3, -.62, -.34], r: [-2.72, -.12, 0], pump: .46, cycle: 2.73, reach: 1.02, lift: .3, kick: .75, sway: 1, bob: .026, low: .055, wide: .068 },
  // Heavy tread: upright, rolling from side to side, free fist swinging wide.
  oni: { lean: .2, R: [-.3, .1, .6], r: [-2.8, .85, 3.1], pump: .62, cycle: 2.6, reach: 1.08, lift: .22, kick: .42, sway: 1.7, bob: .05, low: .1, wide: .15 },
  // Long gliding bounds, arms swept back like wings.
  tengu: { lean: .62, R: [-.42, -.6, -.34], r: [-2.68, .02, 0], L: [-.42, -.6, -.34], l: [-2.68, .02, 0], pump: 0, cycle: 3.35, reach: .98, lift: .36, kick: .95, sway: .5, bob: .045, low: .04, wide: .05 },
  // Quick small steps under a long skirt, staff held still.
  miko: { lean: .15, R: [-.42, -.46, .44], r: [.45, 1.2, 0], pump: .16, cycle: 1.75, reach: .74, lift: .1, kick: .3, sway: .45, bob: .008, low: .035, wide: .06 },
};

// A lunge moves her feet like a run, but the staff is already tipping into the cut.
const MIKO_STEP = { ...RUN.miko, R: [-.34, -.46, .42], r: [.22, .82, 0] };
const READY = { ...GUARD, miko: plan({ L: [.3, -.55, .5] }, GUARD.miko) };

const LUNGE = { F: [.13, 0, .4, .12, 0], G: [.15, 0, -.4, .6, .3] };
// A quick light blow takes a short step, a crushing one the longest.
const STEP = { F: [.12, 0, .24, .12, 0], G: [.14, 0, -.24, .55, .2] };
const DEEP = { F: [.15, 0, .5, .15, 0], G: [.16, 0, -.48, .65, .45] };
const CROSS = { F: [.15, 0, -.38, .6, .3], G: [.12, 0, .38, .1, 0] };
// Every technique is three poses: loaded, at contact, followed through.
const CUTS = {
  // Diagonal from the right shoulder to the left hip.
  right: [
    { hips: [-.03, -.09, -.1], turn: [0, -.5, 0], bend: [-.02, -.62, -.08], R: [-.3, .3, .1], r: [-2.4, .72, 1.1], L: [.35, -.25, .55], F: [.13, .1, .1, .2, -.2], G: [.14, 0, -.24, .5, 0] },
    { hips: [.02, -.08, .07], turn: [.03, .12, 0], bend: [.06, .24, 0], R: [.24, .04, .9], r: [0, .17, 1.15], L: [-.15, -.5, .2], ...STEP },
    { hips: [.03, -.1, .09], turn: [.06, .42, 0], bend: [.16, .5, .08], R: [.75, -.48, .5], r: [1.95, -.32, 1.2], L: [-.5, -.45, -.25], ...STEP },
  ],
  // Return cut from the left.
  left: [
    { hips: [.03, -.1, -.06], turn: [0, .4, 0], bend: [.04, .6, .06], R: [.72, .16, .5], r: [2.35, .55, -1.1], L: [.3, -.3, .5], F: [.14, 0, -.24, .5, 0], G: [.13, .1, .1, .1, -.2] },
    { hips: [0, -.14, .1], turn: [.06, .02, 0], bend: [.14, -.1, 0], R: [.22, -.12, .9], r: [0, -.02, -1.15], L: [-.2, -.45, .1], ...CROSS },
    { hips: [-.03, -.14, .1], turn: [.06, -.4, 0], bend: [.12, -.5, -.06], R: [-.5, -.24, .5], r: [-1.95, -.2, -1.2], L: [.1, -.3, .45], ...CROSS },
  ],
  // Overhead, brought down with the hips.
  chop: [
    { hips: [0, .0, -.12], turn: [-.06, -.12, 0], bend: [-.24, -.1, 0], R: [.26, .86, .12], r: [0, 2.3, 0], hold: 1, F: [.13, .16, .08, .1, -.3], G: [.16, 0, -.22, .5, .1] },
    { hips: [0, -.2, .14], turn: [.14, .06, 0], bend: [.34, .06, 0], R: [.3, .02, .92], r: [0, -.08, 0], hold: 1, ...LUNGE },
    { hips: [0, -.27, .16], turn: [.2, .1, 0], bend: [.5, .1, 0], R: [.34, -.52, .72], r: [0, -.56, 0], hold: 1, ...LUNGE },
  ],
  // One knee up, then both feet and the iron land together in a wide squat.
  stomp: [
    { hips: [0, .02, -.1], turn: [-.1, -.1, 0], bend: [-.3, -.1, 0], R: [.26, .88, .1], r: [0, 2.4, 0], hold: 1, F: [.13, .34, .12, .15, -.1], G: [.13, 0, -.1, .5, .1] },
    { hips: [0, -.36, .06], turn: [.2, 0, 0], bend: [.4, 0, 0], R: [.3, -.12, .86], r: [0, -.2, 0], hold: 1, F: [.27, 0, .16, .55, 0], G: [.27, 0, -.1, .6, 0] },
    { hips: [0, -.44, .06], turn: [.24, 0, 0], bend: [.52, 0, 0], R: [.34, -.5, .7], r: [0, -.5, 0], hold: 1, F: [.27, 0, .16, .55, 0], G: [.27, 0, -.1, .6, 0] },
  ],
  // One arm hauls the weapon far back while the other reaches for the target, then everything falls on it.
  heavy: [
    { hips: [-.03, -.12, -.12], turn: [0, -.62, 0], bend: [-.12, -.5, -.1], R: [-.42, .36, .02], r: [-2.65, .62, 0], L: [-.78, .06, .5], l: [-.2, -.5, 0], curl: .1, F: [.15, .1, .1, .2, -.2], G: [.17, 0, -.28, .6, 0] },
    { hips: [.02, -.3, .17], turn: [.2, .2, 0], bend: [.46, .2, 0], R: [.28, -.24, .88], r: [0, -.34, .3], hold: .9, ...DEEP },
    { hips: [.03, -.35, .18], turn: [.24, .34, 0], bend: [.54, .3, .06], R: [.44, -.56, .64], r: [.35, -.56, .3], hold: .9, ...DEEP },
  ],
  // From low behind to high in front.
  rise: [
    { hips: [-.02, -.24, -.08], turn: [.16, -.5, 0], bend: [.3, -.55, -.1], R: [-.2, -.72, -.1], r: [-2.5, -.35, -2.2], L: [.25, -.4, .5], F: [.13, .06, .1, .2, 0], G: [.15, 0, -.26, .5, .1] },
    { hips: [.02, -.1, .12], turn: [0, .1, 0], bend: [.04, .22, 0], R: [.24, -.06, .9], r: [0, .05, -2.5], L: [-.3, -.5, 0], ...LUNGE },
    { hips: [.03, .0, .14], turn: [-.1, .35, 0], bend: [-.22, .4, .1], R: [.4, .68, .62], r: [.7, 1.2, -2.4], L: [-.55, -.5, -.3], ...LUNGE },
  ],
  thrust: [
    { hips: [-.02, -.14, -.12], turn: [.04, -.7, 0], bend: [.06, -.45, 0], R: [-.5, -.28, .2], r: [.1, .02, 1.4], L: [-.1, -.2, .8], F: [.13, .08, .06, .2, -.2], G: [.15, 0, -.28, .7, 0] },
    { hips: [.02, -.22, .18], turn: [.14, .3, 0], bend: [.22, .42, 0], R: [.2, .0, .97], r: [0, -.02, 1.4], L: [-.5, -.45, -.4], F: [.13, 0, .56, .05, 0], G: [.15, 0, -.5, .7, .5] },
    { hips: [.02, -.22, .18], turn: [.14, .3, 0], bend: [.24, .42, 0], R: [.22, -.02, .94], r: [.1, -.06, 1.4], L: [-.5, -.45, -.4], F: [.13, 0, .56, .05, 0], G: [.15, 0, -.5, .7, .5] },
  ],
  // Drawn from the left hip out of a deep crouch: one long level stroke with the whole body stretched behind it.
  iai: [
    { hips: [.02, -.28, -.08], turn: [.16, .5, 0], bend: [.34, .42, .04], R: [.62, -.56, .4], r: [2.75, -.1, -1.35], L: [.12, -.66, .3], l: [.5, 0, 0], curl: .9, F: [.14, .03, .1, .1, -.15], G: [.15, 0, -.34, .7, .3] },
    { hips: [.02, -.33, .24], turn: [.24, -.12, 0], bend: [.32, -.16, 0], R: [.0, .4, .9], r: [-.02, .03, -1.45], L: [-.66, -.1, -.45], l: [-.4, 0, 0], curl: .1, F: [.13, 0, .66, .05, 0], G: [.16, 0, -.62, .8, .6] },
    { hips: [-.02, -.32, .24], turn: [.2, -.5, 0], bend: [.28, -.5, -.05], R: [-.72, .22, .36], r: [-1.5, .1, -1.45], L: [-.6, -.2, -.45], l: [-.4, 0, 0], curl: .1, F: [.13, 0, .66, .05, 0], G: [.16, 0, -.62, .8, .6] },
  ],
  // Both points first, the body laid out flat behind them.
  pierce: [
    { hips: [0, -.24, -.12], turn: [.3, 0, 0], bend: [.36, 0, 0], look: [-.1, 0, 0], R: [-.42, -.42, -.1], r: [-.12, .1, 0], F: [.12, .04, .14, .1, -.15], G: [.13, 0, -.3, .4, .3] },
    { hips: [0, -.3, .26], turn: [.42, 0, 0], bend: [.34, 0, 0], look: [-.2, 0, 0], R: [-.1, .62, .76], r: [.02, .06, 0], F: [.12, 0, .62, .05, 0], G: [.13, 0, -.66, .4, .8] },
    { hips: [0, -.3, .26], turn: [.38, 0, 0], bend: [.32, 0, 0], look: [-.18, 0, 0], R: [-.56, .46, .6], r: [-.75, .16, 0], F: [.12, 0, .62, .05, 0], G: [.13, 0, -.66, .4, .8] },
  ],
  // Backhand from beside the left foot up past the right shoulder.
  scoop: [
    { hips: [.04, -.27, -.04], turn: [.12, .4, 0], bend: [.34, .5, .12], R: [.66, -.62, .42], r: [2.5, -.45, -1.9], L: [-.35, -.55, .1], F: [.15, .05, .12, .2, 0], G: [.16, 0, -.28, .5, .1] },
    { hips: [.02, -.2, .1], turn: [.04, .02, 0], bend: [.1, -.16, -.12], R: [.06, -.18, .88], r: [-.1, .42, -1.9], L: [-.5, -.5, -.1], ...LUNGE },
    { hips: [-.02, -.04, .12], turn: [-.06, -.3, 0], bend: [-.16, -.36, -.16], R: [-.46, .56, .56], r: [-1.15, .85, -1.9], L: [-.4, -.55, -.3], ...LUNGE },
  ],
  // Flat cut at knee height out of a wide, sideways squat.
  mow: [
    { hips: [-.09, -.26, -.03], turn: [.1, -.5, 0], bend: [.2, -.5, .14], R: [-.56, -.3, .1], r: [-2.3, .08, 1.5], L: [.2, -.45, .6], F: [.27, 0, -.04, .9, 0], G: [.26, 0, .1, .7, 0] },
    { hips: [.04, -.36, .06], turn: [.16, -.1, 0], bend: [.32, .1, -.06], R: [.06, -.42, .82], r: [-.12, -.16, 1.5], L: [-.62, -.3, .1], F: [.29, 0, .12, .8, 0], G: [.29, 0, -.06, .8, 0] },
    { hips: [.1, -.33, .05], turn: [.12, .32, 0], bend: [.26, .42, -.16], R: [.66, -.4, .56], r: [1.8, -.06, 1.5], L: [-.72, -.2, -.1], F: [.29, 0, .12, .8, 0], G: [.29, 0, -.06, .8, 0] },
  ],
  // Off both feet, then down on one knee with all the weight behind the weapon.
  dive: [
    { hips: [0, .1, -.04], turn: [.02, .2, 0], bend: [-.2, .1, 0], R: [.26, .86, .12], r: [.25, 2.25, 0], hold: 1, F: [.12, .2, -.24, .2, .7], G: [.13, .34, .12, .1, .1] },
    { hips: [0, -.34, .1], turn: [.2, -.12, 0], bend: [.42, -.1, 0], R: [.3, -.16, .88], r: [0, -.2, 0], hold: 1, F: [.14, 0, -.42, .3, .8], G: [.15, 0, .3, .15, 0] },
    { hips: [0, -.4, .1], turn: [.24, -.14, 0], bend: [.56, -.12, 0], R: [.34, -.5, .72], r: [0, -.48, 0], hold: 1, F: [.14, 0, -.42, .3, .85], G: [.15, 0, .3, .15, 0] },
  ],
  // From high overhead round and down until the knee and the blade nearly touch the ground.
  reel: [
    { hips: [0, -.06, 0], turn: [-.02, -.45, 0], bend: [-.1, -.5, 0], R: [-.3, .8, .1], r: [-.9, 1.1, 1.5], L: [-.4, -.1, .6], F: [.14, .02, -.14, .4, 0], G: [.13, 0, .18, .2, 0] },
    { hips: [0, -.2, .05], turn: [.1, .05, 0], bend: [.18, .1, 0], R: [.1, -.05, .92], r: [0, .05, 1.5], L: [-.74, -.1, .1], F: [.17, .01, .3, .2, .1], G: [.17, 0, -.26, .5, .2] },
    { hips: [.02, -.4, .04], turn: [.16, .3, 0], bend: [.4, .4, -.1], R: [.3, -.62, .6], r: [1.5, -.06, 1.5], L: [-.7, .25, -.3], F: [.15, 0, .3, .15, 0], G: [.15, 0, -.42, .5, .85] },
  ],
  // Everything gathered at the breast bursts open to both sides.
  bloom: [
    { hips: [0, -.13, -.02], turn: [.1, -.1, 0], bend: [.42, -.1, 0], look: [.2, 0, 0], R: [.1, -.3, .56], r: [.1, 1.35, 0], L: [.5, -.2, .5], l: [1, .1, 0], curl: .3, F: [.1, 0, -.1, .4, 0], G: [.1, 0, .1, .1, 0] },
    { hips: [0, -.05, .05], turn: [-.02, 0, 0], bend: [-.16, 0, 0], look: [-.12, 0, 0], R: [-.72, .16, .42], r: [-.5, 1.12, 0], L: [-.78, .16, .42], l: [-1.2, -.3, 0], curl: 0, F: [.13, 0, -.24, .5, .1], G: [.13, 0, .24, .1, 0] },
    { hips: [0, -.06, .04], turn: [-.02, 0, 0], bend: [-.12, 0, 0], look: [-.08, 0, 0], R: [-.8, -.02, .24], r: [-.7, 1.02, 0], L: [-.88, -.02, .24], l: [-1.2, -.2, 0], curl: 0, F: [.13, 0, -.24, .5, .1], G: [.13, 0, .24, .1, 0] },
  ],
  // Leaning away, the free arm sweeps out from the far shoulder.
  fling: [
    { hips: [0, -.08, .02], turn: [.04, -.4, 0], bend: [.12, -.4, 0], L: [.62, -.16, .5], l: [.6, .2, 0], curl: .9, F: [.12, 0, -.1, .4, 0], G: [.12, .06, .12, .1, 0] },
    { hips: [0, -.16, -.12], turn: [-.06, .2, 0], bend: [-.12, .2, .06], L: [-.3, -.1, .9], l: [-.9, -.5, 0], curl: 0, F: [.15, 0, -.3, .6, 0], G: [.12, .02, .3, .05, -.35] },
    { hips: [0, -.14, -.12], turn: [-.06, .34, 0], bend: [-.12, .34, .08], L: [-.88, .12, .25], l: [-1.1, -.3, 0], curl: 0, F: [.15, 0, -.3, .6, 0], G: [.12, .02, .3, .05, -.35] },
  ],
  // The whole body turns once; arms and blade stay long.
  spin: [
    { hips: [0, -.16, 0], turn: [.06, -.45, 0], bend: [.14, -.6, 0], R: [-.42, -.2, .42], r: [-1.9, -.1, 1.5], L: [.3, -.3, .5], F: [.16, .02, -.16, .4, 0], G: [.15, 0, .2, .2, 0] },
    { hips: [0, -.1, .04], turn: [.06, .05, 0], bend: [.12, .1, 0], R: [.12, -.12, .92], r: [0, -.03, 1.5], L: [-.7, -.2, .1], F: [.17, .01, .3, .2, .1], G: [.17, 0, -.26, .5, .2] },
    { hips: [0, -.17, .06], turn: [.08, .4, 0], bend: [.16, .55, 0], R: [.6, -.2, .62], r: [1.9, .05, 1.5], L: [-.75, -.15, -.2], F: [.18, 0, .32, .1, 0], G: [.17, 0, -.3, .6, .25] },
  ],
  // The free hand throws; the weapon counterbalances.
  cast: [
    { hips: [0, -.08, -.06], turn: [.02, .35, 0], bend: [-.02, .4, 0], R: [-.2, -.5, .45], r: [-.4, .5, 0], L: [-.5, .14, -.06], l: [0, .2, 0], curl: .9, F: [.13, 0, -.12, .4, 0], G: [.12, .08, .04, .1, -.2] },
    { hips: [0, -.12, .08], turn: [.06, -.38, 0], bend: [.12, -.36, 0], R: [-.4, -.55, -.1], r: [-1.3, -.2, 0], L: [.2, .02, .97], l: [-.4, -.75, 0], curl: 0, F: [.15, 0, -.34, .6, .25], G: [.12, 0, .34, .05, 0] },
    { hips: [0, -.12, .08], turn: [.06, -.42, 0], bend: [.14, -.4, 0], R: [-.42, -.55, -.15], r: [-1.4, -.25, 0], L: [.05, -.1, .94], l: [-.4, -.5, 0], curl: .1, F: [.15, 0, -.34, .6, .25], G: [.12, 0, .34, .05, 0] },
  ],
  // Gather above the shoulder, then point with both hands.
  beam: [
    { hips: [0, -.2, -.1], turn: [.04, -.36, 0], bend: [.02, -.2, 0], R: [.2, .3, .56], r: [.2, .55, 1.1], hold: 1, F: [.17, 0, -.3, .7, 0], G: [.16, 0, .28, .1, 0] },
    { hips: [0, -.2, .1], turn: [.12, -.08, 0], bend: [.2, .1, 0], R: [.26, .02, .9], r: [0, .02, 0], hold: 1, ...CROSS },
    { hips: [0, -.21, .07], turn: [.08, -.08, 0], bend: [.14, .1, 0], R: [.26, .06, .84], r: [0, .05, 0], hold: 1, ...CROSS },
  ],
  // Drop, gather, then lift the weapon to the sky.
  raise: [
    { hips: [0, -.36, -.03], turn: [.2, -.22, 0], bend: [.5, -.2, 0], look: [.2, .1, 0], R: [.3, -.5, .55], r: [.5, -.6, 0], L: [.35, -.5, .5], curl: .8, F: [.2, 0, -.26, .55, .2], G: [.19, 0, .22, .3, 0] },
    { hips: [0, -.02, .02], turn: [-.06, 0, 0], bend: [-.2, 0, 0], look: [-.3, 0, 0], R: [.12, .88, .24], r: [0, 1.5, 0], L: [-.62, .1, .3], curl: 0, F: [.19, 0, -.22, .5, 0], G: [.19, 0, .22, .2, 0] },
    { hips: [0, -.05, .02], turn: [-.04, 0, 0], bend: [-.16, 0, 0], look: [-.24, 0, 0], R: [.1, .84, .26], r: [0, 1.52, 0], L: [-.66, .0, .3], curl: 0, F: [.19, 0, -.22, .5, 0], G: [.19, 0, .22, .2, 0] },
  ],
  // Weapon upright before the face, free hand joined to it.
  pray: [
    { hips: [0, -.06, 0], turn: [.02, 0, 0], bend: [.12, 0, 0], look: [.2, 0, 0], R: [.3, -.35, .55], r: [0, 1.2, 0], hold: .9, F: [.09, 0, -.05, .2, 0], G: [.09, 0, .05, .15, 0] },
    { hips: [0, -.02, 0], turn: [0, 0, 0], bend: [-.08, 0, 0], look: [-.1, 0, 0], R: [.3, .06, .62], r: [0, 1.5, 0], hold: .9, F: [.09, 0, -.05, .2, 0], G: [.09, 0, .05, .15, 0] },
    { hips: [0, -.02, 0], turn: [0, 0, 0], bend: [-.08, 0, 0], look: [-.12, 0, 0], R: [.3, .02, .62], r: [0, 1.5, 0], hold: .9, F: [.09, 0, -.05, .2, 0], G: [.09, 0, .05, .15, 0] },
  ],
  // Staff lifted, then struck on the ground.
  plant: [
    { hips: [0, .0, -.04], turn: [-.02, -.25, 0], bend: [-.1, -.15, 0], look: [.0, 0, 0], R: [-.05, .3, .6], r: [.05, 1.45, 0], L: [.1, -.2, .6], curl: 0, F: [.1, 0, -.14, .4, 0], G: [.1, .05, .08, .1, 0] },
    { hips: [0, -.17, .06], turn: [.08, .08, 0], bend: [.2, .1, 0], look: [.04, 0, 0], R: [-.05, -.2, .72], r: [0, 1.4, 0], L: [-.6, .1, .45], curl: 0, F: [.13, 0, -.28, .5, .2], G: [.13, 0, .26, .1, 0] },
    { hips: [0, -.16, .06], turn: [.08, .1, 0], bend: [.18, .12, 0], look: [.02, 0, 0], R: [-.05, -.18, .72], r: [0, 1.42, 0], L: [-.72, .12, .2], curl: 0, F: [.13, 0, -.28, .5, .2], G: [.13, 0, .26, .1, 0] },
  ],
};
const STYLE = {
  slash1: "right", slash2: "left", slash3: "chop", cleave: "chop", slam: "chop", quake: "stomp", rise: "rise", thrust: "thrust",
  moon: "spin", whirl: "spin", nova: "spin", flurry: "right", shot: "cast", barrage: "cast", beam: "beam", ult: "raise", heal: "pray", ward: "plant", pillar: "plant",
};
// Where one effect serves several links of a combo, the body still tells them apart.
const VARY = {
  kitsune: { h1: "iai", hh: "heavy", hl: "scoop", hhl: "mow", lhh: "dive", lllh: "reel" }, oni: { h1: "heavy", hl: "scoop", hhl: "mow", llh: "plant", lhh: "dive" },
  tengu: { h1: "pierce", l3: "chop", hl: "scoop", hhl: "mow", lhh: "dive" }, miko: { h1: "rise", hh: "chop", lh: "fling", hl: "scoop", hhl: "mow", llh: "bloom", lhh: "thrust" },
};
// The left blade mirrors the right one, a hand lower and wider, so that two blades always read as two.
const twin = (p, apart) => {
  // Blows that fall straight ahead keep a shoulder's width between the fists.
  if (apart) p[AT.R] = min(p[AT.R], -.1);
  for (let n = 0; n < 3; n++) { p[AT.L + n] = p[AT.R + n] + [-.1, -.2, -.12][n]; p[AT.l + n] = p[AT.r + n] - [.32, .26, 0][n]; }
  // Reaching far across and down, a straight arm would sink into the ribs.
  if (p[AT.L] > .4) p[AT.L + 1] = max(p[AT.L + 1], -.7);
  return p;
};
// Axial turns through load, impact and follow-through for the club's two-handed grip.
const CLUB_ROLL = {
  right: [1.6, 0, .55], left: [.5, -.05, .2], heavy: [1, .25, .3], thrust: [.85, -.15, -.3],
  spin: [.1, 0, 0], scoop: [0, .55, 3.1], mow: [.2, 0, 0], dive: [.4, .3, 0], raise: [.5, 2.75, 2.25],
};
const keys = {};
for (const id in GUARD) {
  keys[id] = {};
  for (const name in CUTS) keys[id][name] = CUTS[name].map((k, phase) => {
    const p = plan({ look: [0, 0, 0], hold: 0, ...k }, READY[id]);
    if (id === "oni") {
      // The club needs both hands and a wider base.
      // Drawn back past the right shoulder the grip is out of the left hand's reach: it joins on the way down.
      if (!["cast", "heavy"].includes(name)) p[AT.hold] = name === "right" && phase === 0 ? .4 : 1;
      if (name === "right" && phase === 2) p[AT.R + 2] = .7;
      if (name !== "cast") p[AT.slip] = -.06;
      p[AT.F] += .07; p[AT.G] += .07; p[AT.hips + 1] -= .02;
      // The club stays on the shoulder while the free hand throws.
      if (name === "cast") { plan2(p, "R", ...GUARD.oni.slice(AT.R, AT.R + 3)); p[AT.R] -= .12; plan2(p, "r", GUARD.oni[AT.r] + p[AT.turn + 1] + p[AT.bend + 1], .75, 3.16); }
      // The iron is readied upright beside the right ear, so his own arms never hide his face.
      if (phase === 0 && ["chop", "stomp", "dive"].includes(name)) {
        if (name === "dive") { plan2(p, "R", -.42, .62, .42); p[AT.hold] = .5; }
        else plan2(p, "R", -.16, name === "chop" ? .5 : .62, .3);
        plan2(p, "r", -.25, 1.8, 0);
      }
      if (name === "right" && phase === 0) plan2(p, "R", -.38, .3, .4);
      // Keep the left elbow wide until the butt swings into reach.
      if (name === "thrust" && phase === 0) { plan2(p, "R", -.15, -.5, .35); plan2(p, "r", -1, .2); plan2(p, "L", -.4, -.38, .08); p[AT.hold] = .4; }
      if (name === "heavy" && phase === 0) { plan2(p, "R", -.95, .34, .25); plan2(p, "r", -2.5, .8, 0); }
      if (name === "raise" && phase === 0) { plan2(p, "R", .3, -.45, .78); plan2(p, "r", .1, -.45); plan2(p, "L", -.42, -.35, .18); }
      if (name === "raise" && phase !== 0) { p[AT.hold] = 0; p[AT.curl] = 1; plan2(p, "R", -.1, .92, .14); plan2(p, "L", -.62, -.3, .3); }
      if (name === "scoop" && phase === 2) { p[AT.hold] = 0; p[AT.curl] = 1; plan2(p, "R", -.45, .56, .56); plan2(p, "r", -1.2, .7); }
      if (CLUB_ROLL[name]) p[AT.r + 2] = CLUB_ROLL[name][phase];
      // It takes the whole back to start the iron moving, and to stop it.
      if ((name === "mow" || name === "spin") && phase === 0) plan2(p, "R", -.2, name === "mow" ? -.4 : -.25, .6);
      if (name === "left" && phase === 2) { p[AT.turn + 1] = -.12; p[AT.bend + 1] = -.2; plan2(p, "R", -.24, -.3, .7); p[AT.r] = -2; }
      else if (name !== "raise" && name !== "cast" && phase !== 1) { p[AT.hips + 1] -= .05; p[AT.turn + 1] *= 1.3; p[AT.bend + 1] *= 1.15; }
    }
    // His long sleeve would cover the mask, so the free arm balances instead.
    if (id === "kitsune" && name === "chop" && k === CUTS[name][0]) { p[AT.hold] = 0; plan2(p, "L", -.12, -.3, .72); }
    if (id === "kitsune" && name === "dive") { p[AT.hold] = 0; plan2(p, "L", ...(k === CUTS[name][0] ? [-.55, -.1, .5] : [-.6, -.35, -.1])); }
    if (id === "miko") {
      // Held at the balance point the rear half would sweep through her own body, so every swing slides to a one-handed grip near the butt.
      if (["right", "left", "spin", "scoop", "mow", "rise", "thrust", "chop"].includes(name)) {
        p[AT.hold] = 0; p[AT.slip] = .52;
        if (k === CUTS[name][1] && !["thrust", "rise", "chop"].includes(name)) { plan2(p, "R", -.32, -.2, .68); plan2(p, "r", .32, name === "scoop" ? .3 : -.1); }
        if (k === CUTS[name][2] && ["right", "spin", "mow"].includes(name)) plan2(p, "R", .32, name === "spin" ? -.2 : -.4, .76);
        if (k === CUTS[name][0] && (name === "mow" || name === "rise")) { plan2(p, "R", -.5, name === "mow" ? -.3 : -.6, .34); p[AT.r] = -2.95; }
        // Called down from high overhead, clear of the hip.
        if (name === "chop") { plan2(p, "R", ...[[-.34, .8, .2], [-.24, 0, .86], [-.2, -.5, .74]][CUTS[name].indexOf(k)]); plan2(p, "L", ...[[-.6, .3, .5], [-.62, -.2, -.05], [-.66, -.35, -.2]][CUTS[name].indexOf(k)]); p[AT.curl] = .1; }
        if (k === CUTS[name][2] && name === "rise") { p[AT.turn + 1] = .1; p[AT.bend + 1] = .12; plan2(p, "R", -.5, .7, .32); plan2(p, "r", -.15, 1.25); }
        if (k === CUTS[name][2] && name === "thrust") { plan2(p, "R", -.6, -.12, .72); p[AT.r] = .34; }
      }
      if (k === CUTS[name][0] && (name === "right" || name === "spin")) p[AT.R + 2] = .55;
      if (name === "cast" || name === "fling") { plan2(p, "R", -.42, -.55, .34); plan2(p, "r", -.25, 1.42, 0); }
      if (name === "raise") { plan2(p, "R", ...(k === CUTS[name][0] ? [-.36, -.4, .52] : [-.12, .68, .62])); plan2(p, "r", -.1, 1.45, 0); }
      if (name === "pray") p[AT.r + 1] = 1.6;
      if (name === "beam") {
        // Staff level at her side, palm out.
        const load = k === CUTS[name][0];
        p[AT.hold] = p[AT.curl] = 0; plan2(p, "R", ...(load ? [-.4, .1, .4] : [-.55, -.22, .62])); plan2(p, "r", ...(load ? [-.1, 1.2, 0] : [.12, .16, 0]));
        plan2(p, "L", ...(load ? [.05, .1, .55] : [.16, .06, .96])); plan2(p, "l", -.4, load ? -.2 : -.75, 0);
      }
      if (name === "rise" && k === CUTS[name][1]) { plan2(p, "R", -.4, -.2, .72); plan2(p, "r", .1, .5); }
      // Her strides stay inside the hem: a wide or deep stance would blow the skirt up like a bell.
      p[AT.hips + 1] = max(-.11, p[AT.hips + 1] * .6);
      for (const f of ["F", "G"]) { p[AT[f]] = min(.12, p[AT[f]] * .8); p[AT[f] + 1] *= .4; p[AT[f] + 2] *= .6; }
    }
    if (id === "tengu") {
      p[AT.hold] = 0; p[AT.curl] = 1;
      if (name === "rise" && k === CUTS[name][2]) { plan2(p, "R", -.34, .74, .36); plan2(p, "r", .1, 1.2, -2.4); }
      if (name === "raise" && k !== CUTS[name][0] || k === CUTS[name][0] && ["chop", "dive", "stomp"].includes(name)) { p[AT.R] = -.36; p[AT.r] = -.3; }
      // The second blade mirrors the first unless the left hand has its own part.
      if (name !== "right" && name !== "thrust" && name !== "cast") twin(p, ["chop", "stomp", "dive", "beam", "raise", "pray", "plant", "heavy", "pierce"].includes(name));
      if (name === "thrust" || name === "right") { plan2(p, "L", -.5, -.42, -.12); plan2(p, "l", -2.4, .05, 0); }
      if (name === "cast") { plan2(p, "l", 0, .1, 0); if (k === CUTS[name][0]) { plan2(p, "L", -.66, -.02, -.1); plan2(p, "l", -1.9, .45, 0); } }
    }
    return p;
  });
}
// A blade in each hand meets in front: raise both outward, cross at contact.
keys.tengu.left = keys.tengu.right.map((p, n) => {
  const q = p.slice();
  q[AT.turn + 1] = q[AT.bend + 1] = [-.1, 0, .1][n];
  q[AT.R] = [-.66, .1, .55][n];
  if (!n) { q[AT.R + 1] = .02; q[AT.R + 2] = -.1; }
  return twin(q);
});

const DASH = plan({ hips: [0, -.27, .06], turn: [.42, -.5, 0], bend: [.4, -.12, 0], look: [-.05, 0, 0], F: [.12, .02, -.62, .3, .95], G: [.11, 0, .42, .05, 0] });
const SWEPT = { kitsune: { R: [-.35, -.42, -.55], r: [-2.8, .06, 0], L: [-.4, -.3, -.5], curl: .5 }, oni: { slip: .07, R: [-.45, -.18, .39], r: [-2.83, .54, 1.8], L: [-.5, -.4, .2], curl: 1 },
  tengu: { R: [-.45, -.35, -.55], r: [-2.75, .1, 0], L: [-.45, -.35, -.55], l: [-2.75, .1, 0], curl: 1 }, miko: { R: [-.57, -.39, .64], r: [-.16, 1.4, 0], L: [-.36, -.74, .2], curl: .3 } };
const FALL = { kitsune: { R: [-.55, -.2, .25], r: [-1.1, .25, 0], L: [-.7, .05, .2], curl: .1 }, oni: { slip: .07, R: [-.3, .25, .55], r: [-2.8, .85, 3.1], L: [-.7, .0, .3], curl: .6 },
  tengu: { R: [-.65, -.05, .1], r: [-1.5, .15, 0], L: [-.65, -.05, .1], l: [-1.5, .15, 0], curl: 1 }, miko: { R: [-.45, -.1, .5], r: [-.45, 1.7, 0], L: [-.65, .05, .3], curl: 0 } };
const KNEEL = { kitsune: { r: [-.3, -.42, 0] }, oni: { slip: -.06, R: [-.1, -.5, .5], r: [-.25, 1.1, 0] }, tengu: { hips: [0, -.52, -.05], r: [-.5, -.3, 0], l: [-.5, -.3, 0], curl: 1 }, miko: { hips: [0, -.3, -.03], R: [-.61, -.3, .61], r: [0, 1.55, 0], F: [.09, 0, -.3, .1, .8], G: [.08, 0, 0, .1, 0] } };
const dashes = {}, falls = {}, knees = {};
for (const id in GUARD) {
  dashes[id] = plan(SWEPT[id], plan({}, DASH));
  falls[id] = plan({ hips: [0, .02, 0], turn: [.05, -.2, 0], bend: [.1, 0, 0], ...FALL[id] }, GUARD[id]);
  knees[id] = plan({ ...KNEEL[id] }, plan({ hips: [0, -.4, -.05], turn: [.15, -.1, 0], bend: [.5, .1, 0], look: [.3, 0, 0], R: [-.1, -.62, .45], r: [0, -.75, 0], L: [-.12, -.34, .66], hold: 0, curl: .5, F: [.13, 0, -.42, .1, .95], G: [.15, 0, .24, .1, 0] }, GUARD[id]));
}

// Victory: `up` is a salute that rises and settles once.
const WIN = {
  kitsune: up => ({ hips: [0, -.015, 0], turn: [0, -.28, 0], bend: [-.05, .1 + .2 * up, 0], look: [-.06, .1, .04], R: [-.42, -.66 + .95 * up, .3 + .2 * up], r: [-.95 + .5 * up, -.5 + 1.75 * up, 0], L: [-.02, -.74, .3], l: [.5, 0, 0], curl: .8, F: [.12, 0, -.08, .55, 0], G: [.1, 0, .1, .15, 0] }),
  oni: up => ({ hips: [0, -.16, 0], turn: [0, 0, 0], bend: [.02 - .16 * up, 0, 0], look: [.03 - .3 * up, 0, 0], R: [.36, -.48, .7], r: [.1, -1.54, 3], slip: -.06, hold: 1, curl: 1, F: [.36, 0, -.02, .5, 0], G: [.36, 0, .02, .5, 0] }),
  tengu: up => ({ hips: [0, -.02, 0], turn: [0, -.12, 0], bend: [-.04 - .08 * up, 0, 0], look: [-.05, .06, 0], R: [-.34 - .18 * up, -.66 + .86 * up, .3 + .12 * up], r: [-.9 + .15 * up, -.4 + 1.1 * up, 0], L: [-.34 - .18 * up, -.66 + .86 * up, .3 + .12 * up], l: [-.9 + .15 * up, -.4 + 1.1 * up, 0], curl: 1, F: [.12, 0, -.07, .4, 0], G: [.1, 0, .08, .2, 0] }),
  miko: up => ({ hips: [0, -.01, 0], turn: [0, -.05, 0], bend: [-.02, .05, .02], look: [-.02, .08, .1], R: [-.3, -.6 + .16 * up, .5], r: [0, 1.54, 0], L: [-.42, -.12 + .32 * up, .5], l: [1.2, .35, 0], curl: .05, F: [.07, 0, -.03, .16, 0], G: [.07, 0, .03, .1, 0] }),
};

// Metres of weapon in front of and behind the main hand.
export const LENGTH = { kitsune: [.966, .16], oni: [1.2725, .308], tengu: [.655, .194], miko: [1.0345, .764] };
// How far behind the main hand the second one holds the shaft.
const APART = { kitsune: .09, oni: .17, miko: .24 };
// Clearance of the shaft from the bare body: the club is thick, the staff has robe and hair to pass.
const CLEAR = { kitsune: [.012, .02], oni: [.07, .035], tengu: [.012, .02], miko: [.05, .1] };
const elevation = [0, 0];
const v = () => new T.Vector3(), q = () => new T.Quaternion();
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), DOWN = new T.Vector3(0, -1, 0);
const euler = new T.Euler(0, 0, 0, "YXZ"), basis = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
const twirl = q(), hipsQ = q(), spineQ = q(), chestQ = q(), clavQ = q(), upperQ = q(), foreQ = q(), rollQ = q(), wristQ = q(), aimQ = q(), tmpQ = q(), tmpR = q(), swordQ = q();
const hipsP = v(), chestP = v(), joint = v(), target = v(), dir = v(), pole = v(), ax = v(), ay = v(), az = v(), gripP = v(), palmP = v(), shaftP = v(), a1 = v(), a2 = v(), handP = v(), aimP = v(), footP = [v(), v()], footQ = [q(), q()];

const turned = (x, y, z, out) => out.setFromEuler(euler.set(x, y, z));
// Orientation whose Z runs along `forward` with Y as close to `up` as possible.
function frame(forward, up, out) {
  az.copy(forward).normalize();
  ax.crossVectors(up, az).normalize();
  ay.crossVectors(az, ax);
  return out.setFromRotationMatrix(basis.makeBasis(ax, ay, az));
}
// Weapon orientation from inward azimuth, elevation and edge roll; roll 0 keeps the spine on top.
function weapon(i, azimuth, elevation, roll, out) {
  const s = -i, x = sin(azimuth) * s, z = cos(azimuth);
  a1.set(x * cos(elevation), sin(elevation), z * cos(elevation));
  a2.set(-x * sin(elevation), cos(elevation), -z * sin(elevation));
  frame(a1, a2, out);
  if (roll) out.multiply(tmpR.setFromAxisAngle(Z, roll * s));
  return out.premultiply(twirl);
}

// Two-bone IK in root space. `bend` +1 folds like a knee, -1 like an elbow; `b1`, `b2` absorb the small bone offsets.
function reach(parentQ, origin, goal, toward, upper, lower, l1, l2, b1, b2, bend, upperOut, lowerOut) {
  dir.subVectors(goal, origin);
  // Elbows and knees stop at about 146 degrees of flexion.
  const d = clamp(dir.length(), sqrt(l1 * l1 + l2 * l2 - 1.66 * l1 * l2), (l1 + l2) * .9985);
  dir.normalize();
  const fold = Math.acos(clamp((d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1));
  const lean = b1 + bend * Math.atan2(l2 * sin(fold), l1 + l2 * cos(fold));
  ay.copy(dir).negate();
  az.copy(toward).multiplyScalar(bend).addScaledVector(ay, -ay.dot(toward) * bend).normalize();
  ax.crossVectors(ay, az);
  upperOut.setFromRotationMatrix(basis.makeBasis(ax, ay, az)).multiply(tmpR.setFromAxisAngle(X, -lean));
  upper.quaternion.copy(tmpR.copy(parentQ).invert().multiply(upperOut));
  lower.rotation.set(bend * fold - b2 + b1, 0, 0);
  lowerOut.copy(upperOut).multiply(lower.quaternion);
}

// How far a point of a limb with radius r sits inside the ribs or the head: moves `push` outward by that much. Chest frame.
function outside(a, p, r, push) {
  const rows = a.trunk, y = p.y + a.chest;
  let n = 1;
  if (y > rows[2][0] && y < rows[rows.length - 1][0]) {
    while (rows[n][0] < y) n++;
    const lo = rows[n - 1], hi = rows[n], k = (y - lo[0]) / (hi[0] - lo[0]), z = p.z - .012;
    const w = mix(lo[1], hi[1], k) + r, d = mix(lo[z > 0 ? 2 : 3], hi[z > 0 ? 2 : 3], k) + r, m = Math.hypot(p.x / w, z / d);
    if (m < 1) { const s = (1 - m) / max(m, .3); push.x += p.x * s; push.z += z * s; }
  }
  const hy = p.y - a.skull + a.chest - a.head * .27, reach = a.head * .42 + r, gap = Math.hypot(p.x, hy, p.z);
  if (gap < reach) { const s = (reach - gap) / max(gap, .05); push.x += p.x * s; push.y += hy * s; push.z += p.z * s; }
}
// With shoulder and hand fixed the elbow can still circle: roll it off the ribs and the head. All in the chest frame.
const base = v(), elbow = v(), along = v(), sample = v(), push = v();
function clear(a, from, to, toward, thick) {
  along.subVectors(to, from);
  const l1 = a.upper, l2 = a.fore, far = clamp(along.length(), .05, (l1 + l2) * .9985);
  along.normalize();
  const x = (far * far + l1 * l1 - l2 * l2) / (2 * far), h = sqrt(max(0, l1 * l1 - x * x));
  base.copy(from).addScaledVector(along, x);
  if (h < .01) return;
  for (let n = 0; n < 10; n++) {
    toward.addScaledVector(along, -toward.dot(along)).normalize();
    elbow.copy(base).addScaledVector(toward, h);
    push.set(0, 0, 0);
    for (const k of [.6, .8, 1]) outside(a, sample.lerpVectors(from, elbow, k), thick, push);
    for (const k of [.3, .6, .85]) outside(a, sample.lerpVectors(elbow, to, k), thick, push);
    toward.multiplyScalar(h).add(push.multiplyScalar(.6));
  }
}

// Carry the whole grip outward until neither the shaft nor the second hand on it touches the body,
// yet never so far that the second hand, `apart` behind the first, runs out of arm.
function steer(a, hand, aim, front, rear, [thick, behind], held, apart) {
  for (let n = 0; n < 6; n++) {
    if (held) {
      sample.set(a.shoulder[0], a.shoulder[1] - a.chest, a.shoulder[2] + .012).sub(hand).addScaledVector(aim, apart);
      hand.addScaledVector(sample, held * max(0, 1 - .94 * (a.upper + a.fore) / sample.length()));
    }
    push.set(0, 0, 0);
    outside(a, hand, .04 * a.build.arm, push);
    for (let s = .25; s < front; s += .15) outside(a, sample.copy(hand).addScaledVector(aim, s), s > .3 ? thick : .012, push);
    outside(a, sample.copy(hand).addScaledVector(aim, -rear), behind, push);
    for (const s of held ? [apart, rear * .5] : [rear * .75, rear * .5, rear * .25]) outside(a, sample.copy(hand).addScaledVector(aim, -s), behind + .05 * held * a.build.arm, push);
    hand.add(push.multiplyScalar(.55));
  }
}

function gait(a, r, k, stride) {
  // Soles move back exactly as fast as the body moves forward while they carry it.
  const P = r.cycle / TAU, long = (a.thigh + a.shin) * r.reach, half = long / 2 / P;
  let th = (stride - k * PI) % TAU;
  if (th > PI) th -= TAU; else if (th < -PI) th += TAU;
  if (abs(th) <= half) {
    const push = ease(th, half * .35, half);
    return [-th * P, .05 * push, .55 * push - .16 * (1 - ease(th, -half, -half * .55))];
  }
  const s = ((th < 0 ? th + TAU : th) - half) / (TAU - 2 * half), T0 = (TAU - 2 * half) * -P, h1 = s * s * (3 - 2 * s);
  const z = -long / 2 + long * h1 + T0 * (s * (1 - s) ** 2 - s * s * (1 - s));
  return [z, .05 * (1 - s) ** 3 + r.lift * sin(PI * s ** .8), mix(.55, -.16, ease(s, .45, 1)) + r.kick * sin(PI * clamp(s * 1.4))];
}

// Quadratic through the three poses; the curve may dip below a planted foot, the foot may not.
const three = (p, a, b, c, d) => {
  for (let n = 0; n < size; n++) p[n] = a[n] * (1 - d) * (1 - 2 * d) + b[n] * 4 * d * (1 - d) + c[n] * d * (2 * d - 1);
  p[AT.F + 1] = max(0, p[AT.F + 1]); p[AT.G + 1] = max(0, p[AT.G + 1]);
  return p;
};

export function pose(rig, b, dt, finale = 0, title = null) {
  const { heroId, anatomy: a, root, hips, spine, chest, neck, head, limbs, sword, blade, sword2, blade2 } = rig;
  const motion = b.move, t = b.elapsed, weight = heroId === "oni" ? 1.25 : heroId === "tengu" ? .76 : 1;
  const legs = (a.thigh + a.shin) / .822, arms = a.upper + a.fore, guard = GUARD[heroId];

  // State weights.
  const air = min(1, b.y * 4), tuck = air * T.MathUtils.smoothstep(b.vy, -6, 5), brace = sin(PI * b.brace / .14);
  const p = motion ? min(1, motion.age / motion.duration) : 0, offset = motion ? motion.age - motion.windup : 0, windup = motion?.windup || .1;
  const arc = min(.094 * weight, windup * .62), vfx = motion?.vfx || "";
  const amount = motion ? ease(motion.age, 0, min(.074, windup * .5)) * (1 - ease(p, .61, 1)) : 0;
  const charge = motion?.cost ? sin(PI * min(1, motion.age / motion.windup)) : 0;
  const hurt = b.recoil ? sin(PI * (b.recoil / .25) ** 3) : 0, away = (b.away ?? 0) - root.rotation.y;
  const since = (b.hero?.dashWait ?? .78) - b.dashWait;
  const dash = ease(since, 0, .038) * (1 - ease(since, .146, .296)), brake = ease(since, .14, .2) * (1 - ease(since, .2, .36));
  const plant = motion?.step ? ease(abs(offset), 0, .1) : 1;
  const running = b.running * (1 - dash) * plant * (1 - air) * (1 - .78 * brace);
  const rest = max(0, 1 - running - amount - air - dash - hurt), breath = sin(t * 3 / weight);

  root.position.set(b.x, b.y, b.z);
  const turn = b.facing - root.rotation.y;
  root.rotation.y += Math.atan2(sin(turn), cos(turn)) * (motion?.contact ? 1 : 1 - Math.exp(-dt * (motion ? 48 : 19)));

  // Compose the plan.
  const now = rig.scratch ??= guard.slice();
  for (let n = 0; n < size; n++) now[n] = guard[n];
  now[AT.hips + 1] += .006 * breath; now[AT.bend] += .018 * breath; now[AT.R + 1] += .012 * breath; now[AT.L + 1] += .014 * sin(t * 3 / weight - .5);
  now[AT.look + 1] += .05 * sin(t * .9);
  if (heroId === "oni") {
    // The club settles a beat after the chest. Counter-rotate the grip about the shoulder.
    const dip = sin((t - .12) * 3 / weight);
    now[AT.r + 1] += .021 * dip;
    now[AT.R + 1] += .43 * brace + .055 - .025 * dip;
  } else now[AT.r + 1] += .02 * sin(t * 1.7) * (heroId === "miko" ? .2 : 1);
  if (heroId === "miko") now[AT.r + 1] += .25 * brace;
  if (title?.portrait) {
    if (heroId === "kitsune") now[AT.r] = 0;
    if (heroId === "tengu") now[AT.l + 1] = -1.35;
  }
  if (running) {
    // The battle counts stride for a 2.732 m cycle.
    const r = heroId === "miko" && motion ? MIKO_STEP : RUN[heroId], s = b.stride * 2.732 / r.cycle, m = rig.run ??= guard.slice(), swing = sin(s) * r.sway;
    for (let n = 0; n < size; n++) m[n] = guard[n];
    plan2(m, "hips", .016 * swing, -r.low - r.bob * cos(2 * s), .03);
    plan2(m, "turn", r.lean * .35, -.15 * swing, -.045 * swing);
    plan2(m, "bend", r.lean * .75, .3 * swing, .05 * swing);
    plan2(m, "look", .04 - .4 * max(0, r.lean - .3), 0, 0);
    plan2(m, "R", ...r.R); plan2(m, "r", ...r.r);
    m[AT.R + 2] -= .1 * swing; m[AT.R + 1] += .03 * cos(2 * s);
    if (r.L) { plan2(m, "L", ...r.L); plan2(m, "l", ...r.l); m[AT.L + 2] += .1 * swing; }
    else { plan2(m, "L", .02 - .1 * swing, -.56 - .14 * swing, .22 - r.pump * sin(s) * 1.35); m[AT.curl] = heroId === "miko" ? .3 : .85; m[AT.l] = .2; }
    for (const k of [0, 1]) {
      const [z, y, pitch] = gait(a, r, k, s);
      plan2(m, k ? "G" : "F", r.wide / legs, y / legs, (z + .035) / legs, .06, pitch);
    }
    if (r === RUN.miko) m[AT.L + 2] += .2;
    blend(now, m, running);
  }
  if (air) {
    const f = rig.fall ??= falls[heroId].slice();
    for (let n = 0; n < size; n++) f[n] = falls[heroId][n];
    // A long skirt hides small steps; a high knee would lift it off the legs.
    const free = heroId === "miko" ? .45 : 1;
    plan2(f, "F", .12, .03 + .3 * tuck * free, (-.2 + .06 * tuck) * free, .2, .75 - .3 * tuck);
    plan2(f, "G", .12, .06 + .42 * tuck * free, .1 + .1 * tuck * free, .1, .35);
    f[AT.bend] += .28 * tuck;
    blend(now, f, air);
  }
  blend(now, dashes[heroId], dash);
  now[AT.hips + 1] -= .16 * brace + .05 * brake; now[AT.bend] += .26 * brace - .3 * brake; now[AT.hips + 2] -= .1 * brake; now[AT.turn] += .1 * brace;
  if (hurt) {
    if (b.kneel) blend(now, knees[heroId], hurt);
    else {
      now[AT.bend] += .62 * hurt * cos(away); now[AT.bend + 2] -= .5 * hurt * sin(away); now[AT.look] += .3 * hurt * cos(away);
      now[AT.hips + 1] -= .12 * hurt; now[AT.hips + 2] += .1 * hurt * cos(away); now[AT.hips] += .1 * hurt * sin(away);
      for (const n of ["R", "L"]) { now[AT[n]] -= .4 * hurt; now[AT[n] + 1] += .35 * hurt; }
      now[AT.hold] *= 1 - hurt;
    }
  }
  let spin = 0;
  if (motion) {
    const style = VARY[heroId][motion.name] ?? STYLE[vfx] ?? "right", set = keys[heroId][style], act = rig.act ??= guard.slice();
    let d = ease(offset, -arc * .8, arc * .8);
    if (motion.hitInterval) d = .5 - .5 * cos(PI * clamp(offset / motion.hitInterval + .5, 0, (motion.hits ?? 1)));
    if (style === "right" && (vfx === "flurry") && heroId === "tengu") {
      // Alternating blades: the left one is through its cut whenever the right one lands.
      three(act, ...keys.tengu.left, d);
      const other = rig.other ??= guard.slice();
      three(other, ...keys.tengu.left, .5 - .5 * cos(PI * clamp(offset / motion.hitInterval + 1, 0, motion.hits + 1)));
      for (const n of ["L", "l"]) for (let c = 0; c < 3; c++) act[AT[n] + c] = other[AT[n] + c];
      act[AT.turn + 1] += .35 * (d * 2 - 1); act[AT.bend + 1] += .3 * (d * 2 - 1);
    } else three(act, ...set, d);
    act[AT.hips + 1] -= .05 * charge;
    act[AT.R + 1] += .012 * charge * sin(t * 60);
    blend(now, act, amount);
    // Let the free wrist arc above the sash as it crosses back from the far side.
    if (heroId === "miko" && style === "scoop") now[AT.L + 1] += .34 * amount * (1 - amount);
    if (style === "spin" || style === "reel" || vfx === "flurry" && motion.arc === -1) {
      spin = TAU * ease(offset, -windup * .84, .018);
      if (motion.hits > 1) spin += TAU * ease(offset, .018, motion.hitInterval * (motion.hits - 1));
      if (motion.name === "lllh") spin = -spin;
      now[AT.hips + 1] += .07 * sin(spin / 2) ** 2;
    }
  }

  // Interrupted poses settle within 50 ms; contact always owns its frame.
  if (rig.lastMove !== motion && rig.shown && !finale) { rig.from = rig.shown.slice(); rig.fromSpin = Math.atan2(sin(rig.spin), cos(rig.spin)); rig.since = t; }
  rig.lastMove = motion;
  if (rig.from && !finale) {
    const k = 1 - ease(t - rig.since, -.008, .05);
    if (k && !motion?.contact) { blend(now, rig.from, k); spin += rig.fromSpin * k; } else rig.from = null;
  }
  const k = finale > 0 ? ease(finale, 0, .4) : 0;
  const margin = heroId === "oni" ? .1 - .15 * k : .1;
  if (k) {
    const up = ease(finale, .32, .82) - ease(finale, .87, 1.36), win = plan({ hold: 0, ...WIN[heroId](up) }, guard);
    if (heroId === "oni") win[AT.R + 1] -= .12 * up;
    win[AT.bend] += .015 * sin(finale * 4); win[AT.look + 1] += .035 * cos(finale * 3);
    blend(now, win, k);
    root.position.y *= 1 - k;
    root.rotation.y += Math.atan2(sin(b.facing - root.rotation.y), cos(b.facing - root.rotation.y)) * k;
    spin = Math.atan2(sin(spin), cos(spin)) * (1 - k);
  }
  // Let the free hand lift off the staff before following the elbow.
  if (heroId === "miko" && rig.shown && !motion && !finale) {
    const follow = 1 - Math.exp(-dt * 36);
    for (let i = AT.L; i < AT.L + 3; i++) now[i] = mix(rig.shown[i], now[i], follow);
  }
  const shown = rig.shown ??= now.slice();
  for (let n = 0; n < size; n++) shown[n] = now[n];
  rig.spin = spin;
  const g = (name, n = 0) => now[AT[name] + n];

  // Pelvis and spine.
  twirl.setFromAxisAngle(Y, spin);
  hipsP.set(g("hips") * legs, a.pelvis + g("hips", 1) * legs, g("hips", 2) * legs).applyQuaternion(twirl);
  turned(g("turn"), g("turn", 1), g("turn", 2), hipsQ).premultiply(twirl);
  limbs.forEach(({ i }, k) => {
    const n = k ? "G" : "F", flat = g(n, 1) < .004 && !air;
    turned(g(n, 4), i * g(n, 3), 0, footQ[k]).premultiply(twirl);
    footP[k].set(i * g(n), g(n, 1), g(n, 2)).multiplyScalar(legs).applyQuaternion(twirl);
    // Pitch about the ball or the heel, so a raised heel never drives the toes into the ground.
    const [heel, toe] = a.foot, pivot = g(n, 4) > 0 ? toe * .5 : -heel - toe * .42;
    target.set(0, -a.ankle, pivot + toe * .42);
    a1.set(0, 0, pivot).applyQuaternion(tmpQ.setFromAxisAngle(Y, i * g(n, 3)).premultiply(twirl)).add(footP[k]);
    footP[k].copy(a1).sub(target.applyQuaternion(footQ[k]));
    if (flat || g(n, 1) < .05 && !air) {
      // Never ask a leg for more than its length: sink the pelvis instead.
      a1.set(i * a.hipW, a.ankle + a.shin + a.thigh - a.pelvis, 0).applyQuaternion(hipsQ).add(hipsP).sub(footP[k]);
      const span = (a.thigh + a.shin) * .992, top = sqrt(max(.01, span * span - a1.x * a1.x - a1.z * a1.z));
      hipsP.y -= max(0, a1.y - top);
    }
  });
  hips.position.copy(hipsP);
  hips.quaternion.copy(hipsQ);
  const bx = g("bend"), by = g("bend", 1), bz = g("bend", 2);
  turned(bx * .42, by * .36, bz * .42, spine.quaternion);
  turned(bx * .58, by * .64, bz * .58, chest.quaternion);
  spineQ.copy(hipsQ).multiply(spine.quaternion);
  chestQ.copy(spineQ).multiply(chest.quaternion);
  chestP.copy(chest.position).applyQuaternion(spineQ).add(a1.copy(spine.position).applyQuaternion(hipsQ)).add(hipsP);
  // The head keeps looking ahead; the neck takes a third of the turn.
  turned(g("look"), g("look", 1), g("look", 2), aimQ).premultiply(twirl);
  tmpQ.copy(chestQ).invert().multiply(aimQ);
  neck.quaternion.identity().slerp(tmpQ, .34);
  head.quaternion.copy(neck.quaternion).invert().multiply(tmpQ);
  const strain = 2 * Math.acos(min(1, abs(head.quaternion.w)));
  if (strain > .8) head.quaternion.slerp(tmpR.identity(), 1 - .8 / strain);

  // Arms. The weapon hand is solved first so the free hand can close on the same grip.
  // A half-closed grip would drag the free hand past the face, so it commits late.
  const hold = rig.hold = heroId === "oni" ? ease(g("hold"), .75, .97) : ease(g("hold"), .6, .9);
  let slide = 0;
  for (const k of [0, 1]) {
    const limb = limbs[k], { i, clav, arm, hand, cap, roll, wrist, curl, grip, tip, thumb, plate } = limb, n = k ? "L" : "R", armed = !k || sword2, scale = a.hand / .178;
    // Aim from the resting shoulder, so shrugging does not drag the hand along.
    a1.set(i * a.shoulder[0], a.shoulder[1] - a.chest, a.shoulder[2] + .012);
    target.set(-i * g(n), g(n, 1), g(n, 2)).multiplyScalar(arms).add(a1).applyQuaternion(chestQ).add(chestP);
    if (armed) {
      // Neither end of the weapon may pass through the ground.
      const m = n.toLowerCase(), high = target.y - .06 + root.position.y, slip = g("slip"), front = LENGTH[heroId][0] + slip, rear = LENGTH[heroId][1] - slip;
      let lift = g(m, 1);
      lift = max(lift, -Math.asin(clamp((high - margin) / front)));
      // The long staff slides up through the grip; shorter hilts tip forward instead.
      if (!k) slide = slip;
      if (heroId === "miko") slide += max(0, rear * sin(lift) - high - .05) / max(.3, sin(lift));
      else if (lift > 0 && lift < PI / 2) lift = min(lift, max(.6, Math.asin(clamp((high + .06) / rear))));
      elevation[k] = lift;
      weapon(i, g(m), lift, g(m, 2), swordQ);
      tmpQ.copy(chestQ).invert();
      target.sub(chestP).applyQuaternion(tmpQ);
      aimP.set(0, 0, 1).applyQuaternion(swordQ).applyQuaternion(tmpQ);
      steer(a, target, aimP, front, rear, CLEAR[heroId], sword2 ? 0 : hold, APART[heroId]);
      target.applyQuaternion(chestQ).add(chestP);
    }
    gripP.set(-i * PALM[0] * scale, -PALM[1] * scale, .004);
    const joined = k && hold && !sword2;
    if (joined) {
      // Lower hand on the same shaft, palm around it.
      weapon(-1, g("r"), elevation[0], g("r", 2), aimQ);
      shaftP.copy(rig.gripAt).add(a2.set(0, 0, -APART[heroId]).applyQuaternion(aimQ));
      target.lerp(a1.copy(shaftP).sub(a2.copy(gripP).applyQuaternion(aimQ)), hold);
    }
    // The wrist stops at its joint limit and takes the palm off the shaft: solve again from where the palm ended up.
    for (let pass = joined ? 6 : 1; pass--;) {
      // The shoulder blade follows the hand: up when it rises, forward around the ribs when it crosses the body.
      tmpQ.copy(chestQ).invert();
      handP.copy(target).sub(chestP).applyQuaternion(tmpQ);
      if (!armed) {
        // The free hand travels between poses in a straight line; the line may cross the ribs, the hand may not.
        push.set(0, 0, 0);
        outside(a, handP, .04 * a.build.arm, push);
        handP.addScaledVector(push, 1 - hold);
        target.copy(handP).applyQuaternion(chestQ).add(chestP);
      }
      a1.set(i * a.shoulder[0], a.shoulder[1] - a.chest, a.shoulder[2] + .012).sub(handP).multiplyScalar(-1 / arms);
      const inward = -i * a1.x, up = a1.y, ahead = a1.z, high = ease(up, -.1, .6), across = ease(inward, .15, .75);
      clav.rotation.set(0, -i * (.2 * clamp(ahead + .1, -.4, 1) + .34 * across * ease(ahead, 0, .5)), i * (.42 * clamp(up + .2, 0, 1) - .03));
      clavQ.copy(chestQ).multiply(clav.quaternion);
      a2.copy(arm.position).applyQuaternion(clav.quaternion).add(clav.position);
      pole.set(i * mix(mix(.5, .95, high), .25, across * (1 - high)), mix(-.8, -.3, high), mix(mix(-.42, -.05, high), .35, across));
      if (k && heroId === "oni" && !finale) pole.lerp(a1.set(-.05, pole.y, .4), rest);
      clear(a, a2, handP, pole, .036 * a.build.arm);
      pole.applyQuaternion(chestQ);
      joint.copy(a2).applyQuaternion(chestQ).add(chestP);
      reach(chestQ, joint, target, pole, arm, hand, a.upper, a.fore, 0, 0, -1, upperQ, foreQ);
      arm.quaternion.copy(tmpR.copy(clavQ).invert().multiply(upperQ));
      cap.quaternion.setFromAxisAngle(Z, i * BIND).slerp(arm.quaternion, .5);
      if (plate) {
        plate.position.y = arm.position.y - (k ? 0 : .005 * rest * (1 - (finale ? ease(finale, 0, .4) : 0)));
        // The plate always lies along the arm: on top of a level one, and slipping over its back to the outside as it rises, never into the neck.
        ay.set(0, 1, 0).applyQuaternion(arm.quaternion);
        const over = ease(-ay.y, .1, .75), out = clamp(-i * ay.x, 0, 1);
        // The reference turns with the arm so the two never line up: outward for a hanging or a raised arm, up for a level one, over the back in between.
        ax.set(i * (1 - .9 * out), .9 * out * (1 - over), -.1 - .9 * out * over).addScaledVector(ay, -ay.dot(ax)).normalize().multiplyScalar(i);
        plate.quaternion.setFromRotationMatrix(basis.makeBasis(ax, ay, az.crossVectors(ax, ay)));
      }
      if (armed || hold > .5) {
        if (!armed) swordQ.copy(aimQ);
        // Split the needed turn into forearm rotation, wrist and, beyond the joint limits, the grip itself.
        tmpQ.copy(foreQ).invert().multiply(swordQ);
        let twist = 2 * Math.atan2(tmpQ.y, tmpQ.w);
        twist = Math.atan2(sin(twist), cos(twist));
        twist = clamp(twist, -1.65, 1.65);
        roll.rotation.set(0, twist * .55, 0);
        rollQ.setFromAxisAngle(Y, twist);
        wristQ.copy(rollQ).invert().multiply(tmpQ);
        if (wristQ.w < 0) wristQ.set(-wristQ.x, -wristQ.y, -wristQ.z, -wristQ.w);
        const angle = 2 * Math.acos(min(1, wristQ.w)), limit = joined ? .95 : .8;
        if (angle > limit) wristQ.slerp(tmpR.identity(), 1 - limit / angle);
        wrist.quaternion.copy(rollQ).multiply(wristQ);
        if (armed) {
          const w = k ? sword2 : sword;
          w.quaternion.copy(tmpR.copy(wrist.quaternion).invert().multiply(tmpQ));
        }
      } else {
        const twist = g("l") * i;
        roll.rotation.set(0, -twist * .5, 0);
        wrist.quaternion.copy(tmpQ.setFromAxisAngle(Y, -twist)).multiply(tmpR.setFromAxisAngle(Z, i * g("l", 1) * -1));
      }
      palmP.copy(gripP).applyQuaternion(tmpQ.copy(foreQ).multiply(wrist.quaternion)).add(a1.set(0, -a.fore, 0).applyQuaternion(foreQ)).add(a2.set(0, -a.upper, 0).applyQuaternion(upperQ)).add(joint);
      if (pass) target.addScaledVector(a1.subVectors(shaftP, palmP), .6 * hold);
    }
    if (!k) (rig.gripAt ??= v()).copy(palmP);
    const close = armed ? 1 : max(g("curl"), hold);
    curl.rotation.z = -i * close * 1.4; grip.rotation.z = -i * close * 1.45; tip.rotation.z = -i * close * 1.05;
    thumb.rotation.set(close * .6, -i * close * .8, -i * close * .8);
    if (limb.thumbTip) {
      const closed = ease(finale, 0, .4);
      thumb.rotation.y += (k ? .20 : .046) * closed;
      limb.thumbTip.rotation.set(.40 * closed, 0, (k ? 1.16 : -.80) * closed);
    }
    limb.forearm ??= q();
    limb.forearm.copy(foreQ);
  }

  // Legs.
  limbs.forEach((limb, k) => {
    const { i, leg, shin, foot, drape } = limb;
    joint.copy(leg.position).applyQuaternion(hipsQ).add(hipsP);
    pole.set(0, 0, 1).applyQuaternion(tmpQ.setFromAxisAngle(Y, i * g(k ? "G" : "F", 3) * .75 + g("turn", 1) * .25).premultiply(twirl));
    pole.y += .12;
    reach(hipsQ, joint, footP[k], pole, leg, shin, Math.hypot(a.thigh, .004), Math.hypot(a.shin, .012), Math.atan2(-.004, a.thigh), Math.atan2(.012, a.shin), 1, upperQ, foreQ);
    foot.quaternion.copy(tmpR.copy(foreQ).invert().multiply(footQ[k]));
    // Cloth below the knee hangs toward the ground, but never in front of the shin.
    a1.set(0, -1, 0).applyQuaternion(tmpQ.copy(upperQ).invert());
    drape.rotation.set(clamp(Math.atan2(-a1.z, -a1.y) * .85, min(0, shin.rotation.x), max(.1, shin.rotation.x * .92)), 0, 0);
  });

  // Weapon reach stretches toward the struck bell during contact only.
  const cutting = motion && !["cast", "fling", "raise", "pray", "plant", "beam"].includes(VARY[heroId][motion.name] ?? STYLE[vfx]) ? amount * (1 - ease(abs(offset), .009, .09)) : 0;
  const far = clamp(((motion?.contact ?? 1.55) - 1.3) / .8, 0, .5), swell = heroId === "kitsune" || heroId === "tengu" ? .4 : .1;
  for (const w of [blade, blade2]) if (w) {
    w.scale.set(1 + swell * cutting, 1 + swell * cutting, 1 + far * cutting).lerp(one, k);
    w.position.z = .14 * (1 - w.scale.z) + slide;
    w.rotation.z = 0;
  }
  if (heroId === "oni") {
    // The paper hangs from the knot even when the club is turned upside down.
    blade.getWorldQuaternion(tmpQ).invert();
    for (const paper of blade.children) {
      const side = Math.sign(paper.position.x);
      ay.copy(Y).applyQuaternion(tmpQ);
      ay.x = -side * max(.16, -side * ay.x);
      ay.normalize();
      ax.copy(X).addScaledVector(ay, -ay.x);
      if (ax.lengthSq() < .001) ax.copy(Z).addScaledVector(ay, -ay.z);
      ax.normalize();
      paper.quaternion.setFromRotationMatrix(basis.makeBasis(ax, ay, az.crossVectors(ax, ay)));
    }
  }
  drift(rig, { title, t: t + finale, running, air, dash, brake, amount, hurt, rest, spin: k ? 0 : amount * (spin ? 1 : 0), k, vy: b.vy, boost: b.boost, p, up: k ? ease(finale, .2, .7) : 0, stride: b.stride, swing: motion && !k ? amount * (ease(offset, -arc, arc) * 2 - 1) : 0 });
  rig.fitSleeves?.(b.kneel ? 0 : rest * (1 - k));
}
function plan2(p, name, ...values) { const at = AT[name]; for (let n = 0; n < values.length; n++) p[at + n] = values[n]; }

// Hair, ribbons, sleeves, wings and charms: gravity in the parent frame plus a travelling wave.
const down = v();
const portraitSlips = [[-.69, 1.08], [-.64, 1.44], [-.59, .66]];
const slips = [[-.72, 1.48], [-.685, 1.86], [.48, .49]];
function pull(parentQ, x, y, z) { return down.set(x, y, z).applyQuaternion(tmpQ.copy(parentQ).invert()); }
const headQ = q();
function drift(rig, s) {
  const { heroId, limbs, wings, charms, hair, strands, anatomy: a } = rig, { t } = s;
  const wind = clamp(.12 * s.rest + .95 * s.running + 1.25 * s.dash + .5 * s.amount * (1 - s.k) + .3 * s.air, 0, 1.35), wave = (n, speed = 5, size = 1) => sin(t * speed - n) * size;
  headQ.copy(chestQ).multiply(rig.neck.quaternion).multiply(rig.head.quaternion);
  // Air drag: backward along travel, up while falling.
  const lift = clamp(-s.vy * .07, -.25, .9) * s.air;

  if (heroId === "kitsune") {
    // The ponytail points back at rest, so gravity only bends it.
    hair.rotation.set(clamp(.26 * wind + .3 * lift + wave(0, 4, .04) + .12 * s.brake, -.25, .6), -.35 * s.swing + wave(1, 3.1, .05), .1 * s.hurt);
    strands[1].rotation.set(clamp(.4 * wind + .4 * lift + wave(.9, 5, .06), -.3, .8), -.3 * s.swing + wave(1.7, 3.4, .08), 0);
  } else if (strands.length > 1) {
    // Long hair hangs down the back: keep it vertical against the lean of the head, lifted by speed.
    pull(headQ, 0, -1, -.75 * wind + .5 * s.brake);
    const limit = heroId === "miko" ? .1 : .04;
    const lean = clamp(Math.atan2(-down.z, -down.y), -limit, .95) + .5 * max(0, lift);
    strands.forEach((h, n) => h.rotation.set(lean / strands.length * (n ? 1.05 : .9) + wave(n * .8, 4.4, .02 + .06 * wind), wave(n, 3, .02) - .1 * s.swing, (-.16 * s.swing + wave(n * .9, 3.3, .02 + .05 * wind)) / (n + 1)));
    if (heroId === "miko") hair.rotation.x += .18 * s.rest;
  } else hair.rotation.set(0, 0, 0);

  const parentQ = heroId === "kitsune" ? chestQ : heroId === "miko" ? headQ : hipsQ, [fall, spread] = HANG[heroId], ahead = heroId === "oni" || heroId === "tengu";
  const blown = max(0, wind - .12 * s.rest);
  limbs.forEach(({ i, tails, sleeve, forearm }, k) => {
    // Sash and rope ends in front may swing out but never back into the legs; ribbons behind never into the back.
    pull(parentQ, 0, -1, 1 / Math.tan(fall) - (ahead ? 0 : 2.4 * blown) + .8 * s.brake);
    down.y += lift * 1.4;
    const drop = Math.atan2(down.y, -down.z), knee = ahead ? min(0, limbs[k].leg.rotation.x) * .55 : 0;
    const pitch = ahead ? clamp(drop, -2.3, fall) + knee : clamp(drop, fall, .9), yaw = -Math.asin(clamp(down.x / down.length(), -.8, .8));
    tails.forEach((joint, n) => {
      const amp = (.03 + .1 * wind) * (n ? 1 : .5);
      joint.rotation.set((n ? 0 : pitch) + wave(n * .95 - i * .6, 5.6, amp), (n ? 0 : i * spread + yaw) + wave(n * .8 + i, 4.1, amp * .7) - (.12 * s.swing + .3 * s.spin) / (n + 1), wave(n * .7 + i, 3.7, amp * .6));
    });
    // The sleeve bag swings about the forearm toward the ground, then along it: past the hand of a hanging arm, toward the elbow of a raised one.
    pull(forearm, 0, -1, 0);
    sleeve.rotation.set(clamp(Math.atan2(down.y, Math.hypot(down.x, down.z)), -1.35, .75) + .3 * wind + wave(k + 1, 3.3, .02), Math.atan2(-down.x, max(-down.z, .06) + .4 * (1 - ease(Math.hypot(down.x, down.z), .3, .9))) + wave(k, 4, .03 + .06 * wind), 0, "YXZ");
    if (heroId === "kitsune" && k) sleeve.rotation.y -= .76 * s.rest * (1 - s.k);
    if (heroId === "miko" && k) sleeve.rotation.y -= .23 * s.rest * (1 - s.k);
    if (heroId === "miko" && !k) {
      // Hang the bag beside the staff and turn the broad face of the hem out.
      const travel = s.p ? 0 : .18 * max(s.running, s.air, s.dash);
      sleeve.rotation.y += (.32 * s.rest + travel) * (1 - s.k);
      sleeve.rotation.z = (.54 * s.rest + travel) * (1 - s.k);
    }
  });

  if (wings) {
    const open = clamp(.42 * s.rest + .3 * s.running + 1 * s.air + .55 * s.dash + .8 * s.amount + s.up, 0, 1);
    const beat = wave(0, 2.2, .03) + wave(0, 15, .34) * s.air + .1 * s.swing + .12 * s.running * sin(s.stride * 2);
    wings.forEach((w, n) => {
      const i = SIDES[n];
      w.rotation.set(-.3 * s.dash + .1 * s.running, -i * .12 * open, i * (.12 * open + beat));
      w.joints[0].rotation.set(0, 0, i * (.72 * open + beat * .5));
      w.joints[1].rotation.set(0, 0, i * (.3 * open + beat * .4));
    });
  }
  if (charms) {
    charms.rotation.z = .22 * sin(t * .9) + TAU * ease(s.p, 0, 1) * (1 - s.k);
    charms.scale.setScalar(1 + .4 * s.amount * (1 - s.k) + (s.boost ? .2 : 0));
    // Each slip stays upright while the ring turns.
    const fan = s.title ? 1 - ease(s.title.turn, .05, .42) : 0;
    charms.children.forEach((c, n) => {
      c.position.copy(c.home);
      if (fan) {
        const [x, y] = (s.title.portrait ? portraitSlips : slips)[n];
        const local = rig.root.localToWorld(down.set(x, y + wave(n * 2, 1.9, .024), -.16));
        c.position.lerp(charms.worldToLocal(local), fan);
      }
      c.rotation.z = -charms.rotation.z + wave(n * 2, 2.6, .12);
      c.rotation.y = wave(n * 1.7, 1.9, .3);
    });
  }
}
