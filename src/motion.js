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
const blend = (p, q, k) => {
  if (!k) return p;
  if (k >= 1) { for (let n = 0; n < size; n++) p[n] = q[n]; return p; }
  for (let n = 0; n < size; n++) p[n] = p[n] * (1 - k) + q[n] * k;
  return p;
};

// Exact sole bottom Z-extents [heelEdge, toeEdge] and local foot mesh corners [localY, localZ] relative to ankle.
const SOLE_Z = { kitsune: [-.070, .160], oni: [-.070, .345], tengu: [-.014, .163], miko: [-.022, .210] };
const SOLE_CORNERS = {
  kitsune: [[-.074, -.070], [-.074, .160]],
  oni:     [[-.114, -.070], [-.114, .345]],
  tengu:   [[-.190, -.014], [-.190, .163], [-.139, -.046], [-.139, .219]],
  miko:    [[-.075, -.022], [-.075, .210]],
};
// Idle breathing period (seconds) and lateral weight shift (metres) per hero.
const IDLE_TUNE = {
  kitsune: { period: 3.6, sway: .010, brace: .095 },
  oni:     { period: 4.2, sway: .016, brace: .145 },
  tengu:   { period: 2.6, sway: .009, brace: .070 },
  miko:    { period: 3.8, sway: .005, brace: .058 },
};
// Asymmetric breathing wave: brisker inhale (42%) and calmer exhale (58%), normalized to [-1, 1].
function asymBreath(t, period) {
  const u = ((t / period) % 1 + 1) % 1;
  return u < .42 ? -cos(PI * u / .42) : cos(PI * (u - .42) / .58);
}

const GUARD = {
  // Grounded hanmi swordsman stance: wide planted feet, bent knees, two-handed chudan-no-kamae ready to cut.
  kitsune: plan({ hips: [0, -.12, -.01], turn: [.05, -.46, 0], bend: [.11, .16, 0], look: [.02, .02, 0], R: [.08, -.28, .64], r: [.10, .20, .14], L: [.18, -.36, .52], l: [.25, -.08, 0], hold: 1, curl: 1, slip: -.022,
    F: [.20, 0, -.30, .66, 0], G: [.18, 0, .28, .14, 0] }),
  // Broad sumo-guardian base, club on right pauldron (keeps clearance.test.js G1-G7), left fist braced outside hip.
  oni: plan({ hips: [0, -.095, 0], turn: [.02, -.22, -.035], bend: [.08, .1, .096], look: [.05, 0, 0], R: [-.09, -.2, .8], r: [-2.9, .72, 3.16], L: [-.20, -.64, .30], l: [.45, -.08, 0], curl: .95, slip: .075,
    F: [.30, 0, -.18, .58, 0], G: [.30, 0, .18, .40, 0] }),
  // Low predatory Karasu-Tengu crouch: wide geta footing, right blade forward-grip low, left blade reverse-grip swept back.
  tengu: plan({ hips: [0, -.195, .02], turn: [.15, -.34, 0], bend: [.24, .20, 0], look: [-.12, .04, 0], R: [-.24, -.40, .56], r: [.22, -.06, .26], L: [-.50, -.14, .20], l: [-1.85, -.24, .22], curl: 1, slip: .028,
    F: [.27, 0, -.24, .58, 0], G: [.25, 0, .24, .26, 0] }),
  // Dignified Kagura shrine-maiden contrapposto: staff planted cleanly on floor (G8/B1), left hand raised in spell-guiding mudra.
  miko: plan({ hips: [0, -.035, 0], turn: [0, -.16, 0], bend: [.02, .10, .02], look: [.01, .04, .02], R: [-.34, -.60, .48], r: [0, 1.53, 0], L: [.12, -.24, .48], l: [.42, .22, 0], curl: .10, slip: -.16,
    F: [.085, 0, -.06, .22, 0], G: [.085, 0, .06, .14, 0] }),
};

// Each runs differently. cycle: metres per two steps, reach: how long a sole stays down in leg lengths, lift and kick: the swinging foot,
// sway: hips and shoulders twisting against each other, bob: metres of rise and fall, wide: feet apart in metres, brake: fore-aft braking-to-propulsion hip spring.
const RUN = {
  // Low sprint of a swordsman, blade trailing cleanly (~285 spm).
  kitsune: { lean: .38, R: [-.34, -.46, -.18], r: [-2.42, .06, .34], pump: .46, cycle: 2.78, reach: .90, lift: .22, kick: .62, sway: 1.0, bob: .014, low: .096, wide: .068, brake: .030 },
  // Heavy tread: upright, rolling from side to side, shortest flight (~257 spm).
  oni: { lean: .2, R: [-.3, .1, .6], r: [-2.8, .85, 3.1], pump: .42, cycle: 2.68, reach: .88, lift: .17, kick: .36, sway: 1.35, bob: .016, low: .102, wide: .15, brake: .030 },
  // Long gliding bounds, arms swept back like wings (~280 spm), left blade reverse-gripped cleanly backward.
  tengu: { lean: .56, R: [-.44, -.44, -.22], r: [-2.46, .14, .18], L: [-.46, -.40, -.20], l: [-2.52, .10, .16], pump: 0, cycle: 3.32, reach: .97, lift: .25, kick: .68, sway: .6, bob: .012, low: .114, wide: .055, brake: .032 },
  // Quick graceful steps under a long skirt, staff held still (~320 spm, fastest cadence of the 4).
  miko: { lean: .15, R: [-.42, -.46, .44], r: [.45, 1.2, 0], pump: .16, cycle: 2.34, reach: .78, lift: .11, kick: .24, sway: .5, bob: .011, low: .088, wide: .06, brake: .024 },
};

// A lunge moves her feet like a run, but the staff is already tipping into the cut.
const MIKO_STEP = { ...RUN.miko, R: [-.34, -.46, .42], r: [.22, .82, 0] };
const READY = { ...GUARD, miko: plan({ L: [.16, -.34, .48] }, GUARD.miko) };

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
  // Graceful asymmetric Kagura ritual bloom: gathered prayer -> sweeping diagonal staff raise + graceful open left arc.
  bloom: [
    { hips: [0, -.12, -.02], turn: [.08, -.16, 0], bend: [.30, -.18, 0], look: [.14, 0, 0], R: [-.10, -.30, .54], r: [.08, 1.38, 0], L: [.34, -.16, .52], l: [.65, .15, 0], curl: .15, F: [.10, 0, -.10, .35, 0], G: [.10, 0, .10, .15, 0] },
    { hips: [0, -.05, .04], turn: [-.04, -.20, 0], bend: [-.12, .26, -.04], look: [-.08, .08, .06], R: [-.44, .28, .48], r: [-.34, 1.22, 0], L: [-.48, .08, .66], l: [-.65, -.12, 0], curl: .04, F: [.12, 0, -.20, .42, .08], G: [.12, 0, .22, .12, 0] },
    { hips: [0, -.06, .04], turn: [-.02, -.22, 0], bend: [-.08, .28, -.03], look: [-.06, .10, .06], R: [-.50, .20, .42], r: [-.44, 1.16, 0], L: [-.56, .04, .58], l: [-.72, -.10, 0], curl: .04, F: [.12, 0, -.20, .42, .08], G: [.12, 0, .22, .12, 0] },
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
  // Staff lifted high, then struck decisively onto the ground to ring the golden rings.
  plant: [
    { hips: [0, .02, -.04], turn: [-.04, -.26, 0], bend: [-.12, -.16, 0], look: [-.04, 0, 0], R: [-.20, .44, .52], r: [-.04, 1.48, 0], L: [.16, -.10, .54], l: [.35, .20, 0], curl: .08, F: [.10, 0, -.12, .35, 0], G: [.10, .06, .10, .12, 0] },
    { hips: [0, -.16, .06], turn: [.08, .12, 0], bend: [.18, .14, 0], look: [.04, 0, 0], R: [-.26, -.36, .66], r: [0, 1.46, 0], L: [-.52, .04, .56], l: [-.55, -.15, 0], curl: .04, F: [.12, 0, -.24, .44, .16], G: [.12, 0, .24, .12, 0] },
    { hips: [0, -.15, .06], turn: [.08, .14, 0], bend: [.16, .16, 0], look: [.02, 0, 0], R: [-.26, -.34, .66], r: [0, 1.48, 0], L: [-.62, .06, .38], l: [-.68, -.12, 0], curl: .04, F: [.12, 0, -.24, .44, .16], G: [.12, 0, .24, .12, 0] },
  ],
  // Two-handed earth-shattering club slam: sumo-stomp high hoist -> club head drives cleanly onto the floor -> grounded hold.
  quakeSlam: [
    { hips: [0, -.02, -.12], turn: [-.10, -.18, 0], bend: [-.28, -.16, 0], look: [-.08, 0, 0], R: [-.16, .66, .30], r: [-.20, 1.48, .15], hold: 1, F: [.26, .24, -.12, .52, -.05], G: [.26, 0, .14, .48, 0] },
    { hips: [0, -.27, .12], turn: [.19, .04, 0], bend: [.44, .06, 0], look: [.08, 0, 0], R: [.26, -.28, .86], r: [.04, -.72, .25], hold: 1, F: [.32, 0, .24, .55, 0], G: [.32, 0, -.20, .58, .22] },
    { hips: [0, -.29, .12], turn: [.21, .06, 0], bend: [.48, .08, 0], look: [.10, 0, 0], R: [.28, -.30, .84], r: [.06, -.72, .25], hold: 1, F: [.32, 0, .24, .55, 0], G: [.32, 0, -.20, .58, .24] },
  ],
};
const STYLE = {
  slash1: "right", slash2: "left", slash3: "chop", cleave: "chop", slam: "chop", quake: "stomp", rise: "rise", thrust: "thrust",
  moon: "spin", whirl: "spin", nova: "spin", flurry: "right", shot: "cast", barrage: "cast", beam: "beam", ult: "raise", heal: "pray", ward: "plant", pillar: "plant",
};
// Where one effect serves several links of a combo, the body still tells them apart.
const VARY = {
  kitsune: { h1: "iai", hh: "heavy", hl: "scoop", hhl: "mow", lhh: "dive", lllh: "reel" }, oni: { h1: "heavy", hl: "scoop", hhl: "mow", llh: "quakeSlam", lhh: "dive" },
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
      // Heavy two-handed kanabo handling: grip solidly below the shide paper (slip -.025) so paper clears hands cleanly.
      if (name !== "cast") p[AT.hold] = 1;
      if (name !== "cast") p[AT.slip] = -.025;
      p[AT.F] += .08; p[AT.G] += .08; p[AT.hips + 1] -= .02;
      // The club stays on the shoulder while the free hand throws.
      if (name === "cast") { p[AT.hold] = 0; p[AT.slip] = .075; plan2(p, "R", ...GUARD.oni.slice(AT.R, AT.R + 3)); p[AT.R] -= .12; plan2(p, "r", GUARD.oni[AT.r] + p[AT.turn + 1] + p[AT.bend + 1], .75, 3.16); }
      // Two-handed heavy right-side coil & sweeping full-extension smash (no cramped elbows).
      if (name === "right") {
        if (phase === 0) { p[AT.hold] = .85; plan2(p, "R", -.28, .22, .38); plan2(p, "r", -2.10, .58, 1.35); p[AT.turn + 1] = -.58; p[AT.bend + 1] = -.56; }
        if (phase === 1) { plan2(p, "R", .20, -.04, .92); plan2(p, "r", 0, .06, .15); }
        if (phase === 2) { plan2(p, "R", .62, -.34, .64); plan2(p, "r", 1.72, -.22, .45); }
      }
      // Two-handed wide backhand sweep (eliminates cramped sternum arms while clearing head/hair on recovery).
      if (name === "left") {
        if (phase === 0) { plan2(p, "R", .56, -.12, .52); plan2(p, "r", 2.00, .28, .45); }
        if (phase === 1) { plan2(p, "R", .10, -.08, .92); plan2(p, "r", -.08, .02, -.05); }
        if (phase === 2) { p[AT.turn + 1] = -.22; p[AT.bend + 1] = -.28; plan2(p, "R", -.36, -.28, .82); plan2(p, "r", -1.95, -.08, .20); }
      }
      // Heavy two-handed overhead hoists clear of horns (no weightless one-handed lifting).
      if (phase === 0 && ["chop", "stomp", "dive", "heavy"].includes(name)) {
        plan2(p, "R", name === "heavy" ? -.24 : -.16, name === "chop" ? .56 : .66, .30);
        plan2(p, "r", name === "heavy" ? -.55 : -.22, name === "heavy" ? 1.55 : 1.78, name === "heavy" ? .55 : 0);
        p[AT.hold] = 1;
      }
      // Sumo shiko stomp slam (hh): drives the club head near the earth right on the impact frame.
      if (name === "stomp" && phase > 0) {
        p[AT.hips + 1] = -.26;
        plan2(p, "R", .26, phase === 1 ? -.24 : -.34, phase === 1 ? .86 : .78);
        plan2(p, "r", 0, phase === 1 ? -.54 : -.64, .2);
      }
      // Keep the left elbow wide until the butt swings into reach on thrust.
      if (name === "thrust" && phase === 0) { plan2(p, "R", -.15, -.46, .38); plan2(p, "r", -1.0, .18); plan2(p, "L", -.40, -.36, .12); p[AT.hold] = .55; }
      // Massive two-handed skyward guardian hoist on ult (hands clear above fierce face and horns).
      if (name === "raise" && phase === 0) { p[AT.hips + 1] = -.26; plan2(p, "R", .24, -.42, .68); plan2(p, "r", .10, -.42, .20); p[AT.hold] = 1; }
      if (name === "raise" && phase !== 0) {
        p[AT.hold] = 1; p[AT.curl] = 1; p[AT.hips + 1] = -.18; p[AT.bend] = -.16; p[AT.look] = -.24;
        plan2(p, "R", -.06, .84, .38); plan2(p, "r", -.14, 1.48, .20);
        p[AT.F] = .34; p[AT.G] = .34;
      }
      if (name === "scoop" && phase === 1) p[AT.R + 2] += .10;
      if (name === "scoop" && phase === 2) { p[AT.hold] = 1; p[AT.curl] = 1; plan2(p, "R", -.42, .22, .86); plan2(p, "r", -.85, .38, .35); }
      if (CLUB_ROLL[name] && !["right", "left", "raise", "stomp", "scoop"].includes(name)) p[AT.r + 2] = CLUB_ROLL[name][phase];
      // Centrifugal counterbalance on heavy wide sweeps.
      if ((name === "mow" || name === "spin") && phase === 0) plan2(p, "R", -.20, name === "mow" ? -.38 : -.22, .62);
      if (name !== "raise" && name !== "cast" && name !== "quakeSlam" && name !== "left" && phase !== 1) { p[AT.hips + 1] -= .018; p[AT.turn + 1] *= 1.25; p[AT.bend + 1] *= 1.12; }
      // Prevent extreme ankle dorsiflexion (>45°) in oni's deepest crouches so shin-skinned ankle vertices never sink below floor.
      if (["chop", "mow", "beam", "heavy", "stomp"].includes(name)) {
        p[AT.hips + 1] = max(-.26, p[AT.hips + 1]);
        if (name === "beam") { p[AT.F + 2] = max(p[AT.F + 2], -.22); p[AT.F + 4] = max(p[AT.F + 4], .34); }
        if (phase > 0) { p[AT.G + 4] = max(p[AT.G + 4], .22); p[AT.F + 4] = max(p[AT.F + 4], .12); }
      }
    }
    // Authentic two-handed kenjutsu for the tachi (except crouched one-handed iai draw & left-hand talisman shot).
    if (id === "kitsune") {
      p[AT.slip] = -.022;
      const twoHanded = !["iai", "cast"].includes(name);
      if (twoHanded) { p[AT.hold] = 1; p[AT.curl] = 1; }
      // Wider grounded samurai footwork across all slashes.
      p[AT.F] += .04; p[AT.G] += .04;
      // l1 (kesa-giri): high-right two-handed hasso/jodan windup -> crisp extended diagonal cut -> deep low-left follow-through.
      if (name === "right") {
        if (phase === 0) { p[AT.hips + 1] = -.13; p[AT.turn + 1] = -.54; p[AT.bend + 1] = -.54; plan2(p, "R", -.10, .48, .32); plan2(p, "r", -.58, 1.38, .65); }
        if (phase === 1) { p[AT.hips + 1] = -.16; p[AT.turn + 1] = .16; p[AT.bend + 1] = .28; plan2(p, "R", .18, -.08, .92); plan2(p, "r", .02, .05, 1.05); }
        if (phase === 2) { p[AT.hips + 1] = -.18; p[AT.turn + 1] = .46; p[AT.bend + 1] = .54; plan2(p, "R", .56, -.44, .58); plan2(p, "r", 1.35, -.36, 1.15); }
      }
      // l2 (gyaku-kesa): low-left two-handed coil -> sharp rising diagonal reverse-cut -> high-right follow-through.
      if (name === "left") {
        if (phase === 0) { p[AT.hips + 1] = -.16; p[AT.turn + 1] = .44; p[AT.bend + 1] = .54; plan2(p, "R", .52, -.28, .48); plan2(p, "r", 1.78, -.08, -1.20); }
        if (phase === 1) { p[AT.hips + 1] = -.18; p[AT.turn + 1] = -.06; p[AT.bend + 1] = -.18; plan2(p, "R", .22, -.04, .92); plan2(p, "r", -.02, .08, -1.12); }
        if (phase === 2) { p[AT.hips + 1] = -.16; p[AT.turn + 1] = -.48; p[AT.bend + 1] = -.58; plan2(p, "R", -.34, .22, .56); plan2(p, "r", -1.48, .38, -1.15); }
      }
      // l3 / hh / lhh: clean two-handed jodan overhead load (hands slightly right/high so fox mask stays visible).
      if ((name === "chop" || name === "dive" || name === "heavy") && phase === 0) {
        plan2(p, "R", .10, .74, .24); plan2(p, "r", -.10, 1.98, name === "heavy" ? .35 : 0);
      }
      if (name === "rise") {
        if (phase === 0) { plan2(p, "R", -.16, -.48, .26); plan2(p, "r", -1.78, -.32, -2.30); }
        if (phase === 1) { plan2(p, "R", .22, .04, .92); plan2(p, "r", 0, .14, -2.48); }
        if (phase === 2) { plan2(p, "R", .24, .64, .58); plan2(p, "r", .38, 1.12, -2.42); }
      }
      if (name === "scoop") {
        if (phase === 0) { plan2(p, "R", .52, -.48, .48); plan2(p, "r", 1.95, -.35, -1.85); }
        if (phase === 1) { plan2(p, "R", .14, -.14, .90); plan2(p, "r", -.06, .32, -1.85); }
        if (phase === 2) { plan2(p, "R", -.26, .48, .58); plan2(p, "r", -.95, .78, -1.85); }
      }
      if (name === "mow") {
        if (phase === 0) { plan2(p, "R", -.28, -.28, .36); plan2(p, "r", -1.85, .04, 1.50); }
        if (phase === 1) { plan2(p, "R", .12, -.34, .88); plan2(p, "r", -.06, -.10, 1.50); }
        if (phase === 2) { plan2(p, "R", .54, -.34, .60); plan2(p, "r", 1.55, -.06, 1.50); }
      }
      if (name === "spin") {
        if (phase === 0) { plan2(p, "R", -.24, -.18, .48); plan2(p, "r", -1.65, -.06, 1.48); }
        if (phase === 1) { plan2(p, "R", .16, -.10, .92); plan2(p, "r", 0, -.02, 1.48); }
        if (phase === 2) { plan2(p, "R", .52, -.16, .62); plan2(p, "r", 1.62, .04, 1.48); }
      }
      if (name === "reel") {
        if (phase === 0) { plan2(p, "R", .02, .72, .26); plan2(p, "r", -.45, 1.35, 1.42); }
        if (phase === 1) { plan2(p, "R", .16, -.06, .92); plan2(p, "r", 0, .04, 1.48); }
        if (phase === 2) { plan2(p, "R", .42, -.44, .66); plan2(p, "r", 1.35, -.08, 1.48); }
      }
      // h1 (iai): crisp left-hand saya anchor in load, cleaner low counterbalance on hit/follow.
      if (name === "iai") {
        if (phase === 0) { plan2(p, "L", .10, -.58, .28); p[AT.curl] = .85; }
        if (phase > 0) { plan2(p, "L", -.46, -.36, -.26); p[AT.curl] = .35; }
      }
      // ult (raise): crouched two-handed gather -> overhead jodan sky-cleave with both sleeves framing the fox mask clear.
      if (name === "raise" && phase === 0) {
        p[AT.hips + 1] = -.28; p[AT.turn + 1] = .14; p[AT.bend + 1] = .18;
        plan2(p, "R", .22, -.28, .50); plan2(p, "r", .32, -.04, -.18);
      }
      if (name === "raise" && phase !== 0) {
        p[AT.hips + 1] = -.18; p[AT.turn + 1] = -.16; p[AT.bend] = -.10; p[AT.bend + 1] = .16; p[AT.look] = -.04;
        plan2(p, "R", .20, .92, .16); plan2(p, "r", .04, 1.54, .06);
        p[AT.F] = .24; p[AT.G] = .22;
      }
    }
    if (id === "miko") {
      // Hold near the lower white grip wrap (slip .28 instead of .52 at the bare red butt) while preserving 5mm sleeve clearance.
      if (["right", "left", "spin", "scoop", "mow", "rise", "thrust", "chop"].includes(name)) {
        p[AT.hold] = 0; p[AT.slip] = .28; p[AT.curl] = .08;
        if (name === "right" || name === "left") { p[AT.turn + 1] *= 1.35; p[AT.bend + 1] *= 1.3; }
        if (k === CUTS[name][0] && name === "right") { plan2(p, "R", -.36, .26, .48); plan2(p, "r", -1.95, .62, 0); plan2(p, "L", .18, -.16, .52); }
        if (k === CUTS[name][1] && name === "right") { plan2(p, "R", -.22, .02, .80); plan2(p, "r", .18, .22, 0); plan2(p, "L", -.42, -.14, .46); }
        if (k === CUTS[name][2] && name === "right") { plan2(p, "R", .32, -.20, .74); plan2(p, "r", 1.55, -.08, 0); plan2(p, "L", -.56, -.10, .24); }
        if (k === CUTS[name][0] && name === "left") { plan2(p, "R", .46, .08, .64); plan2(p, "r", 1.95, .36, 0); plan2(p, "L", .22, -.22, .48); }
        if (k === CUTS[name][1] && name === "left") { plan2(p, "R", -.18, -.08, .80); plan2(p, "r", -.18, .12, 0); plan2(p, "L", -.48, -.08, .44); }
        if (k === CUTS[name][2] && name === "left") { plan2(p, "R", -.52, -.12, .56); plan2(p, "r", -1.75, .18, 0); plan2(p, "L", .12, -.16, .50); }
        if (k === CUTS[name][1] && !["right", "left", "thrust", "rise", "chop"].includes(name)) { plan2(p, "R", -.32, -.16, .70); plan2(p, "r", .32, name === "scoop" ? .3 : -.06); }
        if (k === CUTS[name][2] && ["spin", "mow"].includes(name)) plan2(p, "R", .32, name === "spin" ? -.16 : -.34, .76);
        if (k === CUTS[name][0] && (name === "mow" || name === "rise")) { plan2(p, "R", -.5, name === "mow" ? -.28 : -.52, .38); p[AT.r] = -2.85; }
        // Called down from high overhead, clear of the hip.
        if (name === "chop") { plan2(p, "R", ...[[-.34, .8, .2], [-.24, 0, .86], [-.2, -.44, .76]][CUTS[name].indexOf(k)]); plan2(p, "L", ...[[-.52, .24, .52], [-.58, -.12, .12], [-.62, -.24, -.10]][CUTS[name].indexOf(k)]); p[AT.curl] = .06; }
        // h1 (barrage fan-shot): graceful left-hand talisman cast while right hand sweeps shakujo upward in counterbalance.
        if (name === "rise") {
          if (phase === 0) { plan2(p, "L", .28, -.18, .50); }
          if (phase === 1) { plan2(p, "R", -.44, -.16, .66); plan2(p, "r", -.12, .85, 0); plan2(p, "L", .10, .04, .92); plan2(p, "l", -.35, -.45, 0); }
          if (phase === 2) { p[AT.turn + 1] = .14; p[AT.bend + 1] = .18; plan2(p, "R", -.50, .58, .36); plan2(p, "r", -.18, 1.28, 0); plan2(p, "L", -.36, .12, .74); plan2(p, "l", -.55, -.25, 0); }
        }
        if (k === CUTS[name][0] && name === "thrust") { plan2(p, "R", -.44, -.22, .34); }
        if (k === CUTS[name][1] && name === "thrust") { plan2(p, "R", -.14, -.04, .96); p[AT.r + 1] = -.12; }
        if (k === CUTS[name][2] && name === "thrust") { plan2(p, "R", -.6, -.12, .72); p[AT.r] = .34; }
      }
      if (k === CUTS[name][0] && name === "spin") p[AT.R + 2] = .55;
      if (name === "cast") { plan2(p, "R", -.42, -.55, .34); plan2(p, "r", -.25, 1.42, 0); }
      if (name === "fling") {
        // Staff counterbalances briskly at impact so the cast has a crisp kinetic peak right at hit frame.
        plan2(p, "R", ...[[-.34, -.52, .44], [-.62, -.34, -.24], [-.66, -.36, -.32]][phase]);
        plan2(p, "r", ...[[-.12, 1.44, 0], [-1.15, .75, 0], [-1.35, .68, 0]][phase]);
      }
      // ult (raise): solemn Kagura gather -> elevated sacred staff raise with crisp clear left-hand blessing seal.
      if (name === "raise") {
        p[AT.curl] = .06;
        if (phase === 0) { plan2(p, "R", -.36, -.40, .52); plan2(p, "r", -.08, 1.46, 0); plan2(p, "L", .22, -.28, .48); }
        else { p[AT.turn + 1] = -.18; p[AT.bend + 1] = .22; plan2(p, "R", -.30, .66, .48); plan2(p, "r", -.14, 1.48, 0); plan2(p, "L", -.04, -.16, .56); plan2(p, "l", .32, .18, 0); }
      }
      if (name === "pray") p[AT.r + 1] = 1.6;
      if (name === "beam") {
        // Staff level at her side, palm out.
        const load = k === CUTS[name][0];
        p[AT.hold] = p[AT.curl] = 0; plan2(p, "R", ...(load ? [-.4, .1, .4] : [-.55, -.22, .62])); plan2(p, "r", ...(load ? [-.1, 1.2, 0] : [.12, .16, 0]));
        plan2(p, "L", ...(load ? [.05, .1, .55] : [.16, .06, .96])); plan2(p, "l", -.4, load ? -.2 : -.75, 0);
      }
      // Her strides stay inside the hem: a wide or deep stance would blow the skirt up like a bell.
      p[AT.hips + 1] = max(-.11, p[AT.hips + 1] * .6);
      for (const f of ["F", "G"]) { p[AT[f]] = min(.12, p[AT[f]] * .8); p[AT[f] + 1] *= .4; p[AT[f] + 2] *= .6; }
    }
    if (id === "tengu") {
      p[AT.hold] = 0; p[AT.curl] = 1; p[AT.slip] = .028;
      // Low wide predatory geta footing across every attack.
      p[AT.hips + 1] -= .05; p[AT.F] += .06; p[AT.G] += .06;
      // l1 (right): sweeping predatory right forward-grip slash (extended clear of chest) while left reverse-grip blade braces sharp back-outward.
      if (name === "right") {
        if (phase === 0) { p[AT.turn + 1] = -.56; p[AT.bend + 1] = -.56; plan2(p, "R", -.44, .26, .16); plan2(p, "r", -2.15, .58, 1.05); plan2(p, "L", -.52, -.20, .38); plan2(p, "l", -1.40, -.18, .25); }
        if (phase === 1) { p[AT.turn + 1] = .22; p[AT.bend + 1] = .36; plan2(p, "R", .14, -.08, .94); plan2(p, "r", .04, .04, 1.15); plan2(p, "L", -.64, -.24, -.22); plan2(p, "l", -2.42, .08, .22); }
        if (phase === 2) { p[AT.turn + 1] = .52; p[AT.bend + 1] = .60; plan2(p, "R", .68, -.42, .48); plan2(p, "r", 1.85, -.28, 1.15); plan2(p, "L", -.68, -.16, -.30); plan2(p, "l", -2.55, .14, .22); }
      }
      // l3 (chop): alternating aggressive right forward-grip cleave & left reverse-grip sweeping backhand arc.
      if (name === "chop") {
        if (phase === 0) { p[AT.turn + 1] = -.28; plan2(p, "R", -.32, .68, .22); plan2(p, "r", -.45, 1.65, .25); plan2(p, "L", -.56, .28, .24); plan2(p, "l", -1.55, .35, .25); }
        if (phase === 1) { p[AT.hips + 1] = -.26; plan2(p, "R", .18, -.08, .92); plan2(p, "r", .12, -.12, .35); plan2(p, "L", .20, -.26, .84); plan2(p, "l", .38, -.16, -.95); }
        if (phase === 2) { p[AT.hips + 1] = -.30; plan2(p, "R", .44, -.46, .62); plan2(p, "r", .95, -.42, .45); plan2(p, "L", -.62, -.30, .42); plan2(p, "l", -1.95, -.22, -.85); }
      }
      if (name === "rise" && k === CUTS[name][2]) { plan2(p, "R", -.38, .70, .38); plan2(p, "r", .05, 1.15, -2.4); }
      // ult (raise): tight X-crossed crouch -> explosive winged storm flare (right high-diagonal, left reverse low-wide).
      if (name === "raise") {
        if (phase === 0) { p[AT.hips + 1] = -.32; p[AT.turn + 1] = -.18; p[AT.bend] = .42; plan2(p, "R", .32, -.28, .54); plan2(p, "r", .95, .15, 1.10); plan2(p, "L", .30, -.22, .52); plan2(p, "l", -.95, -.12, -.90); }
        else { p[AT.hips + 1] = -.18; p[AT.turn + 1] = -.22; p[AT.bend] = -.10; p[AT.bend + 1] = .18; p[AT.look] = -.14; plan2(p, "R", -.48, .58, .44); plan2(p, "r", -.58, .95, .35); plan2(p, "L", -.66, -.22, .34); plan2(p, "l", -1.78, -.28, .25); p[AT.F] = .30; p[AT.G] = .28; }
      }
      if (k === CUTS[name][0] && ["dive", "stomp"].includes(name)) { p[AT.R] = -.36; p[AT.r] = -.3; }
      // The second (reverse-grip) blade mirrors or counter-sweeps dynamically unless explicitly choreographed.
      if (!["right", "chop", "raise", "thrust", "cast"].includes(name)) twin(p, ["stomp", "dive", "beam", "pray", "plant", "heavy", "pierce"].includes(name));
      // Compact hl (scoop) backswing load keeps early3 <= 55% while preserving rising double-edge snap.
      if (name === "scoop" && phase === 0) { plan2(p, "R", .44, -.52, .48); plan2(p, "r", 1.95, -.38, -1.9); plan2(p, "L", -.34, -.44, .34); plan2(p, "l", -1.45, -.32, -1.9); }
      if (name === "pierce" && phase > 0) {
        // Swallow lunge: right forward blade lances ahead, left reverse blade sweeps back-wide cutting the wake.
        plan2(p, "L", -.62, -.10, .14); plan2(p, "l", -2.25, .08, .22);
      }
      if (name === "thrust") { plan2(p, "L", -.58, -.36, -.16); plan2(p, "l", -2.42, .12, .20); }
      if (name === "cast") { plan2(p, "l", -1.85, -.18, .20); if (k === CUTS[name][0]) { plan2(p, "L", -.64, -.04, -.08); plan2(p, "l", -2.15, .32, .20); } }
    }
    return p;
  });
}
// Signature twin-blade X-cross slash (l2 / hh / lllh): wide predatory windup -> wide dramatic X-rip at contact -> wide flared open follow-through.
keys.tengu.left = keys.tengu.right.map((p, n) => {
  const q = p.slice();
  q[AT.hips + 1] = [-.20, -.24, -.26][n];
  q[AT.turn + 1] = [-.26, .06, .24][n];
  q[AT.bend + 1] = [-.30, .08, .28][n];
  q[AT.R] = [-.68, .04, .64][n];
  q[AT.R + 1] = [.26, .04, -.34][n];
  q[AT.R + 2] = [.18, .92, .50][n];
  q[AT.r] = [-1.68, .24, 1.52][n];
  q[AT.r + 1] = [.36, .02, -.26][n];
  q[AT.r + 2] = [.85, 1.10, 1.15][n];
  // Left reverse-grip blade sweeps cleanly in asymmetric counter-arc (wide open -> wide low cross-rip -> swept wide back).
  q[AT.L] = [-.62, -.02, -.66][n];
  q[AT.L + 1] = [.14, -.24, -.28][n];
  q[AT.L + 2] = [.14, .88, .38][n];
  q[AT.l] = [-1.85, -.65, -1.95][n];
  q[AT.l + 1] = [.16, -.12, -.22][n];
  q[AT.l + 2] = [-.45, -.95, .25][n];
  return q;
});

const DASH = plan({ hips: [0, -.25, .06], turn: [.38, -.46, 0], bend: [.36, -.12, 0], look: [-.10, 0, 0], F: [.13, .025, -.52, .3, .75], G: [.12, .025, .36, .05, .05] });
const SWEPT = {
  kitsune: { slip: -.022, R: [-.46, -.36, .06], r: [-2.35, .14, .32], L: [-.26, -.28, .58], curl: .6 },
  oni: { slip: .07, R: [-.45, -.18, .39], r: [-2.83, .54, 1.8], L: [-.5, -.4, .2], curl: 1 },
  // Open wings glide: lower/wider arms and lifted gaze so face stays visible; right and left blades split vertically to read as two swept wings.
  tengu: { slip: .028, hips: [0, -.22, .06], turn: [.26, -.22, 0], bend: [.28, -.08, 0], look: [-.22, .08, 0], R: [-.58, -.48, -.26], r: [-2.34, -.10, .22], L: [-.60, -.22, -.32], l: [-2.56, .24, .20], curl: 1 },
  // Graceful shallow skirt-safe glide.
  miko: { hips: [0, -.14, .04], turn: [.18, -.28, 0], bend: [.22, -.08, 0], R: [-.55, -.38, .62], r: [-.16, 1.4, 0], L: [-.36, -.66, .24], curl: .3, F: [.10, .02, -.26, .2, .45], G: [.10, .02, .22, .08, 0] },
};
const FALL = {
  kitsune: { hold: 0, R: [-.50, -.16, .26], r: [-1.05, .32, .15], L: [-.7, .05, .2], curl: .1 },
  oni: { slip: .07, R: [-.3, .25, .55], r: [-2.8, .85, 3.1], L: [-.7, .0, .3], curl: .6 },
  tengu: { R: [-.52, -.16, .24], r: [-1.10, .24, .15], L: [-.56, -.12, .20], l: [-1.75, -.12, .20], curl: 1 },
  miko: { R: [-.45, -.1, .5], r: [-.45, 1.7, 0], L: [-.65, .05, .3], curl: 0 },
};
const KNEEL = {
  kitsune: { hips: [0, -.46, -.05], hold: 0, R: [-.14, -.56, .42], r: [-.28, -.18, .15], F: [.15, 0, -.38, .15, .85], G: [.15, 0, .24, .12, 0] },
  oni: { hips: [0, -.44, -.04], slip: -.06, R: [-.1, -.5, .5], r: [-.25, 1.1, 0], F: [.26, 0, -.36, .25, .85], G: [.26, 0, .24, .25, 0] },
  tengu: { hips: [0, -.52, -.05], R: [-.22, -.52, .42], r: [-.42, -.12, .15], L: [-.36, -.44, .32], l: [-1.78, -.18, .20], curl: 1 },
  miko: { hips: [0, -.3, -.03], R: [-.61, -.3, .61], r: [0, 1.55, 0], F: [.09, 0, -.3, .1, .8], G: [.08, 0, 0, .1, 0] },
};
const dashes = {}, falls = {}, knees = {};
for (const id in GUARD) {
  dashes[id] = plan(SWEPT[id], plan({}, DASH));
  falls[id] = plan({ hips: [0, .02, 0], turn: [.05, -.2, 0], bend: [.1, 0, 0], hold: 0, ...FALL[id] }, GUARD[id]);
  knees[id] = plan({ ...KNEEL[id] }, plan({ hips: [0, -.4, -.05], turn: [.15, -.1, 0], bend: [.5, .1, 0], look: [.3, 0, 0], R: [-.1, -.62, .45], r: [0, -.75, 0], L: [-.12, -.34, .66], hold: 0, curl: .5, F: [.13, 0, -.42, .1, .95], G: [.15, 0, .24, .1, 0] }, GUARD[id]));
}

// Victory: `up` is a salute that rises and settles once (with clean wrist-aligned grips and iconic character finishes).
const WIN = {
  // Brisk diagonal chiburi flourish settling into a wide-grounded hanmi zanshin stance (blade angled cleanly low-outward, left hand at saya).
  kitsune: up => ({ hips: [0, -.10, 0], turn: [.04, -.38, 0], bend: [.04 - .06 * up, .16 + .20 * up, 0], look: [-.02, .08, .02], R: [-.32 + .14 * up, -.42 + .84 * up, .46 + .10 * up], r: [-.54 + .36 * up, -.26 + 1.24 * up, .28], L: [.08, -.54, .32], l: [.38, -.06, 0], hold: 0, curl: .65, slip: -.022, F: [.20, 0, -.24, .62, 0], G: [.17, 0, .24, .14, 0] }),
  // Planted guardian kanabo (keeps clearance.test.js G4-G7).
  oni: up => ({ hips: [0, -.16, 0], turn: [0, 0, 0], bend: [.02 - .16 * up, 0, 0], look: [.03 - .3 * up, 0, 0], R: [.36, -.48, .7], r: [.1, -1.54, 3], slip: -.06, hold: 1, curl: 1, F: [.36, 0, -.02, .5, 0], G: [.36, 0, .02, .5, 0] }),
  // Crisp twin-blade flourish settling into a proud diagonal Karasu-Tengu wing-flare pose (right blade raised outward-high, left reverse swept low-wide).
  tengu: up => ({ hips: [0, -.12 + .06 * up, 0], turn: [.04 - .06 * up, -.22, 0], bend: [-.04 - .08 * up, .16, 0], look: [-.08, .06, 0], R: [-.46 - .08 * up, .18 + .42 * up, .42 + .08 * up], r: [-.58 - .18 * up, .52 + .52 * up, .24], L: [-.60 - .06 * up, -.32 + .34 * up, .18 + .12 * up], l: [-1.92 + .24 * up, -.32 + .46 * up, .22], curl: 1, slip: .028, F: [.28, 0, -.20, .58, 0], G: [.26, 0, .20, .26, 0] }),
  // Graceful blessing gesture settling into a serene Kagura shrine-maiden salute (left hand open gracefully to side, staff planted at 0..1cm B1).
  miko: up => ({ hips: [0, -.03, 0], turn: [0, -.20, 0], bend: [-.02, .14, .03], look: [.02 - .04 * up, .08, .08], R: [-.34, -.60 + .16 * up, .48], r: [0, 1.54, 0], slip: -.16, L: [-.42 - .12 * up, -.08 + .28 * up, .42 + .08 * up], l: [-.38 + .25 * up, -.18 + .18 * up, 0], curl: .04, F: [.085, 0, -.06, .22, 0], G: [.085, 0, .06, .14, 0] }),
};

// Metres of weapon in front of and behind the main hand.
export const LENGTH = { kitsune: [.966, .16], oni: [1.2725, .308], tengu: [.655, .194], miko: [1.0345, .764] };
// How far behind the main hand the second one holds the shaft.
const APART = { kitsune: .098, oni: .17, miko: .24 };
// Clearance of the shaft from the bare body: the club is thick, the staff has robe and hair to pass.
const CLEAR = { kitsune: [.012, .02], oni: [.088, .038], tengu: [.012, .02], miko: [.05, .1] };
const elevation = [0, 0];
const v = () => new T.Vector3(), q = () => new T.Quaternion();
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), DOWN = new T.Vector3(0, -1, 0);
const euler = new T.Euler(0, 0, 0, "YXZ"), basis = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
const FLIP_Y = new T.Quaternion().setFromAxisAngle(Y, PI);
const twirl = q(), hipsQ = q(), spineQ = q(), chestQ = q(), clavQ = q(), upperQ = q(), foreQ = q(), rollQ = q(), wristQ = q(), freeQ = q(), aimQ = q(), tmpQ = q(), tmpR = q(), swordQ = q(), handleQ = q(), alignQ = q(), edgeQ = q();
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
  if (y > rows[1][0] && y < rows[rows.length - 1][0]) {
    while (rows[n][0] < y) n++;
    const lo = rows[n - 1], hi = rows[n], k = (y - lo[0]) / (hi[0] - lo[0]), z = p.z - .012;
    const w = mix(lo[1], hi[1], k) + r, d = mix(lo[z > 0 ? 2 : 3], hi[z > 0 ? 2 : 3], k) + r, m = Math.hypot(p.x / w, z / d);
    if (m < 1) { const s = (1 - m) / max(m, .3); push.x += p.x * s; push.z += z * s; }
  }
  // Head & horn clearance sphere (oni's broad horns extend wider than the bare skull).
  const hy = p.y - a.skull + a.chest - a.head * .27, headR = a.head * (a.stature > 2.1 ? .66 : .45) + r, gap = Math.hypot(p.x, hy, p.z);
  if (gap < headR) { const s = (headR - gap) / max(gap, .05); push.x += p.x * s; push.y += hy * s; push.z += p.z * s; }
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

const gaitOut = [0, 0, 0];
const SIDES_IDX = [0, 1], FOOT_AT = [AT.F, AT.G], FOOT_COORDS = [1, 2, 4], HIP_COORDS = [1, 2], HAND_AT = [AT.R, AT.L], ANG_AT = [AT.r, AT.l], TORSO_AT = [AT.turn, AT.bend], HAND_NAMES = ["R", "L"], LEFT_NAMES = ["L", "l"];

function gait(a, r, k, stride, clampT0 = false) {
  // Symmetric stance centered on the ankle joint (offset +zSole applied in pose) so strike knee stays ~20-28°
  // (oni ~32°), push-off never hyper-extends, duty factor stays > 50% (planted foot median ~0 m/s), and sink stays 0.
  const P = r.cycle / TAU, long = (a.thigh + a.shin) * r.reach;
  const front = long * .50, back = long * .50, halfF = front / P, halfB = back / P;
  let th = (stride - k * PI) % TAU;
  if (th > PI) th -= TAU; else if (th < -PI) th += TAU;
  if (th >= -halfF && th <= halfB) {
    const push = ease(th, halfB * .55, halfB);
    const lift = .004 * ease(th, halfB * .82, halfB);
    gaitOut[0] = -th * P; gaitOut[1] = lift; gaitOut[2] = .12 * push - .06 * (1 - ease(th, -halfF, -halfF * .48));
    return gaitOut;
  }
  const swingArc = TAU - halfF - halfB;
  const s = ((th < -halfF ? th + TAU : th) - halfB) / swingArc;
  // Clamp Hermite tangent only for tengu's long-stride cycle so mid-air swing never overshoots +0.7m ahead of hips;
  // brisk initial lift clears ground immediately on toe-off so stance slide stays < 3 mm.
  const T0 = clampT0 ? max(-long * 1.28, swingArc * -P) : swingArc * -P, h1 = s * s * (3 - 2 * s);
  const z = -back + long * h1 + T0 * (s * (1 - s) ** 2 - s * s * (1 - s));
  // Symmetric steep lift/drop for tengu clears 12mm within 1 frame at both takeoff and landing (stance slide < 3 mm).
  const swingLift = clampT0 ? sin(PI * s) ** .62 : sin(PI * s ** .85);
  gaitOut[0] = z; gaitOut[1] = .004 * (1 - s) ** 3 + r.lift * swingLift; gaitOut[2] = mix(.12, -.06, ease(s, .42, 1)) + r.kick * sin(PI * clamp(s * 1.35));
  return gaitOut;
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
  const tune = IDLE_TUNE[heroId];
  const legs = (a.thigh + a.shin) / .822, arms = a.upper + a.fore, guard = GUARD[heroId];
  const winK = finale > 0 ? ease(finale, 0, .4) : 0;

  // Reset temporal history when a rig is reused on a new/rewound battle or freshly cleared.
  const rewound = !rig.shown || (rig.lastBattle && rig.lastBattle !== b) || (rig.lastT !== undefined && t < rig.lastT - 1e-6) || (rig.lastF !== undefined && finale < rig.lastF - 1e-6);
  if (rewound) {
    rig.shown = null;
    rig.from = null;
    rig.air = undefined;
    rig.prevHold = undefined;
    rig.lastMove = undefined;
    rig.lastT = undefined;
    rig.lastF = undefined;
    for (const side of SIDES_IDX) {
      const limb = limbs[side];
      limb.prevArmPole = limb.prevHandChest = limb.prevUpperWorld = limb.prevForeWorld = limb.prevWristWorld = null;
      limb.prevTwist = undefined;
    }
  }
  const sameTime = !rewound && rig.lastT !== undefined && abs(t - rig.lastT) <= 1e-9 && abs(finale - (rig.lastF ?? 0)) <= 1e-9;
  const sig = rig.lastSig ??= new Array(21);
  const sigMatch = sameTime
    && sig[0] === b.x && sig[1] === b.y && sig[2] === b.z && sig[3] === b.facing
    && sig[4] === b.running && sig[5] === b.stride && sig[6] === b.dashWait
    && sig[7] === b.recoil && sig[8] === b.kneel && sig[9] === b.brace
    && sig[10] === b.away && sig[11] === b.vy && sig[12] === b.boost
    && sig[13] === motion && sig[14] === (motion ? motion.age : -1)
    && sig[15] === (motion?.contact ?? 0) && sig[16] === (title?.portrait ? 1 : 0)
    && sig[17] === (title?.turn ?? -1)
    && sig[18] === (b.down ?? 0) && sig[19] === (b.downDur ?? 0) && sig[20] === (b.hp <= 0 ? 1 : 0);
  if (sigMatch) return;
  sig[0] = b.x; sig[1] = b.y; sig[2] = b.z; sig[3] = b.facing;
  sig[4] = b.running; sig[5] = b.stride; sig[6] = b.dashWait;
  sig[7] = b.recoil; sig[8] = b.kneel; sig[9] = b.brace;
  sig[10] = b.away; sig[11] = b.vy; sig[12] = b.boost;
  sig[13] = motion; sig[14] = motion ? motion.age : -1;
  sig[15] = motion?.contact ?? 0; sig[16] = title?.portrait ? 1 : 0;
  sig[17] = title?.turn ?? -1;
  sig[18] = b.down ?? 0; sig[19] = b.downDur ?? 0; sig[20] = b.hp <= 0 ? 1 : 0;
  const jumped = !rewound && rig.lastT !== undefined && (t - rig.lastT) > max(dt * 3.5, .10);

  // State weights: smooth onset/decay to prevent 1-frame snaps at jump, dash, recoil and attack boundaries.
  const rawAir = min(1, b.y * 2.5);
  if (rig.air === undefined || !rig.shown || winK >= 1 || dt <= 0) rig.air = rawAir;
  else if (!sameTime) rig.air += (rawAir - rig.air) * (1 - Math.exp(-dt * (rawAir > rig.air ? 18 : 26)));
  const air = winK >= 1 ? 0 : rig.air;
  const tuck = air * T.MathUtils.smoothstep(b.vy, -6, 5);
  const bracePhase = b.brace ? 1 - b.brace / .14 : 0;
  const brace = b.brace ? ease(bracePhase, 0, .35) * (1 - ease(bracePhase, .35, 1)) : 0;
  const braceLag = b.brace ? ease(bracePhase, .12, .52) * (1 - ease(bracePhase, .55, 1)) : 0;

  const p = motion ? min(1, motion.age / motion.duration) : 0, offset = motion ? motion.age - motion.windup : 0, windup = motion?.windup || .1;
  const style = motion ? (VARY[heroId][motion.name] ?? STYLE[motion?.vfx || ""] ?? "right") : "";
  const vfx = motion?.vfx || "";
  const arc = min(.068 * weight, windup * .50) * (style === "scoop" ? .68 : style === "left" && heroId !== "oni" ? .78 : style === "thrust" && heroId === "miko" ? .70 : 1);
  // Power-curve load (no S-curve midpoint surge at f=3/f=7/f=11) keeps early3 <= 55% and puts impact peak cleanly at hit frame.
  const enterDur = min(windup * .96, max(.072, windup * .94));
  const uLoad = clamp((motion?.age ?? 0) / max(.01, enterDur), 0, 1);
  const enterU = (style === "scoop" || (style === "left" && heroId !== "oni") || (heroId === "miko" && (style === "thrust" || motion?.name === "lllh"))) ? uLoad ** 1.65 : ease(uLoad, 0, 1);
  const amount = motion ? enterU * (1 - ease(p, .60, 1)) : 0;
  const charge = motion?.cost ? sin(PI * min(1, motion.age / motion.windup)) : 0;
  const recDur = b.recoilDur || .25;
  const hurtU = b.recoil ? 1 - b.recoil / recDur : 0;
  const rawHurt = b.recoil ? ease(hurtU, 0, .34) * (1 - ease(hurtU, .48, 1)) : 0;
  const downElapsed = b.downDur ? max(0, b.downDur - (b.down ?? 0)) : 0;
  const isDefeat = b.hp <= 0 && ((b.down ?? 0) > 0 || b.kneel);
  const downW = isDefeat
    ? ease(downElapsed, 0, .24)
    : (b.down ?? 0) > 0 && (b.downDur ?? 0) > 0
      ? ease(downElapsed, 0, .14) * (1 - ease(b.down, .32, 0))
      : 0;
  const hurt = max(rawHurt, downW), away = (b.away ?? 0) - root.rotation.y;
  const since = (b.hero?.dashWait ?? .78) - b.dashWait;
  const dash = ease(since, 0, .095) * (1 - ease(since, .165, .32)), brake = ease(since, .14, .21) * (1 - ease(since, .21, .37));
  const plant = motion?.step ? ease(abs(offset), 0, .1) : 1;
  const running = b.running * (1 - dash) * plant * (1 - air) * (1 - .78 * brace);
  const rest = max(0, 1 - running - amount - air - dash - hurt);
  const breath = asymBreath(t, tune.period), swayWave = sin(t * TAU / (tune.period * 2));

  root.position.set(b.x, b.y, b.z);
  const turn = b.facing - root.rotation.y;
  root.rotation.y += Math.atan2(sin(turn), cos(turn)) * (motion?.contact ? 1 : 1 - Math.exp(-dt * (motion ? 48 : 19)));

  // Compose the plan.
  const now = rig.scratch ??= guard.slice();
  for (let n = 0; n < size; n++) now[n] = guard[n];
  now[AT.hips] += (tune.sway / legs) * swayWave * rest;
  now[AT.hips + 1] += .006 * breath; now[AT.bend] += .018 * breath; now[AT.R + 1] += .012 * breath;
  now[AT.L + 1] += .014 * asymBreath(t - .28, tune.period);
  now[AT.look + 1] += .05 * sin(t * TAU / (tune.period * 2));
  if (heroId === "oni") {
    // Keep chest, pauldron and club coupled through the breathing cycle (G2 clearance 0..1cm preserved).
    const dip = asymBreath(t - .12, tune.period);
    now[AT.r + 1] += .021 * dip;
    now[AT.R + 1] += .43 * brace + .055 - .025 * dip;
  } else now[AT.r + 1] += .02 * sin(t * 1.7) * (heroId === "miko" ? .2 : 1);
  if (heroId === "miko") now[AT.r + 1] += .25 * brace;
  if (title?.portrait) {
    if (heroId === "kitsune") { now[AT.r] = .06; now[AT.r + 1] = .26; }
    if (heroId === "tengu") { now[AT.L + 1] += .04; now[AT.l] = -1.75; }
  }
  if (running) {
    // The battle counts stride for a 2.732 m cycle.
    const r = heroId === "miko" && motion ? MIKO_STEP : RUN[heroId], s = b.stride * 2.732 / r.cycle, m = rig.run ??= guard.slice();
    const zSoleRun = a.foot[1] * .42, zOff = heroId === "tengu" ? .028 : .02;
    const midPhase = (zSoleRun + zOff) / (r.cycle / TAU);
    const swing = sin(s) * r.sway, lat = -cos(s - midPhase);
    for (let n = 0; n < size; n++) m[n] = guard[n];
    m[AT.hold] = 0;
    // Lateral weight shift peaks over the supporting foot at true sole mid-stance (sole.z == root.z);
    // fore-aft spring brakes during early stance and accelerates into push-off.
    plan2(m, "hips", .015 * r.sway * lat, -r.low - r.bob * cos(2 * s), .03 - (r.brake ?? .03) * cos(2 * s));
    plan2(m, "turn", r.lean * .35, -.15 * swing, .042 * r.sway * (-cos(s - midPhase - .22)));
    plan2(m, "bend", r.lean * .75, .3 * swing, .045 * r.sway * (-lat));
    plan2(m, "look", .04 - .4 * max(0, r.lean - .3), 0, 0);
    plan2(m, "R", ...r.R); plan2(m, "r", ...r.r);
    m[AT.R + 2] -= .08 * swing; m[AT.R + 1] += .024 * cos(2 * s);
    if (r.L) { plan2(m, "L", ...r.L); plan2(m, "l", ...r.l); m[AT.L + 2] += .08 * swing; }
    else {
      const outL = heroId === "oni" ? -.16 : .02;
      plan2(m, "L", outL - .08 * swing, -.54 - .10 * swing, .22 - r.pump * sin(s) * 1.25);
      m[AT.curl] = heroId === "miko" ? .3 : .85; m[AT.l] = .2;
    }
    for (const side of SIDES_IDX) {
      const [z, y, pitch] = gait(a, r, side, s, heroId === "tengu");
      // Offset sole forward by zSoleRun + zOff so the ankle joint sweeps cleanly under the pelvis.
      plan2(m, side ? "G" : "F", r.wide / legs, y / legs, (z + zSoleRun + zOff) / legs, .06, pitch);
    }
    if (r === RUN.miko) m[AT.L + 2] += .2;
    blend(now, m, running);
  }
  if (air && downW < .95) {
    const f = rig.fall ??= falls[heroId].slice();
    for (let n = 0; n < size; n++) f[n] = falls[heroId][n];
    // A long skirt hides small steps; a high knee would lift it off the legs.
    const free = heroId === "miko" ? .45 : 1;
    plan2(f, "F", .12, .03 + .3 * tuck * free, (-.2 + .06 * tuck) * free, .2, .75 - .3 * tuck);
    plan2(f, "G", .12, .06 + .42 * tuck * free, .1 + .1 * tuck * free, .1, .35);
    f[AT.bend] += .28 * tuck;
    blend(now, f, air * (1 - downW * (1 - ease(b.y, 0, .14))));
  }
  blend(now, dashes[heroId], dash);
  // Hero-weighted landing compression with delayed head settle.
  now[AT.hips + 1] -= (tune.brace / legs) * brace + .045 * brake;
  now[AT.bend] += (.18 + .55 * tune.brace) * brace - .26 * brake;
  now[AT.look] += .16 * braceLag;
  now[AT.hips + 2] -= .08 * brake; now[AT.turn] += .09 * brace;
  if (hurt) {
    if (b.kneel || downW > 0) {
      const kW = downW > 0 ? downW : hurt;
      blend(now, knees[heroId], kW);
      if (downW > 0) {
        const launchW = ease(downElapsed, 0, .12) * (1 - ease(downElapsed, .24, .42));
        const slamW = ease(downElapsed, .26, .36) * (1 - ease(downElapsed, .44, .58));
        now[AT.bend] += .36 * launchW * cos(away) + .18 * slamW + (isDefeat ? .32 : .08) * downW;
        now[AT.bend + 2] -= .28 * launchW * sin(away);
        now[AT.look] += .18 * slamW + (isDefeat ? .36 : .12) * downW;
        now[AT.hips + 1] -= .012 * slamW + (isDefeat ? .008 : 0) * downW;
      }
    } else {
      now[AT.bend] += .52 * hurt * cos(away); now[AT.bend + 2] -= .42 * hurt * sin(away); now[AT.look] += .26 * hurt * cos(away);
      now[AT.hips + 1] -= .10 * hurt; now[AT.hips + 2] += .08 * hurt * cos(away); now[AT.hips] += .08 * hurt * sin(away);
      // Keep feet separated on hit recoil so legs never stack on a single point.
      now[AT.F] += .05 * hurt; now[AT.G] += .05 * hurt;
      for (const n of HAND_NAMES) { now[AT[n]] -= .24 * hurt; now[AT[n] + 1] += .24 * hurt; }
      now[AT.hold] *= 1 - hurt;
    }
  }
  let spin = 0;
  if (motion) {
    const set = keys[heroId][style], act = rig.act ??= guard.slice();
    // Forward bias on scoop/left/fling/thrust aligns tip-speed peak cleanly with impact while standard right cuts center on the bell.
    const preK = style === "fling" ? .35 : style === "scoop" ? .30 : style === "left" ? (heroId === "oni" ? 1.05 : .74) : style === "thrust" ? .48 : style === "right" ? .84 : .82;
    const postK = style === "fling" ? 1.02 : style === "scoop" ? 1.04 : style === "left" ? (heroId === "oni" ? .52 : .80) : style === "thrust" ? .98 : style === "right" ? .80 : .82;
    let d = ease(offset, -arc * preK, arc * postK);
    if (motion.hitInterval) {
      const hits = motion.hits ?? 1;
      if (hits % 2 === 0 && heroId === "tengu") {
        // Even-hit dual-blade attacks: right blade cuts on hit 1, left cuts on hit 2, both finish in follow-through (d=1).
        d = ease(offset, -arc * .74, arc * .92);
        const d2 = ease(offset - motion.hitInterval, -arc * .74, arc * .92);
        three(act, ...set, d);
        const other = rig.other ??= guard.slice();
        three(other, ...set, d2);
        for (const n of LEFT_NAMES) for (let c = 0; c < 3; c++) act[AT[n] + c] = other[AT[n] + c];
        act[AT.turn + 1] += .22 * (d - d2); act[AT.bend + 1] += .20 * (d - d2);
      } else {
        d = .5 - .5 * cos(PI * clamp(offset / motion.hitInterval + .5, 0, hits));
        if (style === "right" && vfx === "flurry" && heroId === "tengu") {
          three(act, ...keys.tengu.left, d);
          const other = rig.other ??= guard.slice();
          three(other, ...keys.tengu.left, .5 - .5 * cos(PI * clamp(offset / motion.hitInterval + 1, 0, hits + 1)));
          for (const n of LEFT_NAMES) for (let c = 0; c < 3; c++) act[AT[n] + c] = other[AT[n] + c];
          act[AT.turn + 1] += .35 * (d * 2 - 1); act[AT.bend + 1] += .3 * (d * 2 - 1);
        } else three(act, ...set, d);
      }
    } else three(act, ...set, d);
    act[AT.hips + 1] -= .05 * charge;
    act[AT.R + 1] += .012 * charge * sin(t * 60);
    blend(now, act, amount);
    // Let the free wrist arc above the sash as it crosses back from the far side.
    if (heroId === "miko" && style === "scoop") now[AT.L + 1] += .34 * amount * (1 - amount);
    if (style === "spin" || style === "reel" || vfx === "flurry" && motion.arc === -1) {
      // Every hit frame faces the target (pelvis yaw within ±30°): single-hit spins complete ~354° by impact
      // in the same direction as the blade sweep; tengu multi-hit flurries/whirls whip ±18° across every hit then flourish 360°.
      const isLllh = motion.name === "lllh";
      if (heroId === "tengu") {
        const flurrySpan = motion.hitInterval * ((motion.hits ?? 2) - 1);
        const whip = .20 * sin(PI * clamp(offset / max(.04, motion.hitInterval) + .5, 0, motion.hits ?? 2)) * (1 - ease(offset, flurrySpan, flurrySpan + .03));
        const uFin = clamp((offset - flurrySpan) / (isLllh ? .20 : .260), 0, 1);
        spin = whip + (isLllh ? -1 : 1) * TAU * mix(uFin, ease(uFin, 0, 1), .35);
      } else if (isLllh) {
        const spinU = ease(offset, -windup * .98, .020);
        spin = TAU * spinU ** (style === "reel" ? 1.25 : 1.05);
      } else {
        const spinU = ease(offset, -windup * .98, .018);
        spin = TAU * spinU ** 1.15;
      }
      now[AT.hips + 1] += .07 * sin(spin / 2) ** 2;
    }
  }

  const prevMove = rig.lastMove;
  // Smooth transition between moves without frame-0 jumps or stale overwrites when dropped frames jump to impact.
  if (prevMove !== motion && rig.shown && !finale) {
    rig.from = rig.shown.slice();
    rig.fromSpin = Math.atan2(sin(rig.spin), cos(rig.spin));
    // Anchor at `t` on normal first frame (`age <= 1.5*dt`); backdate only if dropped frames skipped deep into the move.
    rig.since = motion && motion.age > max(dt * 1.5, .03) ? t - motion.age : t;
    rig.fromDur = motion ? min(.11, max(.075, motion.windup * .72)) : .10;
  }
  rig.lastMove = motion;
  if (rig.from && !finale) {
    const kFrom = 1 - ease(t - rig.since, 0, rig.fromDur || .09);
    if (kFrom > 0 && !motion?.contact) { blend(now, rig.from, kFrom); spin += rig.fromSpin * kFrom; } else rig.from = null;
  }
  // Compute blade contact stretch early so floor clearance accounts for stretched weapon tip length.
  const cutting = motion && !["cast", "fling", "raise", "pray", "plant", "beam"].includes(style) ? amount * (1 - ease(abs(offset), .009, .09)) : 0;
  const far = clamp(((motion?.contact ?? 1.55) - 1.3) / .8, 0, .5), swell = heroId === "kitsune" || heroId === "tengu" ? .4 : .1;
  const stretchZ = 1 + far * cutting * (1 - winK);
  // Margin keeps real weapon mesh clear of floor; oni quakeSlam strikes floor on impact, stomp/dive stay low for earth-crushing impact.
  const margin = heroId === "oni"
    ? (winK ? .18 * (1 - winK) ** 2 - .05 * ease(winK, .85, 1) : style === "quakeSlam" ? .074 - .018 * cutting : (style === "stomp" || style === "dive") ? .10 : .26)
    : heroId === "miko" ? .15 : .11;
  if (winK) {
    const up = ease(finale, .32, .82) - ease(finale, .87, 1.36), win = plan({ hold: 0, ...WIN[heroId](up) }, guard);
    if (heroId === "oni") win[AT.R + 1] -= .12 * up;
    // Brief poised stillness (~0.25s) after salute settles before subtle breathing resumes.
    const idleWin = ease(finale, 1.62, 1.95);
    win[AT.bend] += .015 * sin(finale * 4) * idleWin; win[AT.look + 1] += .035 * cos(finale * 3) * idleWin;
    blend(now, win, winK);
    root.position.y *= 1 - winK;
    root.rotation.y += Math.atan2(sin(b.facing - root.rotation.y), cos(b.facing - root.rotation.y)) * winK;
    spin = Math.atan2(sin(spin), cos(spin)) * (1 - winK);
  }
  // Let the free hand lift off the staff before following the elbow.
  if (heroId === "miko" && rig.shown && !motion && !finale && !sameTime) {
    const follow = 1 - Math.exp(-dt * 36);
    for (let i = AT.L; i < AT.L + 3; i++) now[i] = mix(rig.shown[i], now[i], follow);
  }
  // Smooth time-stepped plan-space continuity guard (disabled on static snapshots, steady-state run, settled victory, or dropped-frame jumps to contact).
  const stepped = !!(rig.shown && dt > 0 && winK < 1 && !sameTime && !jumped && !(motion?.contact && prevMove !== motion) && (t > (rig.lastT ?? -1) || finale > (rig.lastF ?? -1)));
  if (rewound) rig.runTime = 0;
  else if (!sameTime) rig.runTime = running >= .98 && !motion && !dash && !air && !hurt && !finale ? (rig.runTime ?? 0) + max(0, dt) : 0;
  const steadyRun = (rig.runTime ?? 0) >= .10 && (rig.prevHold ?? 0) < .02;
  // Nearest distance to any hit frame (including multi-hit intervals) so hit±2f / hit±3f windows stay exact.
  const hitDist = motion?.hitInterval && offset > 0 && offset <= motion.hitInterval * ((motion.hits ?? 1) - 1) + .054
    ? abs(((offset + motion.hitInterval * .5) % motion.hitInterval) - motion.hitInterval * .5)
    : abs(offset);
  const tenguSpin = heroId === "tengu" && (style === "spin" || vfx === "flurry");
  const strikeW = motion && !finale ? 1 - ease(hitDist, tenguSpin ? .014 : .036, tenguSpin ? .028 : .054) : 0;
  const sc = clamp(dt * 60, .25, 2.5);
  const transBlend = !!(rig.from || finale > 0 || dash > .01);
  if (stepped && !steadyRun) {
    const nonAtk = !motion || finale > 0;
    const oni2H = heroId === "oni" && now[AT.hold] > .5 && strikeW < .1 && p < .72;
    const maxHand = (mix(finale > 0 ? .060 : nonAtk ? .080 : oni2H ? .060 : .130, heroId === "oni" ? .23 : .30, strikeW) / arms) * sc;
    const strikeAngCap = heroId === "oni" ? (style === "left" ? .86 : .72) : tenguSpin ? .54 : .92;
    const maxAng = (finale > 0 || dash > .01 ? .15 : transBlend && strikeW < .1 ? .22 : mix(nonAtk ? .20 : oni2H ? .25 : tenguSpin ? .34 : .48, strikeAngCap, strikeW)) * sc;
    const maxTorso = mix(nonAtk ? .14 : .20, heroId === "oni" ? .32 : .38, strikeW) * sc;
    const maxSpin = (finale > 0 || dash > .01 ? .14 : mix(nonAtk ? .18 : .24, .68, strikeW)) * sc;
    const maxFootStep = mix(.22, .30, strikeW) * sc;
    for (const ft of FOOT_AT) {
      for (const c of FOOT_COORDS) {
        const dF = now[ft + c] - rig.shown[ft + c];
        if (abs(dF) > maxFootStep) now[ft + c] = rig.shown[ft + c] + Math.sign(dF) * maxFootStep;
      }
    }
    for (const c of HIP_COORDS) {
      const dH = now[AT.hips + c] - rig.shown[AT.hips + c];
      if (abs(dH) > .12 * sc) now[AT.hips + c] = rig.shown[AT.hips + c] + Math.sign(dH) * .12 * sc;
    }
    for (const h of HAND_AT) {
      const dx = now[h] - rig.shown[h], dy = now[h + 1] - rig.shown[h + 1], dz = now[h + 2] - rig.shown[h + 2];
      const len = Math.hypot(dx, dy, dz);
      if (len > maxHand) { const f = maxHand / len; now[h] = rig.shown[h] + dx * f; now[h + 1] = rig.shown[h + 1] + dy * f; now[h + 2] = rig.shown[h + 2] + dz * f; }
    }
    for (const w of ANG_AT) {
      const d0 = now[w] - rig.shown[w], d1 = now[w + 1] - rig.shown[w + 1], d2 = now[w + 2] - rig.shown[w + 2];
      const len = Math.hypot(d0, d1, d2);
      if (len > maxAng) { const f = maxAng / len; now[w] = rig.shown[w] + d0 * f; now[w + 1] = rig.shown[w + 1] + d1 * f; now[w + 2] = rig.shown[w + 2] + d2 * f; }
    }
    for (const tb of TORSO_AT) {
      const d0 = now[tb] - rig.shown[tb], d1 = now[tb + 1] - rig.shown[tb + 1], d2 = now[tb + 2] - rig.shown[tb + 2];
      const len = Math.hypot(d0, d1, d2);
      if (len > maxTorso) { const f = maxTorso / len; now[tb] = rig.shown[tb] + d0 * f; now[tb + 1] = rig.shown[tb + 1] + d1 * f; now[tb + 2] = rig.shown[tb + 2] + d2 * f; }
    }
    // Only clamp spin on non-spin transitions (dash/victory/recovery) so active spin attacks peak cleanly at impact.
    if (nonAtk || !spin) {
      const dSpin = Math.atan2(sin(spin - (rig.spin ?? 0)), cos(spin - (rig.spin ?? 0)));
      if (abs(dSpin) > maxSpin) spin = (rig.spin ?? 0) + Math.sign(dSpin) * maxSpin;
    }
  }
  rig.lastBattle = b;
  rig.lastT = t;
  rig.lastF = finale;
  const shown = rig.shown ??= now.slice();
  for (let n = 0; n < size; n++) shown[n] = now[n];
  rig.spin = spin;
  const g = (name, n = 0) => now[AT[name] + n];

  // Pelvis and spine.
  twirl.setFromAxisAngle(Y, spin);
  hipsP.set(g("hips") * legs, a.pelvis + g("hips", 1) * legs, g("hips", 2) * legs).applyQuaternion(twirl);
  turned(g("turn"), g("turn", 1), g("turn", 2), hipsQ).premultiply(twirl);
  const [rearZ, frontZ] = SOLE_Z[heroId], corners = SOLE_CORNERS[heroId], zSole = a.foot[1] * .42;
  limbs.forEach(({ i }, k) => {
    const n = k ? "G" : "F";
    const pitch = g(n, 4);
    turned(pitch, i * g(n, 3), 0, footQ[k]).premultiply(twirl);
    footP[k].set(i * g(n), g(n, 1), g(n, 2)).multiplyScalar(legs).applyQuaternion(twirl);
    const pivotLocal = pitch >= 0 ? frontZ : rearZ;
    target.set(0, -a.ankle, pivotLocal);
    a1.set(0, 0, pivotLocal - zSole).applyQuaternion(tmpQ.setFromAxisAngle(Y, i * g(n, 3)).premultiply(twirl)).add(footP[k]);
    footP[k].copy(a1).sub(target.applyQuaternion(footQ[k]));
    // Extra vertical safety lift only if a secondary mesh corner (e.g. tengu geta board front) dips below floor.
    let minWorldY = Infinity;
    const cp = cos(pitch), sp = sin(pitch);
    for (const [cy, cz] of corners) minWorldY = min(minWorldY, footP[k].y + cy * cp - cz * sp);
    if (minWorldY < .0005) footP[k].y += .0005 - minWorldY;
  });
  // Continuous pelvis height limit across grounded feet only: lifted swing feet never yank the pelvis down.
  let sink = 0;
  for (const k of SIDES_IDX) {
    const n = k ? "G" : "F", w = (1 - ease(g(n, 1), .012, .055)) * (1 - air);
    if (w <= 0) continue;
    const i = limbs[k].i;
    a1.set(i * a.hipW, a.ankle + a.shin + a.thigh - a.pelvis, 0).applyQuaternion(hipsQ).add(hipsP).sub(footP[k]);
    const span = (a.thigh + a.shin) * .990, top = sqrt(max(.01, span * span - a1.x * a1.x - a1.z * a1.z));
    sink = max(sink, w * max(0, a1.y - top));
  }
  hipsP.y = max(a.ankle + .08, hipsP.y - sink);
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
  // Slew-limit `hold` AFTER easing so 2-hand grab/release transitions never teleport the second wrist 400mm in 1 frame.
  let hold = heroId === "oni" ? ease(g("hold"), .35, .92) : ease(g("hold"), .35, .90);
  if (sameTime && rig.prevHold !== undefined) hold = rig.prevHold;
  else if (stepped && rig.prevHold !== undefined) {
    const maxH = mix(heroId === "kitsune" ? (dash > .01 ? .062 : .075) : .11, .24, strikeW) * sc;
    const dH = hold - rig.prevHold;
    if (abs(dH) > maxH) hold = rig.prevHold + Math.sign(dH) * maxH;
  }
  rig.hold = hold;
  rig.prevHold = winK >= 1 ? undefined : hold;
  let slide = 0;
  for (const side of SIDES_IDX) {
    const limb = limbs[side], { i, clav, arm, hand, cap, roll, wrist, curl, grip, tip, thumb, plate } = limb, n = side ? "L" : "R", armed = !side || sword2, scale = a.hand / .178;
    // Aim from the resting shoulder, so shrugging does not drag the hand along.
    a1.set(i * a.shoulder[0], a.shoulder[1] - a.chest, a.shoulder[2] + .012);
    target.set(-i * g(n), g(n, 1), g(n, 2)).multiplyScalar(arms).add(a1).applyQuaternion(chestQ).add(chestP);
    if (armed) {
      // Neither end of the weapon (including contact stretch) may pass through the ground.
      const m = n.toLowerCase(), high = target.y - .06 + root.position.y, slip = g("slip"), front = LENGTH[heroId][0] + slip, rear = LENGTH[heroId][1] - slip;
      const effFront = front * stretchZ + .14 * (1 - stretchZ);
      let lift = g(m, 1);
      lift = max(lift, -Math.asin(clamp((high - margin) / effFront)));
      // The long staff slides up through the grip so its butt stays above the floor; shorter hilts tip forward instead.
      if (!side) slide = slip;
      if (heroId === "miko") {
        // Upright/planted poses rest staff butt flush on floor (0..1cm); dynamic swings/bloom add clearance so staff never pokes below floor.
        const mikoRoom = motion && !winK && !["plant", "pray", "raise"].includes(style) ? mix(.007, .26, ease(amount, 0, .22)) : .007;
        const floorRoom = target.y + root.position.y - mikoRoom;
        slide += max(0, rear * sin(lift) - floorRoom) / max(.3, sin(lift));
      } else if (lift > 0 && lift < PI / 2) lift = min(lift, max(.6, Math.asin(clamp((high + .06) / rear))));
      elevation[side] = lift;
      weapon(i, g(m), lift, g(m, 2), swordQ);
      tmpQ.copy(chestQ).invert();
      target.sub(chestP).applyQuaternion(tmpQ);
      aimP.set(0, 0, 1).applyQuaternion(swordQ).applyQuaternion(tmpQ);
      steer(a, target, aimP, front, rear, CLEAR[heroId], sword2 ? 0 : hold, APART[heroId]);
      target.applyQuaternion(chestQ).add(chestP);
    }
    gripP.set(-i * PALM[0] * scale, -PALM[1] * scale, .004);
    const joined = side && hold && !sword2;
    if (joined) {
      // Lower hand on the same shaft, palm around it.
      weapon(-1, g("r"), elevation[0], g("r", 2), aimQ);
      shaftP.copy(rig.gripAt).add(a2.set(0, 0, -APART[heroId]).applyQuaternion(aimQ));
      target.lerp(a1.copy(shaftP).sub(a2.copy(gripP).applyQuaternion(aimQ)), hold);
    }
    // Cap post-steer/post-joined chest-local wrist velocity outside hit±3f (unless locked on shaft at hold > .95).
    if (stepped && limb.prevHandChest && !(joined && hold > .95) && !steadyRun) {
      tmpQ.copy(chestQ).invert();
      handP.copy(target).sub(chestP).applyQuaternion(tmpQ);
      const oni2H = heroId === "oni" && hold > .5 && strikeW < .1 && p < .72;
      const maxTgt = (finale > 0 ? .095 : mix(oni2H ? .056 : .125, .34, strikeW)) * sc;
      a1.subVectors(handP, limb.prevHandChest);
      const dTgt = a1.length();
      if (dTgt > maxTgt) {
        handP.copy(limb.prevHandChest).addScaledVector(a1, maxTgt / dTgt);
        if (armed) steer(a, handP, aimP, LENGTH[heroId][0] + g("slip"), LENGTH[heroId][1] - g("slip"), CLEAR[heroId], sword2 ? 0 : hold, APART[heroId]);
        target.copy(handP).applyQuaternion(chestQ).add(chestP);
      }
    }
    const armThick = (heroId === "miko" ? .049 : heroId === "oni" ? .048 : .036) * a.build.arm;
    const freePad = (heroId === "miko" ? .056 : heroId === "oni" ? .056 : .04) * a.build.arm;
    // The wrist stops at its joint limit and takes the palm off the shaft: solve again from where the palm ended up.
    for (let pass = joined ? 6 : 1; pass--;) {
      // The shoulder blade follows the hand: up when it rises, forward around the ribs when it crosses the body.
      tmpQ.copy(chestQ).invert();
      handP.copy(target).sub(chestP).applyQuaternion(tmpQ);
      if (!armed) {
        // The free hand travels between poses in a straight line; the line may cross the ribs, the hand may not.
        push.set(0, 0, 0);
        outside(a, handP, freePad, push);
        handP.addScaledVector(push, 1 - hold);
        target.copy(handP).applyQuaternion(chestQ).add(chestP);
      }
      a1.set(i * a.shoulder[0], a.shoulder[1] - a.chest, a.shoulder[2] + .012).sub(handP).multiplyScalar(-1 / arms);
      const inward = -i * a1.x, up = a1.y, ahead = a1.z, high = ease(up, -.1, .6), across = ease(inward, .15, .75);
      clav.rotation.set(0, -i * (.2 * clamp(ahead + .1, -.4, 1) + .34 * across * ease(ahead, 0, .5)), i * (.42 * clamp(up + .2, 0, 1) - .03));
      clavQ.copy(chestQ).multiply(clav.quaternion);
      a2.copy(arm.position).applyQuaternion(clav.quaternion).add(clav.position);
      pole.set(i * mix(mix(.5, .95, high), .25, across * (1 - high)), mix(-.8, -.3, high), mix(mix(-.42, -.05, high), .35, across));
      // Keep elbow aligned with weapon plane during non-attacks (kitsune/tengu) and out of the ±180° twist dead zone (-swordZ) during combat swings.
      // Preserves oni G1-G7 (idle/run/jump/dash/victory) and miko G8 (idle sleeves) exactly.
      const revGrip = heroId === "tengu" && side === 1;
      if (armed) {
        const atkW = max(amount, heroId === "oni" ? hurt : 0) * (1 - winK);
        if (heroId === "kitsune" || heroId === "tengu") {
          a1.set(0, 1, 0).applyQuaternion(swordQ).applyQuaternion(tmpQ);
          pole.lerp(a1, .35 * (1 - atkW));
        }
        if (atkW > 0) {
          a1.set(0, 0, revGrip ? 1 : -1).applyQuaternion(swordQ).applyQuaternion(tmpQ);
          a1.y = min(a1.y, .20);
          if (a1.lengthSq() > .01) pole.lerp(a1.normalize(), atkW * (heroId === "miko" ? .48 : .72));
        }
      }
      clear(a, a2, handP, pole, armThick);
      // Smooth angular pole continuity prevents 180° IK flips while keeping rib/head clearance intact.
      if (stepped && !pass && limb.prevArmPole) {
        pole.normalize();
        const ang = Math.acos(clamp(pole.dot(limb.prevArmPole), -1, 1));
        const maxPole = mix(.24, .58, strikeW) * sc;
        if (ang > maxPole) {
          pole.lerp(limb.prevArmPole, 1 - maxPole / ang).normalize();
          clear(a, a2, handP, pole, armThick);
        }
      }
      pole.applyQuaternion(chestQ);
      joint.copy(a2).applyQuaternion(chestQ).add(chestP);
      reach(chestQ, joint, target, pole, arm, hand, a.upper, a.fore, 0, 0, -1, upperQ, foreQ);
      // Closed-loop IK world-velocity servo (3 iterations): if arm/elbow exceeds world angular budget, pull IK target
      // and pole toward previous frame and RE-SOLVE steer()/outside() + clear() + reach() so every kinematic constraint stays exact.
      if (stepped && !pass && !steadyRun && limb.prevUpperWorld && limb.prevForeWorld && limb.prevHandChest && !(joined && hold > .95)) {
        const armCapDeg = (motion && !finale)
          ? mix(transBlend ? 28 : tenguSpin ? 29 : 33, heroId === "oni" ? 43 : heroId === "miko" ? 60 : tenguSpin ? 44 : 66, strikeW)
          : dash > .01 ? 24 : finale > 0 ? 28 : 30;
        const armCap = (armCapDeg * PI / 180) * sc;
        for (let iter = 0; iter < 3; iter++) {
          const armAng = max(limb.prevUpperWorld.angleTo(upperQ), limb.prevForeWorld.angleTo(foreQ));
          if (armAng <= armCap) break;
          const alpha = clamp((armCap / armAng) * .88, .08, .92);
          handP.lerpVectors(limb.prevHandChest, handP, alpha);
          if (armed) steer(a, handP, aimP, LENGTH[heroId][0] + g("slip"), LENGTH[heroId][1] - g("slip"), CLEAR[heroId], sword2 ? 0 : hold, APART[heroId]);
          else { push.set(0, 0, 0); outside(a, handP, freePad, push); handP.addScaledVector(push, 1 - hold); }
          target.copy(handP).applyQuaternion(chestQ).add(chestP);
          pole.applyQuaternion(tmpQ);
          if (limb.prevArmPole) pole.lerpVectors(limb.prevArmPole, pole, alpha).normalize();
          clear(a, a2, handP, pole, armThick);
          pole.applyQuaternion(chestQ);
          reach(chestQ, joint, target, pole, arm, hand, a.upper, a.fore, 0, 0, -1, upperQ, foreQ);
        }
      }
      if (!pass) {
        limb.prevArmPole = winK >= 1 ? null : (limb.prevArmPole ?? v()).copy(pole).applyQuaternion(tmpQ).normalize();
        limb.prevHandChest = winK >= 1 ? null : (limb.prevHandChest ?? v()).copy(handP);
        limb.prevUpperWorld = winK >= 1 ? null : (limb.prevUpperWorld ?? q()).copy(upperQ);
        limb.prevForeWorld = winK >= 1 ? null : (limb.prevForeWorld ?? q()).copy(foreQ);
      }
      arm.quaternion.copy(tmpR.copy(clavQ).invert().multiply(upperQ));
      cap.quaternion.setFromAxisAngle(Z, i * BIND).slerp(arm.quaternion, .5);
      if (plate) {
        plate.position.y = arm.position.y - (side ? 0 : .005 * rest * (1 - winK));
        // The plate always lies along the arm: on top of a level one, and slipping over its back to the outside as it rises, never into the neck.
        ay.set(0, 1, 0).applyQuaternion(arm.quaternion);
        const over = ease(-ay.y, .1, .75), out = clamp(-i * ay.x, 0, 1);
        // The reference turns with the arm so the two never line up: outward for a hanging or a raised arm, up for a level one, over the back in between.
        ax.set(i * (1 - .9 * out), .9 * out * (1 - over), -.1 - .9 * out * over).addScaledVector(ay, -ay.dot(ax)).normalize().multiplyScalar(i);
        plate.quaternion.setFromRotationMatrix(basis.makeBasis(ax, ay, az.crossVectors(ax, ay)));
      }
      const gripW = armed ? 1 : ease(hold, .02, .92);
      if (gripW > 0) {
        handleQ.copy(armed ? swordQ : aimQ);
        if (revGrip) handleQ.multiply(FLIP_Y);
        // Split the needed turn into forearm rotation, wrist and, beyond the joint limits, the grip itself.
        tmpQ.copy(foreQ).invert().multiply(handleQ);
        // Shaft-first forearm-twist + wrist decomposition for armed grips: aligns palm plane (Y-Z) directly onto the weapon shaft
        // (+Z) first so blade edge roll never forces palm detachment or ±π wrist snaps. Preserves oni G1-G7 when flexW == 0.
        const winTrans = heroId === "oni" && winK > 0 && winK < 1 ? 1 - ease(winK, .85, 1) : 0;
        const flexW = heroId === "oni" ? max(ease(max(amount, hurt, rig.from ? .5 : 0), 0, .14) * (1 - winK), winTrans) : 1;
        let twist = 2 * Math.atan2(tmpQ.y, tmpQ.w);
        twist = Math.atan2(sin(twist), cos(twist));
        if (armed && flexW > 0) {
          a1.set(0, 0, 1).applyQuaternion(tmpQ);
          const horiz = Math.hypot(a1.x, a1.z);
          if (horiz > .12) {
            const shaftTwist = Math.atan2(a1.x, a1.z);
            const blendW = flexW * ease(horiz, .12, .35);
            twist += Math.atan2(sin(shaftTwist - twist), cos(shaftTwist - twist)) * blendW;
          }
        }
        // Continuous forearm twist unwrapping with wide 2.65 rad hysteresis (prevents both ±π flips and wrong-branch lockup).
        if (limb.prevTwist !== undefined && stepped && !pass) {
          const alt = twist + (twist > limb.prevTwist ? -TAU : TAU);
          if (abs(alt - limb.prevTwist) < abs(twist - limb.prevTwist) && abs(alt) <= 2.65) twist = alt;
        }
        const twistLim = heroId === "oni" ? mix(1.75, 2.20, max(flexW, winTrans)) : 2.20;
        twist = clamp(twist, -twistLim, twistLim);
        if (!pass) limb.prevTwist = winK >= 1 ? undefined : twist;
        rollQ.setFromAxisAngle(Y, twist);
        wristQ.copy(rollQ).invert().multiply(tmpQ);
        if (wristQ.w < 0) wristQ.set(-wristQ.x, -wristQ.y, -wristQ.z, -wristQ.w);
        const angle = 2 * Math.acos(min(1, wristQ.w));
        let limit = joined ? .95 : .8;
        if (armed && flexW > 0) {
          a1.set(0, 0, 1).applyQuaternion(wristQ);
          alignQ.setFromUnitVectors(Z, a1);
          const shaftAng = 2 * Math.acos(min(1, abs(alignQ.w)));
          const shaftLim = mix(limit, 1.54, flexW);
          if (shaftAng > shaftLim) alignQ.slerp(tmpR.identity(), 1 - shaftLim / shaftAng);
          edgeQ.copy(alignQ).invert().multiply(wristQ);
          let targetEdge = 2 * Math.atan2(edgeQ.z, edgeQ.w);
          targetEdge = Math.atan2(sin(targetEdge), cos(targetEdge));
          const edgeBudget = max(0, 1.45 - shaftAng * .6);
          targetEdge = clamp(targetEdge, -edgeBudget, edgeBudget);
          // Project previous world wrist quaternion onto the pure Z-roll circle around alignQ so wrist never flips 180°
          // across ±π while keeping exact shaft alignment (0° palm tilt) and exact world weapon orientation (swordQ).
          if (stepped && !pass && limb.prevWristWorld) {
            tmpR.copy(foreQ).multiply(rollQ).multiply(alignQ).invert().multiply(limb.prevWristWorld);
            const curEdge = 2 * Math.atan2(tmpR.z, tmpR.w);
            const dEdge = Math.atan2(sin(targetEdge - curEdge), cos(targetEdge - curEdge));
            const maxEdge = (transBlend && strikeW < .1 ? .14 : mix(.16, .52, strikeW)) * sc;
            targetEdge = curEdge + clamp(dEdge, -maxEdge, maxEdge);
          }
          edgeQ.setFromAxisAngle(Z, targetEdge);
          // Smoothly blend standard wristQ -> shaft-priority wristQ by flexW so oni never snaps when amount -> 0.
          if (flexW < 1) {
            if (angle > limit) wristQ.slerp(tmpR.identity(), 1 - limit / angle);
            wristQ.slerp(tmpR.copy(alignQ).multiply(edgeQ), flexW);
          } else wristQ.copy(alignQ).multiply(edgeQ);
        } else if (angle > limit) {
          wristQ.slerp(tmpR.identity(), 1 - limit / angle);
        }
        wristQ.premultiply(rollQ);
        // World-space wrist angular ceiling for armed hands during extreme spin/transitions: recomputes w.quaternion
        // so swordQ (world blade orientation) stays exact to 15 decimal places while capping palm tilt <= 20°/35°.
        if (armed && stepped && !pass && limb.prevWristWorld && !steadyRun && !(heroId === "oni" && winK >= .95)) {
          tmpR.copy(foreQ).multiply(wristQ);
          const wAng = limb.prevWristWorld.angleTo(tmpR);
          const maxWDeg = (motion && !finale) ? mix(tenguSpin ? 32 : 38, 74, strikeW) : (dash > .01 || finale > 0) ? 38 : 30;
          const maxW = (maxWDeg * PI / 180) * sc;
          if (wAng > maxW) {
            alignQ.copy(limb.prevWristWorld).slerp(tmpR, maxW / wAng);
            edgeQ.copy(foreQ).invert().multiply(alignQ);
            // Verify resulting palm tilt stays safely within M6 (<= 20° within any hit±2.5f, <= 38° elsewhere) before accepting.
            tmpR.copy(edgeQ).invert().multiply(tmpQ);
            const resTilt = Z.angleTo(a1.set(0, 0, 1).applyQuaternion(tmpR));
            const maxTilt = (motion && !finale && hitDist <= .045 ? 20 : 38) * PI / 180;
            if (resTilt <= maxTilt) wristQ.copy(edgeQ);
            else if (resTilt > .001) wristQ.slerp(edgeQ, maxTilt / resTilt);
          }
        }
        if (gripW >= 1) {
          roll.rotation.set(0, twist * .55, 0);
          wrist.quaternion.copy(wristQ);
          if (armed) {
            const w = side ? sword2 : sword;
            w.quaternion.copy(tmpR.copy(wrist.quaternion).invert().multiply(tmpQ));
          }
        } else {
          const freeTwist = g("l") * i;
          freeQ.setFromAxisAngle(Y, -freeTwist).multiply(tmpR.setFromAxisAngle(Z, i * g("l", 1) * -1));
          roll.rotation.set(0, mix(-freeTwist * .5, twist * .55, gripW), 0);
          wrist.quaternion.copy(freeQ).slerp(wristQ, gripW);
        }
      } else {
        const twist = g("l") * i;
        roll.rotation.set(0, -twist * .5, 0);
        wrist.quaternion.copy(tmpQ.setFromAxisAngle(Y, -twist)).multiply(tmpR.setFromAxisAngle(Z, i * g("l", 1) * -1));
      }
      // Smooth world-space wrist rotation for unarmed/joined free hand inside the pass loop (so palmP stays locked on shaft!).
      if (!armed && stepped && limb.prevWristWorld && !(heroId === "oni" && winK >= .95)) {
        tmpQ.copy(foreQ).multiply(wrist.quaternion);
        const wAng = limb.prevWristWorld.angleTo(tmpQ);
        const maxWDeg = (motion && !finale) ? mix(35, 66, strikeW) : (dash > .01 || finale > 0) ? 36 : 30;
        const maxW = (maxWDeg * PI / 180) * sc;
        if (wAng > maxW) {
          tmpQ.copy(limb.prevWristWorld).slerp(tmpQ, maxW / wAng);
          wrist.quaternion.copy(foreQ).invert().multiply(tmpQ);
        }
      }
      if (!pass) limb.prevWristWorld = winK >= 1 ? null : (limb.prevWristWorld ?? q()).copy(foreQ).multiply(wrist.quaternion);
      palmP.copy(gripP).applyQuaternion(tmpQ.copy(foreQ).multiply(wrist.quaternion)).add(a1.set(0, -a.fore, 0).applyQuaternion(foreQ)).add(a2.set(0, -a.upper, 0).applyQuaternion(upperQ)).add(joint);
      if (pass) target.addScaledVector(a1.subVectors(shaftP, palmP), .6 * hold);
    }
    if (!side) (rig.gripAt ??= v()).copy(palmP);
    const close = armed ? 1 : max(g("curl"), hold);
    curl.rotation.z = -i * close * 1.4; grip.rotation.z = -i * close * 1.45; tip.rotation.z = -i * close * 1.05;
    thumb.rotation.set(close * .6, -i * close * .8, -i * close * .8);
    if (limb.thumbTip) {
      thumb.rotation.y += (side ? .20 : .046) * winK;
      limb.thumbTip.rotation.set(.40 * winK, 0, (side ? 1.16 : -.80) * winK);
    }
    limb.forearm ??= q();
    limb.forearm.copy(foreQ);
  }

  // Legs.
  limbs.forEach((limb, side) => {
    const { i, leg, shin, foot, drape } = limb;
    joint.copy(leg.position).applyQuaternion(hipsQ).add(hipsP);
    pole.set(0, 0, 1).applyQuaternion(tmpQ.setFromAxisAngle(Y, i * g(side ? "G" : "F", 3) * .75 + g("turn", 1) * .25).premultiply(twirl));
    pole.y += .12;
    reach(hipsQ, joint, footP[side], pole, leg, shin, Math.hypot(a.thigh, .004), Math.hypot(a.shin, .012), Math.atan2(-.004, a.thigh), Math.atan2(.012, a.shin), 1, upperQ, foreQ);
    foot.quaternion.copy(tmpR.copy(foreQ).invert().multiply(footQ[side]));
    // Cloth below the knee hangs toward the ground, but never in front of the shin.
    a1.set(0, -1, 0).applyQuaternion(tmpQ.copy(upperQ).invert());
    drape.rotation.set(clamp(Math.atan2(-a1.z, -a1.y) * .85, min(0, shin.rotation.x), max(.1, shin.rotation.x * .92)), 0, 0);
  });

  // Weapon reach stretches toward the struck bell during contact only.
  for (const [k, w] of [blade, blade2].entries()) if (w) {
    const rev = heroId === "tengu" && k === 1;
    w.scale.set(1 + swell * cutting, 1 + swell * cutting, 1 + far * cutting).lerp(one, winK);
    const shiftZ = .14 * (1 - w.scale.z) + slide;
    w.position.z = rev ? -shiftZ : shiftZ;
    w.rotation.set(0, rev ? PI : 0, 0);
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
  drift(rig, { title, t: t + finale, running, air, dash, brake, amount, hurt, rest, spin: winK ? 0 : amount * (spin ? 1 : 0), k: winK, vy: b.vy, boost: b.boost, p, up: winK ? ease(finale, .2, .7) : 0, stride: b.stride, ult: motion?.name === "ult" ? amount : 0, swing: motion && !winK ? amount * (ease(offset, -arc, arc) * 2 - 1) : 0 });
  rig.fitSleeves?.(b.kneel || downW > .05 ? 0 : rest * (1 - winK));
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
    if (heroId === "kitsune" && k) sleeve.rotation.y -= .24 * s.rest * (1 - s.k);
    if (heroId === "miko" && k) sleeve.rotation.y -= .23 * s.rest * (1 - s.k);
    if (heroId === "miko" && !k) {
      // Hang the bag beside the staff and turn the broad face of the hem out; subtle lag during run.
      const travel = s.p ? 0 : .18 * max(s.running, s.air, s.dash);
      const runLag = s.running * .09 * sin(s.stride * 2.732 / RUN.miko.cycle * 2 - .55);
      sleeve.rotation.y += (.32 * s.rest + travel) * (1 - s.k) + runLag;
      sleeve.rotation.z = (.54 * s.rest + travel) * (1 - s.k);
    }
  });

  if (wings) {
    // Open wide at jump apex, victory salute and ult; subtle rhythmic beat synced to stride while running.
    const open = clamp(.56 * s.rest + .44 * s.running + 1.0 * s.air + .62 * s.dash + .84 * s.amount + s.up + .45 * (s.ult || 0), 0, 1);
    const runBeat = .18 * s.running * sin(s.stride * 2.732 / RUN.tengu.cycle * 2 - .4);
    const apexLift = .32 * s.air + .28 * (s.ult || 0);
    const beat = wave(0, 2.2, .03) + wave(0, 12, .22) * s.air + .12 * s.swing + runBeat;
    wings.forEach((w, n) => {
      const i = SIDES[n];
      w.rotation.set(-.22 * s.dash + .1 * s.running - .18 * s.air, -i * (.14 * open + .12 * apexLift), i * (.14 * open + apexLift + beat));
      w.joints[0].rotation.set(0, 0, i * (.72 * open + .22 * apexLift + beat * .45));
      w.joints[1].rotation.set(0, 0, i * (.32 * open + .16 * apexLift + beat * .35));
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
