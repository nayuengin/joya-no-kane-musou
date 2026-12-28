// The single source of proportion: the meshes and the motion read these numbers.
// Heights are joint centres above the ground in metres, standing, soles included.
export const ANATOMY = {
  // Lean young swordsman, 6.2 heads. Average limb ratios, slightly long legs.
  kitsune: {
    stature: 1.66, head: .268, ankle: .075, shin: .43, thigh: .4, hipW: .083,
    pelvis: .94, spine: 1.04, chest: 1.165, neck: 1.35, skull: 1.445,
    shoulder: [.148, 1.316, .001], clav: [.024, 1.325, .006], upper: .272, fore: .238, hand: .165, foot: [.066, .158],
    build: { arm: 1, leg: 1 },
    // y, half width, front, back, squareness
    trunk: [[.865, .16, .13, .1, 2.2], [.915, .155, .125, .09, 2.3], [.985, .142, .13, .075, 2.3], [1.06, .138, .133, .072, 2.3],
      [1.15, .143, .138, .08, 2.4], [1.235, .149, .12, .086, 2.5], [1.3, .15, .1, .09, 2.5], [1.35, .128, .075, .08, 2.3],
      [1.385, .074, .05, .066, 2], [1.42, .055, .045, .055, 2], [1.47, .05, .052, .05, 2]],
  },
  // Nio-like guardian, 6.5 heads. Shoulders almost three head widths, short neck, heavy limbs.
  oni: {
    stature: 2.227, head: .345, ankle: .115, shin: .445, thigh: .46, hipW: .185,
    pelvis: 1.09, spine: 1.27, chest: 1.45, neck: 1.8, skull: 1.915,
    shoulder: [.236, 1.69, .0], clav: [.034, 1.7, .03], upper: .325, fore: .262, hand: .233, foot: [.1, .27],
    build: { arm: 1.78, leg: 1.5 },
    trunk: [[1.0, .16, .22, .09, 2.2], [1.1, .19, .24, .09, 2.2], [1.24, .215, .265, .08, 2.2], [1.36, .195, .272, .055, 2.2],
      [1.46, .214, .28, .081, 2.2], [1.54, .26, .284, .125, 2.2], [1.62, .29, .29, .147, 2.2], [1.7, .28, .262, .15, 2.2],
      [1.75, .26, .21, .14, 2], [1.8, .22, .165, .13, 2], [1.87, .125, .14, .09, 2], [1.94, .085, .13, .04, 2]],
  },
  // Slim, long-legged and light on two-tooth geta. The head carries the cap and the beak.
  tengu: {
    stature: 2.045, head: .345, ankle: .19, shin: .41, thigh: .47, hipW: .118,
    pelvis: 1.12, spine: 1.24, chest: 1.4, neck: 1.66, skull: 1.75,
    shoulder: [.165, 1.568, .0], clav: [.028, 1.58, .012], upper: .27, fore: .23, hand: .19, foot: [.077, .262],
    build: { arm: 1.05, leg: 1.05 },
    trunk: [[1.02, .19, .188, .08, 2.3], [1.1, .186, .187, .07, 2.3], [1.2, .15, .18, .036, 2.3], [1.3, .142, .183, .028, 2.2],
      [1.355, .1485, .191, .029, 2], [1.44, .157, .178, .05, 2], [1.5, .1515, .16, .063, 2], [1.55, .1455, .138, .071, 2],
      [1.6, .14, .114, .078, 2.2], [1.658, .121, .078, .0835, 2.2], [1.697, .078, .058, .081, 2], [1.75, .068, .045, .062, 2]],
  },
  // Small, upright shrine maiden, 5.3 heads with her hair. Narrow shoulders, high waist.
  miko: {
    stature: 1.66, head: .313, ankle: .075, shin: .36, thigh: .39, hipW: .072,
    pelvis: .9, spine: 1.0, chest: 1.12, neck: 1.315, skull: 1.395,
    shoulder: [.13, 1.228, .0], clav: [.024, 1.24, .01], upper: .25, fore: .21, hand: .15, foot: [.045, .225],
    build: { arm: .8, leg: .9 },
    trunk: [[.8, .15, .19, .08, 2], [.9, .128, .178, .065, 2], [1.0, .122, .165, .05, 2], [1.05, .131, .158, .05, 2],
      [1.1, .138, .161, .057, 2], [1.18, .143, .139, .062, 2], [1.22, .142, .12, .062, 2], [1.26, .135, .093, .06, 2],
      [1.29, .118, .069, .056, 2], [1.33, .058, .046, .047, 2], [1.4, .045, .042, .047, 2]],
  },
};
