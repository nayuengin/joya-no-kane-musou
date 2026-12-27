import { DEFAULT_HERO, HERO_IDS } from "./rules.js";

export { DEFAULT_HERO, HERO_IDS };

// Cosine of the half-angle covered ahead of the hero: flat swings 75 degrees, downward blows 60.
// `arc: -1` reaches all round and is reserved for the L-L-H and L-L-L-H finishers and the bell.
export const WIDE = Math.cos(75 * Math.PI / 180);
export const CHOP = .5;

// Each hero has distinct stats, combo finishers, ranged attacks, ultimate flavor and audio/visual identity.
// All openers keep windup >= 0.096s so the very first kill always satisfies the server verify() floor (>= 95ms).
export const HEROES = {
  kitsune: {
    id: "kitsune",
    name: "白狐",
    reading: "しろこ",
    title: "雪刃の剣士",
    weapon: "太刀",
    summary: "万能型。居合で間合いを詰め、太刀で周囲を一掃。",
    signature: "全方位斬り",
    color: "#6beeff",
    accent: "#ffd578",
    badgeBg: "#12345a",
    trailColors: [[.01, .03, .18], [.02, .33, 1], [.28, .97, 1], [1, 1, 1]],
    flareTint: 0x3eeaff,
    heavyTint: 0xffc852,
    ghostTint: 0x53eaff,
    ratings: { power: 3, range: 4, speed: 4, guard: 3 },
    maxHp: 100,
    moveSpeed: 6.6,
    dashWait: .78,
    dashSpeed: 21,
    energyGain: 1.0,
    boostMult: 1.98,
    boostDuration: 6.0,
    boostSpeed: 1.04,
    boostAtkSpeed: 1.04,
    boostArmor: false,
    arts: {
      beam: { title: "天破",   cost: 40, duration: .74, windup: .38, cancelAt: .62, moveCancelAt: .66, reach: 36, damage: 430, width: 2.75, vfx: "beam" },
      heal: { title: "迎春",   cost: 60, duration: .54, windup: .28, cancelAt: .46, moveCancelAt: .50, heal: 35, vfx: "heal" },
      ult:  { title: "百八響", cost: 100, duration: 1.02, windup: .48, cancelAt: .92, moveCancelAt: .96, reach: 36, damage: 1080, arc: -1, waveSpeed: 42, vfx: "ult" },
    },
    moves: {
      l1:   { title: "袈裟斬り",   duration: .32, windup: .098, cancelAt: .215, moveCancelAt: .265, reach: 3.3, damage: 42, arc: WIDE, push: 2.0, hitstop: .036, vfx: "slash1", sfx: "slash" },
      l2:   { title: "逆袈裟",     duration: .34, windup: .105, cancelAt: .23, moveCancelAt: .285, reach: 3.6, damage: 54, arc: WIDE, push: 2.4, hitstop: .04, vfx: "slash2", sfx: "slash" },
      l3:   { title: "白狐三連",   duration: .49, windup: .17, cancelAt: .35, moveCancelAt: .41, reach: 4.4, damage: 98, arc: CHOP, push: 11.5, hitstop: .074, vfx: "slash3", sfx: "heavy" },
      h1:   { title: "居合・一閃", duration: .46, windup: .165, cancelAt: .32, moveCancelAt: .38, reach: 5.4, width: 1.75, damage: 112, push: 9, lunge: 2.7, hitstop: .064, energyBonus: 4, vfx: "thrust", sfx: "heavy" },
      hh:   { title: "双閃・断ち", duration: .54, windup: .18, cancelAt: .38, moveCancelAt: .45, reach: 4.9, arc: CHOP, damage: 168, push: 13, lunge: 1.6, hitstop: .082, energyBonus: 6, vfx: "cleave", sfx: "heavy" },
      lh:   { title: "飛燕斬",     duration: .45, windup: .145, cancelAt: .30, moveCancelAt: .37, reach: 4.6, arc: CHOP, damage: 104, push: 8.5, lunge: 3.6, launch: true, hitstop: .058, energyBonus: 4, vfx: "rise", sfx: "heavy" },
      llh:  { title: "月輪・蒼月", duration: .57, windup: .215, cancelAt: .41, moveCancelAt: .48, reach: 7.2, arc: -1, damage: 148, push: 12, hitstop: .074, energyBonus: 6, vfx: "moon", sfx: "wide" },
      lllh: { title: "雪月花",     duration: .63, windup: .235, cancelAt: .46, moveCancelAt: .53, reach: 7.9, arc: -1, damage: 180, push: 14, hitstop: .084, energyBonus: 13, vfx: "nova", sfx: "wide" },
      hl:   { title: "受け流し斬", duration: .32, windup: .098, cancelAt: .21, moveCancelAt: .26, reach: 3.8, arc: WIDE, damage: 58, push: 4.5, hitstop: .038, vfx: "slash2", sfx: "slash" },
      hhl:  { title: "払い抜き",   duration: .38, windup: .125, cancelAt: .26, moveCancelAt: .32, reach: 4.5, arc: WIDE, damage: 82, push: 9.5, hitstop: .05, vfx: "slash1", sfx: "slash" },
      lhh:  { title: "兜割り",     duration: .52, windup: .18, cancelAt: .36, moveCancelAt: .43, reach: 4.7, arc: CHOP, damage: 144, push: 12, lunge: 1.4, hitstop: .078, energyBonus: 5, vfx: "cleave", sfx: "heavy" },
      shot: { title: "霊札射ち",   duration: .33, windup: .105, cancelAt: .24, moveCancelAt: .28, reach: 26, damage: 72, shotSpeed: 29, shotCount: 1, shotSpread: 0, shotSplash: 0, hitstop: .02, vfx: "shot", sfx: "shot" },
    },
  },

  oni: {
    id: "oni",
    name: "金剛",
    reading: "こんごう",
    title: "破邪の剛鬼",
    weapon: "大金棒",
    summary: "剛力型。強攻撃中はひるまず、受けるダメージも軽減。",
    signature: "地面を粉砕",
    color: "#ff8c3a",
    accent: "#ffe074",
    badgeBg: "#5b2112",
    trailColors: [[.22, .03, .01], [.95, .24, .05], [1, .64, .18], [1, .97, .82]],
    flareTint: 0xff7b28,
    heavyTint: 0xffd24c,
    ghostTint: 0xff8d3b,
    ratings: { power: 5, range: 5, speed: 2, guard: 5 },
    maxHp: 140,
    moveSpeed: 5.75,
    dashWait: .90,
    dashSpeed: 19.2,
    energyGain: .96,
    boostMult: 1.84,
    boostDuration: 6.4,
    boostSpeed: 1.16,
    boostAtkSpeed: 1.10,
    boostArmor: true,
    arts: {
      beam: { title: "金剛破",   cost: 40, duration: .80, windup: .42, cancelAt: .68, moveCancelAt: .72, reach: 30, damage: 490, width: 3.6, armor: true, vfx: "beam" },
      heal: { title: "鬼神降臨", cost: 60, duration: .58, windup: .30, cancelAt: .48, moveCancelAt: .52, heal: 45, armor: true, vfx: "heal" },
      ult:  { title: "百八轟",   cost: 100, duration: 1.08, windup: .52, cancelAt: .96, moveCancelAt: 1.0, reach: 36, damage: 1180, arc: -1, waveSpeed: 40, vfx: "ult" },
    },
    moves: {
      l1:   { title: "剛薙ぎ",       duration: .43, windup: .142, cancelAt: .28, moveCancelAt: .37, reach: 3.4, damage: 48, arc: WIDE, push: 4.5, hitstop: .05, vfx: "slash1", sfx: "slash" },
      l2:   { title: "返し砕き",     duration: .45, windup: .15, cancelAt: .30, moveCancelAt: .39, reach: 3.7, damage: 60, arc: WIDE, push: 6.0, hitstop: .056, vfx: "slash2", sfx: "slash" },
      l3:   { title: "鬼神三打",     duration: .62, windup: .235, cancelAt: .46, moveCancelAt: .53, reach: 4.6, arc: CHOP, damage: 112, push: 15, armor: true, hitstop: .088, vfx: "slam", sfx: "heavy" },
      h1:   { title: "鬼砕き",       duration: .54, windup: .205, cancelAt: .38, moveCancelAt: .45, reach: 4.85, arc: CHOP, damage: 158, push: 14, lunge: 2.0, armor: true, hitstop: .082, energyBonus: 4, vfx: "slam", sfx: "heavy" },
      hh:   { title: "金剛・地割り", duration: .64, windup: .24, cancelAt: .46, moveCancelAt: .54, reach: 5.7, arc: CHOP, damage: 236, push: 16.5, lunge: 2.2, armor: true, hitstop: .095, energyBonus: 7, vfx: "quake", sfx: "wide" },
      lh:   { title: "鬼突進",       duration: .50, windup: .165, cancelAt: .34, moveCancelAt: .42, reach: 5.1, arc: CHOP, damage: 128, push: 14, lunge: 4.5, armor: true, launch: true, hitstop: .068, energyBonus: 5, vfx: "thrust", sfx: "heavy" },
      llh:  { title: "大地震・破砕", duration: .64, windup: .25, cancelAt: .47, moveCancelAt: .55, reach: 7.7, arc: -1, damage: 172, push: 16, armor: true, hitstop: .088, energyBonus: 4, vfx: "quake", sfx: "wide" },
      lllh: { title: "修羅・百鬼砕", duration: .70, windup: .26, cancelAt: .51, moveCancelAt: .59, reach: 8.8, arc: -1, damage: 236, push: 18, armor: true, hitstop: .096, energyBonus: 14, vfx: "nova", sfx: "wide" },
      hl:   { title: "鉄拳払い",     duration: .38, windup: .12, cancelAt: .25, moveCancelAt: .31, reach: 4.0, arc: WIDE, damage: 68, push: 7, hitstop: .048, vfx: "slash2", sfx: "slash" },
      hhl:  { title: "鬼の薙ぎ",     duration: .46, windup: .16, cancelAt: .32, moveCancelAt: .39, reach: 5.0, arc: WIDE, damage: 98, push: 13, armor: true, hitstop: .062, vfx: "slash1", sfx: "heavy" },
      lhh:  { title: "大岩落とし",   duration: .62, windup: .225, cancelAt: .44, moveCancelAt: .52, reach: 5.3, arc: CHOP, damage: 184, push: 16, lunge: 1.6, armor: true, hitstop: .092, energyBonus: 6, vfx: "quake", sfx: "wide" },
      shot: { title: "岩砕投げ",     duration: .46, windup: .16, cancelAt: .34, moveCancelAt: .39, reach: 20, damage: 72, shotSpeed: 23, shotCount: 1, shotSpread: 0, shotSplash: 2.1, hitstop: .038, vfx: "shot", sfx: "shot" },
    },
  },

  tengu: {
    id: "tengu",
    name: "疾風",
    reading: "はやて",
    title: "蒼穹の烏天狗",
    weapon: "双短刀",
    summary: "速攻型。素早い回避と手数で奥義ゲージを稼ぐ。",
    signature: "引き寄せて二連斬り",
    color: "#52f6c8",
    accent: "#7ce9ff",
    badgeBg: "#0e4340",
    trailColors: [[.01, .16, .18], [.08, .78, .66], [.38, 1, .86], [.94, 1, 1]],
    flareTint: 0x3ef7c9,
    heavyTint: 0x70ecff,
    ghostTint: 0x45f8c7,
    ratings: { power: 3, range: 3, speed: 5, guard: 2 },
    maxHp: 80,
    moveSpeed: 7.75,
    dashWait: .58,
    dashSpeed: 24.5,
    energyGain: 1.04,
    boostMult: 1.76,
    boostDuration: 7.0,
    boostSpeed: 1.2,
    boostAtkSpeed: 1.22,
    boostArmor: false,
    arts: {
      beam: { title: "蒼穹閃",    cost: 40, duration: .64, windup: .33, cancelAt: .52, moveCancelAt: .56, reach: 36, damage: 390, width: 2.8, lunge: 1.2, vfx: "beam" },
      heal: { title: "神風・疾駆", cost: 60, duration: .48, windup: .25, cancelAt: .40, moveCancelAt: .44, heal: 26, vfx: "heal" },
      ult:  { title: "百八嵐",    cost: 100, duration: .96, windup: .44, cancelAt: .86, moveCancelAt: .90, reach: 36, damage: 980, arc: -1, waveSpeed: 50, vfx: "ult" },
    },
    moves: {
      l1:   { title: "右迅斬",       duration: .28, windup: .096, cancelAt: .185, moveCancelAt: .23, reach: 3.1, damage: 33, arc: WIDE, push: 1.4, hitstop: .028, vfx: "slash1", sfx: "slash" },
      l2:   { title: "交差双斬",     duration: .28, windup: .082, cancelAt: .185, moveCancelAt: .23, reach: 3.3, damage: 41, arc: WIDE, push: 1.8, hitstop: .03, vfx: "slash2", sfx: "slash" },
      l3:   { title: "旋風双斬",     duration: .44, windup: .115, cancelAt: .31, moveCancelAt: .37, reach: 4.0, damage: 42, hits: 2, hitInterval: .08, arc: WIDE, push: 7.5, hitstop: .038, vfx: "flurry", sfx: "heavy" },
      h1:   { title: "燕返し",       duration: .42, windup: .135, cancelAt: .28, moveCancelAt: .34, reach: 5.0, width: 1.75, damage: 88, push: 6, lunge: 3.6, hitstop: .05, energyBonus: 4, vfx: "thrust", sfx: "heavy" },
      hh:   { title: "双牙・乱舞",   duration: .50, windup: .115, cancelAt: .36, moveCancelAt: .42, reach: 4.1, arc: CHOP, damage: 50, hits: 3, hitInterval: .072, push: 7, lunge: 1.8, hitstop: .038, energyBonus: 8, vfx: "flurry", sfx: "heavy" },
      lh:   { title: "疾風・翔斬",   duration: .42, windup: .12, cancelAt: .28, moveCancelAt: .34, reach: 4.6, arc: CHOP, damage: 78, push: -3.0, pull: 3.0, lunge: 3.8, launch: true, hitstop: .048, energyBonus: 4, vfx: "rise", sfx: "heavy" },
      llh:  { title: "蒼穹・大旋風", duration: .50, windup: .14, cancelAt: .36, moveCancelAt: .42, reach: 6.6, arc: -1, damage: 64, hits: 2, hitInterval: .085, push: 8.5, pull: 2.5, lunge: 2.2, hitstop: .04, energyBonus: 7, vfx: "whirl", sfx: "wide" },
      lllh: { title: "天狗・神速斬", duration: .58, windup: .13, cancelAt: .42, moveCancelAt: .49, reach: 7.3, arc: -1, damage: 58, hits: 3, hitInterval: .078, push: 11, hitstop: .042, energyBonus: 15, vfx: "flurry", sfx: "wide" },
      hl:   { title: "風切返し",     duration: .27, windup: .085, cancelAt: .18, moveCancelAt: .22, reach: 3.5, arc: WIDE, damage: 46, push: 3.5, hitstop: .028, vfx: "slash1", sfx: "slash" },
      hhl:  { title: "烈風払い",     duration: .34, windup: .105, cancelAt: .23, moveCancelAt: .28, reach: 4.2, arc: WIDE, damage: 66, push: 8, hitstop: .038, vfx: "slash2", sfx: "slash" },
      lhh:  { title: "隼落とし",     duration: .46, windup: .13, cancelAt: .32, moveCancelAt: .38, reach: 4.4, arc: CHOP, damage: 64, hits: 2, hitInterval: .075, push: 9, lunge: 2.2, hitstop: .044, energyBonus: 6, vfx: "flurry", sfx: "heavy" },
      shot: { title: "羽刃連射",     duration: .32, windup: .098, cancelAt: .22, moveCancelAt: .26, reach: 24, damage: 38, shotSpeed: 34, shotCount: 2, shotSpread: .06, shotSplash: 0, hitstop: .018, vfx: "shot", sfx: "shot" },
    },
  },

  miko: {
    id: "miko",
    name: "桜花",
    reading: "おうか",
    title: "祝詞の巫女",
    weapon: "錫杖・霊符",
    summary: "術式型。三連の霊符で狙い、結界に敵を引き込む。",
    signature: "結界で引き寄せ",
    color: "#ff8ec6",
    accent: "#ffe7a3",
    badgeBg: "#571b3d",
    trailColors: [[.26, .04, .14], [.96, .34, .64], [1, .72, .88], [1, .98, .92]],
    flareTint: 0xff8ec6,
    heavyTint: 0xffe49c,
    ghostTint: 0xff9ad0,
    ratings: { power: 3, range: 5, speed: 3, guard: 4 },
    maxHp: 95,
    moveSpeed: 6.3,
    dashWait: .78,
    dashSpeed: 20.4,
    energyGain: .92,
    boostMult: 1.85,
    boostDuration: 6.4,
    boostSpeed: 1.05,
    boostAtkSpeed: 1.05,
    boostArmor: false,
    arts: {
      beam: { title: "破魔光条", cost: 40, duration: .76, windup: .40, cancelAt: .64, moveCancelAt: .68, reach: 36, damage: 405, width: 3.05, vfx: "beam" },
      heal: { title: "花神楽",   cost: 60, duration: .56, windup: .30, cancelAt: .48, moveCancelAt: .52, heal: 40, vfx: "heal" },
      ult:  { title: "百八祓",   cost: 100, duration: 1.04, windup: .48, cancelAt: .92, moveCancelAt: .96, reach: 36, damage: 1040, arc: -1, waveSpeed: 42, heal: 15, vfx: "ult" },
    },
    moves: {
      l1:   { title: "錫杖払い",       duration: .35, windup: .104, cancelAt: .245, moveCancelAt: .295, reach: 3.45, damage: 36, arc: WIDE, lunge: .5, push: 2.4, hitstop: .034, vfx: "slash1", sfx: "slash" },
      l2:   { title: "霊符連払",       duration: .37, windup: .112, cancelAt: .26, moveCancelAt: .31, reach: 3.8, damage: 44, arc: WIDE, lunge: .5, push: 3.0, hitstop: .038, vfx: "slash2", sfx: "slash" },
      l3:   { title: "鈴音三連",       duration: .54, windup: .185, cancelAt: .39, moveCancelAt: .45, reach: 4.55, arc: WIDE, damage: 80, lunge: 0, push: 10, hitstop: .066, vfx: "ward", sfx: "heavy" },
      h1:   { title: "破魔の連符",     duration: .46, windup: .155, cancelAt: .32, moveCancelAt: .38, reach: 3.9, arc: CHOP, damage: 52, lunge: 0, push: 5, fanShots: { count: 3, spread: .24, reach: 19, speed: 29, damage: 54, splash: 1.3 }, hitstop: .046, energyBonus: 3, vfx: "barrage", sfx: "shot" },
      hh:   { title: "封魔・雷柱",     duration: .58, windup: .20, cancelAt: .42, moveCancelAt: .49, reach: 6.8, width: 2.25, damage: 152, lunge: 0, push: 12, hitstop: .08, energyBonus: 5, vfx: "pillar", sfx: "wide" },
      lh:   { title: "桜吹雪・跳撃",   duration: .48, windup: .15, cancelAt: .33, moveCancelAt: .40, reach: 4.5, arc: CHOP, damage: 70, push: 8, lunge: -2.0, fanShots: { count: 3, spread: .32, reach: 17, speed: 27, damage: 52, splash: 1.65 }, hitstop: .052, energyBonus: 4, vfx: "barrage", sfx: "heavy" },
      llh:  { title: "結界・桜花陣",   duration: .64, windup: .245, cancelAt: .475, moveCancelAt: .545, reach: 7.2, arc: -1, damage: 114, lunge: 0, push: -2.2, pull: 3.5, hitstop: .076, energyBonus: 3, vfx: "ward", sfx: "wide" },
      lllh: { title: "大祓・祝詞の嵐", duration: .68, windup: .25, cancelAt: .51, moveCancelAt: .58, reach: 8.1, arc: -1, damage: 142, lunge: 0, push: 13.5, fanShots: { count: 6, spread: Math.PI * 2 / 6, fullRing: true, reach: 15, speed: 25, damage: 46, splash: 1.45 }, hitstop: .084, energyBonus: 10, vfx: "nova", sfx: "wide" },
      hl:   { title: "鈴返しの祓",     duration: .34, windup: .10, cancelAt: .22, moveCancelAt: .27, reach: 4.1, arc: WIDE, damage: 52, lunge: .5, push: 5, hitstop: .038, vfx: "slash2", sfx: "slash" },
      hhl:  { title: "清めの輪",       duration: .40, windup: .13, cancelAt: .27, moveCancelAt: .33, reach: 4.8, arc: WIDE, damage: 76, lunge: 0, push: 10, hitstop: .05, vfx: "ward", sfx: "slash" },
      lhh:  { title: "桜華散弾",       duration: .52, windup: .175, cancelAt: .36, moveCancelAt: .43, reach: 5.2, arc: CHOP, damage: 112, lunge: 0, push: 11, fanShots: { count: 4, spread: .38, reach: 17, speed: 27, damage: 48, splash: 1.4 }, hitstop: .068, energyBonus: 5, vfx: "barrage", sfx: "wide" },
      shot: { title: "三連桜符",       duration: .38, windup: .115, cancelAt: .27, moveCancelAt: .32, reach: 24, damage: 34, shotSpeed: 29, shotCount: 3, shotSpread: .19, shotSplash: 1.0, hitstop: .022, vfx: "shot", sfx: "shot" },
    },
  },
};

export function getHero(id) {
  return HEROES[id] ?? HEROES[DEFAULT_HERO];
}

export function getMove(hero, name) {
  return hero.moves[name] ?? hero.arts[name] ?? null;
}

// Deterministic combo state machine shared by Battle and HUD hints.
export function resolveCombo(hero, route, btn, energy) {
  if (btn === "L") {
    if (route === "") return { move: "l1", nextRoute: "L", isArt: false };
    if (route === "L") return { move: "l2", nextRoute: "LL", isArt: false };
    if (route === "LL") return { move: "l3", nextRoute: "LLL", isArt: false };
    if (route === "H") {
      if (energy >= hero.arts.beam.cost) return { move: "beam", nextRoute: "", isArt: true };
      return { move: "hl", nextRoute: "", isArt: false };
    }
    if (route === "HH") {
      if (energy >= hero.arts.heal.cost) return { move: "heal", nextRoute: "", isArt: true };
      return { move: "hhl", nextRoute: "", isArt: false };
    }
    return { move: "l1", nextRoute: "L", isArt: false };
  }
  if (btn === "H") {
    if (route === "") return { move: "h1", nextRoute: "H", isArt: false };
    if (route === "L") return { move: "lh", nextRoute: "LH", isArt: false };
    if (route === "LL") return { move: "llh", nextRoute: "", isArt: false };
    if (route === "LLL") return { move: "lllh", nextRoute: "LLLH", isArt: false };
    if (route === "H") return { move: "hh", nextRoute: "HH", isArt: false };
    if (route === "LH") {
      if (energy >= hero.arts.ult.cost) return { move: "ult", nextRoute: "", isArt: true };
      return { move: "lhh", nextRoute: "", isArt: false };
    }
    if (route === "LLLH") {
      if (energy >= hero.arts.ult.cost) return { move: "ult", nextRoute: "", isArt: true };
      return { move: "h1", nextRoute: "H", isArt: false };
    }
    return { move: "h1", nextRoute: "H", isArt: false };
  }
  return null;
}

export function nextComboHints(hero, route, energy) {
  const l = resolveCombo(hero, route, "L", energy);
  const h = resolveCombo(hero, route, "H", energy);
  const describe = res => {
    const def = getMove(hero, res.move);
    return {
      move: res.move,
      title: def.title,
      isArt: res.isArt,
      cost: def.cost || 0,
    };
  };
  return { L: describe(l), H: describe(h) };
}
