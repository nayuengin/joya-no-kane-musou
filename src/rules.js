export const LIMIT = 64;
export const GOAL = 108;
export const clock = ms => Math.floor(ms/60000) + ":" + String(Math.floor(ms/1000)%60).padStart(2,"0")
  + "." + String(ms%1000).padStart(3,"0");
export const wave = ms => 1 + Math.floor(ms / 15000);
export const arrivals = (ms, kills) => 1 + Math.min(6, wave(ms) + Math.floor(kills / 18));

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
    while (next <= time) {
      crowd = Math.min(LIMIT, crowd + arrivals(next,index));
      next += 1000;
    }
    if (--crowd < 0) return false;
    previous = time;
  }
  return true;
}
