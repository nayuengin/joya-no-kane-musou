// Milliseconds in voices.mp3 (4 heroes x 10 lines, 90 ms silent gaps between clips).
export const VOICE_KINDS = [
  "select", "light", "heavy", "finisher", "beam", "heal", "ult", "perfect", "hurt", "win",
];

export const voiceClips = {
  kitsuneSelect:   [60, 1430],
  kitsuneLight:    [1580, 570],
  kitsuneHeavy:    [2240, 660],
  kitsuneFinisher: [2990, 880],
  kitsuneBeam:     [3960, 850],
  kitsuneHeal:     [4900, 940],
  kitsuneUlt:      [5930, 2540],
  kitsunePerfect:  [8560, 990],
  kitsuneHurt:     [9640, 810],
  kitsuneWin:      [10540, 2320],
  oniSelect:       [12950, 2500],
  oniLight:        [15540, 680],
  oniHeavy:        [16310, 1010],
  oniFinisher:     [17410, 930],
  oniBeam:         [18430, 1360],
  oniHeal:         [19880, 1440],
  oniUlt:          [21410, 2560],
  oniPerfect:      [24060, 1140],
  oniHurt:         [25290, 900],
  oniWin:          [26280, 3100],
  tenguSelect:     [29470, 1990],
  tenguLight:      [31550, 1010],
  tenguHeavy:      [32650, 1350],
  tenguFinisher:   [34090, 1030],
  tenguBeam:       [35210, 1380],
  tenguHeal:       [36680, 1650],
  tenguUlt:        [38420, 2860],
  tenguPerfect:    [41370, 2070],
  tenguHurt:       [43530, 730],
  tenguWin:        [44350, 2230],
  mikoSelect:      [46670, 2060],
  mikoLight:       [48820, 640],
  mikoHeavy:       [49550, 820],
  mikoFinisher:    [50460, 1070],
  mikoBeam:        [51620, 1330],
  mikoHeal:        [53040, 1110],
  mikoUlt:         [54240, 2390],
  mikoPerfect:     [56720, 750],
  mikoHurt:        [57560, 840],
  mikoWin:         [58490, 3570],
};

const POLICY = {
  light:    { priority: 0, cooldown: 1.05, gain: .44 },
  heavy:    { priority: 1, cooldown: .75,  gain: .52 },
  hurt:     { priority: 1, cooldown: .85,  gain: .52 },
  finisher: { priority: 2, cooldown: .55,  gain: .60 },
  perfect:  { priority: 2, cooldown: .55,  gain: .60 },
  select:   { priority: 2, cooldown: .25,  gain: .62 },
  beam:     { priority: 3, cooldown: .25,  gain: .68 },
  heal:     { priority: 3, cooldown: .25,  gain: .68 },
  ult:      { priority: 3, cooldown: .25,  gain: .74 },
  win:      { priority: 4, cooldown: .10,  gain: .72 },
};

export function voiceClipKey(heroId, kind) {
  return heroId + kind[0].toUpperCase() + kind.slice(1);
}

export function voicePolicy(kind) {
  return POLICY[kind] ?? POLICY.light;
}

export function shouldSpeak(kind, now, active, lastAt) {
  const p = voicePolicy(kind);
  if (now - lastAt < p.cooldown) return false;
  if (active && now < active.endTime) {
    if (kind === "select") return true;
    return p.priority > active.priority;
  }
  return true;
}
