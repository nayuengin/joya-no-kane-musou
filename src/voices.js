// Milliseconds in voices.mp3 (4 heroes x 15 lines = 60 clips, 90 ms silent gaps between clips).
export const VOICE_KINDS = [
  "select", "light", "light2", "light3", "heavy", "heavy2", "finisher",
  "beam", "heal", "ult", "perfect", "hurt", "down", "defeat", "win",
];

export const VOICE_GROUPS = {
  light: ["light", "light2", "light3"],
  heavy: ["heavy", "heavy2"],
};

export const voiceClips = {
  kitsuneSelect:   [60, 1430],
  kitsuneLight:    [1580, 570],
  kitsuneLight2:   [2240, 560],
  kitsuneLight3:   [2890, 390],
  kitsuneHeavy:    [3370, 660],
  kitsuneHeavy2:   [4120, 680],
  kitsuneFinisher: [4890, 880],
  kitsuneBeam:     [5860, 850],
  kitsuneHeal:     [6800, 940],
  kitsuneUlt:      [7830, 2540],
  kitsunePerfect:  [10460, 990],
  kitsuneHurt:     [11540, 810],
  kitsuneDown:     [12440, 1300],
  kitsuneDefeat:   [13830, 1590],
  kitsuneWin:      [15510, 2320],
  oniSelect:       [17920, 2500],
  oniLight:        [20510, 680],
  oniLight2:       [21280, 500],
  oniLight3:       [21870, 730],
  oniHeavy:        [22690, 1010],
  oniHeavy2:       [23790, 700],
  oniFinisher:     [24580, 930],
  oniBeam:         [25600, 1360],
  oniHeal:         [27050, 1440],
  oniUlt:          [28580, 2560],
  oniPerfect:      [31230, 1140],
  oniHurt:         [32460, 900],
  oniDown:         [33450, 810],
  oniDefeat:       [34350, 2480],
  oniWin:          [36920, 3100],
  tenguSelect:     [40110, 1990],
  tenguLight:      [42190, 1010],
  tenguLight2:     [43290, 480],
  tenguLight3:     [43860, 390],
  tenguHeavy:      [44340, 1350],
  tenguHeavy2:     [45780, 1050],
  tenguFinisher:   [46920, 1030],
  tenguBeam:       [48040, 1380],
  tenguHeal:       [49510, 1650],
  tenguUlt:        [51250, 2860],
  tenguPerfect:    [54200, 2070],
  tenguHurt:       [56360, 730],
  tenguDown:       [57180, 1600],
  tenguDefeat:     [58870, 2610],
  tenguWin:        [61570, 2230],
  mikoSelect:      [63890, 2060],
  mikoLight:       [66040, 640],
  mikoLight2:      [66770, 510],
  mikoLight3:      [67370, 380],
  mikoHeavy:       [67840, 820],
  mikoHeavy2:      [68750, 510],
  mikoFinisher:    [69350, 1070],
  mikoBeam:        [70510, 1330],
  mikoHeal:        [71930, 910],
  mikoUlt:         [72930, 2390],
  mikoPerfect:     [75410, 750],
  mikoHurt:        [76250, 840],
  mikoDown:        [77180, 790],
  mikoDefeat:      [78060, 1880],
  mikoWin:         [80030, 3570],
};

const POLICY = {
  light:    { priority: 0, cooldown: .88, globalCooldown: .60, gain: .44 },
  heavy:    { priority: 1, cooldown: .72, globalCooldown: .48, gain: .52 },
  hurt:     { priority: 2, cooldown: .82, globalCooldown: 0,   gain: .54 },
  finisher: { priority: 2, cooldown: .52, globalCooldown: .25, gain: .60 },
  perfect:  { priority: 2, cooldown: .52, globalCooldown: 0,   gain: .60 },
  select:   { priority: 2, cooldown: .25, globalCooldown: 0,   gain: .62 },
  down:     { priority: 3, cooldown: .90, globalCooldown: 0,   gain: .68 },
  beam:     { priority: 3, cooldown: .25, globalCooldown: 0,   gain: .68 },
  heal:     { priority: 3, cooldown: .25, globalCooldown: 0,   gain: .68 },
  ult:      { priority: 4, cooldown: .25, globalCooldown: 0,   gain: .74 },
  defeat:   { priority: 5, cooldown: .10, globalCooldown: 0,   gain: .74 },
  win:      { priority: 5, cooldown: .10, globalCooldown: 0,   gain: .74 },
};

export function baseVoiceKind(kind) {
  if (kind === "light2" || kind === "light3") return "light";
  if (kind === "heavy2") return "heavy";
  return kind;
}

export function pickVoiceKind(kind, lastVariant = null) {
  const base = baseVoiceKind(kind);
  const group = VOICE_GROUPS[base];
  if (!group) return kind;
  const idx = group.indexOf(lastVariant);
  return group[(idx + 1) % group.length];
}

export function voiceClipKey(heroId, kind) {
  return heroId + kind[0].toUpperCase() + kind.slice(1);
}

export function voicePolicy(kind) {
  return POLICY[baseVoiceKind(kind)] ?? POLICY.light;
}

export function shouldSpeak(kind, now, active, lastAt, lastAnyKiai = -10) {
  const p = voicePolicy(kind);
  if (now - lastAt < p.cooldown) return false;
  if (p.globalCooldown && now - lastAnyKiai < p.globalCooldown) return false;
  if (active && now < active.endTime) {
    if (kind === "select") return true;
    return p.priority > active.priority;
  }
  return true;
}
