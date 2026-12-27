import { DEFAULT_HERO, GOAL, heroId, playerName, summarize, verify } from "./src/rules.js";

function reply(data, status = 200) {
  return Response.json(data, { status, headers: {
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } });
}

const error = status => reply({}, status);

const columns = "id,name,COALESCE(hero,'kitsune') AS hero,score,count,best,ms";
async function ranking(db, id, filterHero = null) {
  const heroClause = filterHero ? " AND COALESCE(hero,'kitsune') = ?" : "";
  const topArgs = filterHero ? [filterHero, 10] : [10];
  const mineArgs = filterHero ? [filterHero, id, filterHero] : [id];
  const [leaders, personal] = await db.batch([
    db.prepare(`SELECT ${columns} FROM trials WHERE name IS NOT NULL${heroClause} ORDER BY ms,id LIMIT ?`).bind(...topArgs),
    db.prepare(`SELECT ${columns}, 1 + (
      SELECT count(*) FROM trials r WHERE r.name IS NOT NULL${heroClause.replaceAll("hero", "r.hero")} AND
      (r.ms < me.ms OR (r.ms = me.ms AND r.id < me.id))
    ) AS rank FROM trials me WHERE id=? AND name IS NOT NULL${heroClause.replaceAll("hero", "me.hero")}`).bind(...mineArgs),
  ]);
  return reply({
    hero: filterHero ?? "all",
    top: leaders.results.map((entry, i) => ({ ...entry, hero: entry.hero || DEFAULT_HERO, rank: i + 1 })),
    mine: personal.results[0] ? { ...personal.results[0], hero: personal.results[0].hero || DEFAULT_HERO } : null,
  });
}

async function handle(request, { DB, LIMIT }) {
  const now = Date.now();
  const url = new URL(request.url);
  const path = url.pathname;
  const read = path === "/api/ranking";
  if (!read && !["/api/start", "/api/publish"].includes(path)) return error(404);
  if (request.method !== (read ? "GET" : "POST")) return error(405);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  if (!(await LIMIT.limit({ key: path + ":" + ip })).success) return error(429);
  if (read) {
    if (url.searchParams.has("time")) {
      const time = Number(url.searchParams.get("time"));
      const start = Number(url.searchParams.get("start"));
      if (!Number.isInteger(time) || time < 3000 || time > 3600000 ||
          !Number.isSafeInteger(start) || start < 1) return error(400);
      return reply(await DB.prepare(`SELECT count(*)+1 AS rank,max(ms) AS ahead FROM trials
        WHERE name IS NOT NULL AND (ms<? OR (ms=? AND id<?))`).bind(time, time, start).first());
    }
    const rawHero = url.searchParams.get("hero");
    let filterHero = null;
    if (rawHero && rawHero !== "all") {
      filterHero = heroId(rawHero);
      if (!filterHero) return error(400);
    }
    const id = Number(url.searchParams.get("mine"));
    return ranking(DB, Number.isSafeInteger(id) && id > 0 ? id : 0, filterHero);
  }

  if (request.headers.get("origin") !== url.origin) return error(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return error(415);
  let text = "", bytes = 0;
  const decoder = new TextDecoder();
  if (!request.body) return error(400);
  for await (const chunk of request.body) {
    bytes += chunk.byteLength;
    if (bytes > (path === "/api/start" ? 256 : 65536)) return error(413);
    text += decoder.decode(chunk, { stream: true });
  }
  let data;
  try { data = JSON.parse(text + decoder.decode()); } catch { return error(400); }
  if (!data || typeof data !== "object" || Array.isArray(data)) return error(400);

  const oldest = now - 2 * 3600000;
  if (path === "/api/start") {
    const token = crypto.randomUUID();
    const [, trial] = await DB.batch([
      DB.prepare("DELETE FROM trials WHERE name IS NULL AND started < ?").bind(oldest),
      DB.prepare("INSERT INTO trials (ticket, started) VALUES (?, ?) RETURNING id").bind(token, now),
    ]);
    return reply({ token, id: trial.results[0].id });
  }

  const { token, kills, ms } = data;
  const name = playerName(data.name);
  const hero = heroId(data.hero);
  if (!name || !hero || typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token)) return error(400);
  if (!verify(data) || kills.length !== GOAL || kills.at(-1) !== ms) return error(422);
  const { score, best } = summarize(kills);
  const values = [name, hero, score, kills.length, best, ms];
  // Repeating a submission after a dropped connection may only return the same record.
  const result = await DB.prepare(`UPDATE trials SET (name,hero,score,count,best,ms)=(?,?,?,?,?,?)
    WHERE ticket=? AND started BETWEEN ? AND ?
    AND (name IS NULL OR (name,COALESCE(hero,'kitsune'),score,count,best,ms)=(?,?,?,?,?,?)) RETURNING id`)
    .bind(...values, token, oldest, now - ms + 1000, ...values).first();
  return result ? ranking(DB, result.id) : error(409);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (exception) {
      console.error("Ranking request failed", exception.name);
      return error(503);
    }
  },
};
