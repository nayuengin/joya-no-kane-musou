// The single source of proportion: the design chart, the meshes and the motion all read these numbers.
// Heights are joint centres above the ground in metres, standing, soles included.
export const ANATOMY = {
  // Lean young swordsman, 6.7 heads. Average limb ratios, slightly long legs.
  kitsune: {
    stature: 1.66, head: .247, ankle: .08, shin: .41, thigh: .412, hipW: .086,
    pelvis: .935, spine: 1.035, chest: 1.165, neck: 1.385, skull: 1.482,
    shoulder: [.165, 1.346, -.012], clav: [.026, 1.352, .012], upper: .292, fore: .245, hand: .178, foot: [.062, .186],
    build: { arm: 1, leg: 1 },
    // y, half width, front, back, squareness
    trunk: [[.865, .1, .062, .085, 2], [.915, .147, .084, .106, 2.3], [.985, .14, .086, .094, 2.3], [1.06, .129, .085, .074, 2.3],
      [1.15, .138, .098, .08, 2.4], [1.235, .149, .108, .101, 2.5], [1.3, .153, .1, .108, 2.5], [1.35, .128, .069, .097, 2.3],
      [1.385, .074, .042, .076, 2], [1.42, .053, .048, .055, 2], [1.47, .05, .052, .05, 2]],
  },
  // Nio-like guardian, 7.4 heads. Shoulders almost three head widths, short neck, heavy limbs.
  oni: {
    stature: 1.98, head: .268, ankle: .098, shin: .462, thigh: .47, hipW: .118,
    pelvis: 1.072, spine: 1.19, chest: 1.36, neck: 1.665, skull: 1.77,
    shoulder: [.262, 1.612, -.018], clav: [.034, 1.625, .018], upper: .362, fore: .296, hand: .208, foot: [.075, .222],
    build: { arm: 1.78, leg: 1.5 },
    trunk: [[.985, .13, .09, .12, 2], [1.05, .194, .124, .152, 2.4], [1.14, .182, .13, .128, 2.4], [1.225, .172, .132, .11, 2.4],
      [1.32, .19, .142, .118, 2.5], [1.42, .226, .158, .15, 2.6], [1.51, .25, .162, .172, 2.7], [1.585, .24, .13, .174, 2.5],
      [1.645, .158, .078, .145, 2.2], [1.695, .086, .07, .094, 2], [1.76, .071, .072, .072, 2]],
  },
  // Slim, long-legged and light on one-tooth geta, 7 heads.
  tengu: {
    stature: 1.79, head: .245, ankle: .166, shin: .446, thigh: .44, hipW: .08,
    pelvis: 1.082, spine: 1.18, chest: 1.306, neck: 1.52, skull: 1.614,
    shoulder: [.16, 1.478, -.012], clav: [.026, 1.485, .012], upper: .312, fore: .262, hand: .183, foot: [.06, .182],
    build: { arm: .96, leg: .95 },
    trunk: [[1.01, .096, .06, .08, 2], [1.06, .144, .08, .102, 2.3], [1.13, .133, .081, .088, 2.3], [1.2, .114, .078, .066, 2.3],
      [1.285, .128, .094, .076, 2.4], [1.37, .145, .105, .098, 2.5], [1.435, .149, .096, .105, 2.5], [1.484, .124, .066, .094, 2.3],
      [1.52, .071, .04, .073, 2], [1.555, .05, .046, .052, 2], [1.605, .047, .049, .047, 2]],
  },
  // Small, upright shrine maiden, 6.4 heads. Narrow shoulders, wider pelvis, high waist.
  miko: {
    stature: 1.58, head: .247, ankle: .076, shin: .378, thigh: .382, hipW: .088,
    pelvis: .87, spine: .965, chest: 1.09, neck: 1.302, skull: 1.398,
    shoulder: [.14, 1.262, -.01], clav: [.023, 1.268, .012], upper: .275, fore: .23, hand: .162, foot: [.055, .168],
    build: { arm: .82, leg: .93 },
    trunk: [[.8, .1, .06, .086, 2], [.848, .154, .082, .112, 2.2], [.92, .138, .083, .092, 2.2], [.995, .106, .075, .064, 2.2],
      [1.075, .118, .09, .07, 2.3], [1.15, .131, .116, .086, 2.3], [1.215, .134, .095, .09, 2.4], [1.262, .112, .062, .084, 2.3],
      [1.302, .06, .036, .064, 2], [1.337, .044, .042, .048, 2], [1.388, .042, .045, .043, 2]],
  },
};

// Radii of the relaxed limb before costume, as [fraction of bone, side, front, back].
// The thumb points forward at rest, so the wrist is deeper front to back than side to side.
export const FLESH = {
  upper: [[0, .05, .05, .05], [.18, .05, .052, .05], [.45, .042, .046, .042], [.8, .036, .037, .038], [1, .036, .033, .037]],
  fore: [[0, .036, .034, .037], [.2, .04, .037, .038], [.55, .034, .031, .032], [.88, .022, .026, .025], [1, .0205, .026, .025]],
  thigh: [[0, .088, .088, .092], [.3, .078, .083, .08], [.7, .06, .066, .061], [1, .05, .056, .05]],
  calf: [[0, .049, .053, .05], [.25, .054, .047, .064], [.6, .04, .039, .045], [.9, .032, .034, .035], [1, .033, .036, .037]],
};
