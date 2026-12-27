export const LIMIT = 30;
export const GOAL = 108;
export const HERO_IDS = ["kitsune", "oni", "tengu", "miko"];
export const DEFAULT_HERO = "kitsune";

export function heroId(input) {
  if (input === undefined || input === null || input === "") return DEFAULT_HERO;
  if (typeof input !== "string") return null;
  const id = input.trim().toLowerCase();
  return HERO_IDS.includes(id) ? id : null;
}

export const clock = ms => Math.floor(ms/60000) + ":" + String(Math.floor(ms/1000)%60).padStart(2,"0")
  + "." + String(ms%1000).padStart(3,"0");
export const wave = ms => 1 + Math.floor(ms / 15000);
export const REFILL = 250;
export const DUEL_DELAY = 350;
export function arrivals(ms, kills, crowd) {
  const target = ms === 1000 ? 10 : Math.min(LIMIT, 15 + Math.floor(kills / 5));
  return Math.max(0, Math.min(5, target - crowd, GOAL - 1 - kills - crowd));
}

export function playerName(input) {
  if (typeof input !== "string") return null;
  const name = input.normalize("NFKC").trim();
  return /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}々ー・ _-]{1,12}$/u.test(name) ? name : null;
}

export function summarize(kills) {
  let combo = 0, score = 0, best = 0, last = -Infinity;
  for (const time of kills) {
    combo = time - last <= 2500 ? combo + 1 : 1;
    score += (1000 + 100 * Math.min(combo - 1, 107)) * wave(time);
    best = Math.max(best, combo);
    last = time;
  }
  return { score, best, combo };
}

// Reconstruct the largest possible crowd at each blow, without trusting client totals.
export function verify({ ms, kills }) {
  if (!Number.isInteger(ms) || ms < 3000 || ms > 3600000 ||
      !Array.isArray(kills) || !kills.length || kills.length > GOAL) return false;
  let next = 1000, crowd = 8, previous = 95;
  for (const [index,time] of kills.entries()) {
    if (!Number.isInteger(time) || time < previous || time > ms) return false;
    if (index === GOAL-1) return time-previous >= DUEL_DELAY;
    while (next <= time) {
      const count = arrivals(next,index,crowd);
      next += REFILL;
      if (!count) {
        next = (Math.floor(time / REFILL)+1)*REFILL;
        break;
      }
      crowd += count;
    }
    if (--crowd < 0) return false;
    previous = time;
  }
  return true;
}
