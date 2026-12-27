import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../worker.js";
import { playerName, verify, summarize } from "../src/rules.js";

const origin = "https://joya.test";
function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("schema.sql", "utf8"));
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return { bind: (...args) => ({
          first: () => statement.get(...args),
          all: () => ({ results: statement.all(...args) }),
          run: () => statement.run(...args),
        }) };
      },
      batch: statements => Promise.all(statements.map(s => s.all())),
    },
    LIMIT: { limit: () => ({ success: true }) },
  };
  async function api(path, data, headers = {}) {
    const req = new Request(origin + "/api/" + path, data === undefined ? {} : {
      method: "POST", headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
    const res = await worker.fetch(req, env);
    return { status: res.status, ...await res.json() };
  }
  return { db, api, env };
}
test("public names are normalized and bounded", () => {
  assert.equal(playerName("　はつ鐘１２  "), "はつ鐘12");
  for (const bad of [12, "  ", "---", "<img>", "a\u202Eb", "x\ny", "鐘".repeat(13)]) {
    assert.equal(playerName(bad), null);
  }
});

const run = { ms: 9000, kills: [400, 400, 2900, 5401] };
test("a chain expires after 2.5 seconds, even with multi-kills", () => {
  assert.deepEqual(summarize(run.kills), { score: 4300, best: 3, combo: 1 });
  assert.equal(verify(run), true);
  for (const kills of [[], null, [1], [1000, 500], [201.5], ["500"], [44000],
    [NaN], Array(9).fill(600), Array(11).fill(1000), Array(73).fill(35000)]) {
    assert.equal(verify({ ms: 42000, kills }), false);
  }
  for (const ms of [null, "7000", 1200, 6500.1, 4000000]) assert.equal(verify({ ...run, ms }), false);
});

test("server issues a single-use ticket, checks elapsed time and recomputes the score", async () => {
  const { api, db } = setup();
  const { token } = await api("start", {});
  const submit = (data = {}) => api("publish", { token, name: "鐘", score: 999999, ...run, ...data });
  assert.equal((await submit()).status, 409);
  db.prepare("UPDATE battles SET started=?").run(Date.now() - run.ms);
  assert.equal((await submit({ kills: [20] })).status, 422);
  assert.equal((await submit({ name: "<悪>" })).status, 400);
  const { mine } = await submit();
  assert.deepEqual(mine, { id: 1, rank: 1, name: "鐘", score: 4300, count: 4, best: 3, ms: run.ms });
  assert.equal((await submit({ name: "別人" })).status, 409);
  assert.equal((await submit({ kills: [500] })).status, 409);
  assert.deepEqual((await submit()).mine, mine);
  assert.deepEqual((await api("ranking?mine=1")).top, [mine]);
});

test("ties use start order, even outside the top ten", async () => {
  const { api, db } = setup();
  const insert = db.prepare("INSERT INTO battles (ticket,started,score,name,count,best,ms) VALUES (?,0,?,?,1,1,6000)");
  for (let i = 0; i < 12; i++) insert.run(String(i), i === 11 ? 4500 : 2800, "鐘" + i);
  const { top, mine } = await api("ranking?mine=11");
  assert.equal(top.length, 10);
  assert.equal(top[0].id, 12);
  assert.equal(top[1].id, 1);
  assert.equal(mine.rank, 12);
  assert.equal(mine.name, "鐘10");
  assert.equal((await api("ranking?mine=2%20OR%201")).mine, null);
});

test("expired runs, method, origin, content type, oversized requests, rate limit", async () => {
  const { api, db, env } = setup();
  assert.equal((await api("start")).status, 405);
  assert.equal((await api("start", {}, { origin: "https://elsewhere.test" })).status, 403);
  assert.equal((await api("start", {}, { "content-type": "text/plain" })).status, 415);
  assert.equal((await api("publish", { blob: "鐘".repeat(24000) })).status, 413);
  const { token } = await api("start", {});
  db.exec("UPDATE battles SET started=0");
  assert.equal((await api("publish", { token, name: "年越し", ...run })).status, 409);
  await api("start", {});
  assert.equal(db.prepare("SELECT count(*) AS n FROM battles").get().n, 1);
  env.LIMIT.limit = () => ({ success: false });
  assert.equal((await api("start", {})).status, 429);
});
