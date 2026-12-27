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

const partial = { ms: 9000, kills: [400, 400, 2900, 5401] };
const run = { ms: 54000, kills: Array.from({length:108}, (_,i) => (i+1)*500) };
test("a chain expires after 2.5 seconds, even with multi-kills", () => {
  assert.deepEqual(summarize(partial.kills), { score: 4300, best: 3, combo: 1 });
  assert.equal(verify(partial), true);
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
  db.prepare("UPDATE trials SET started=?").run(Date.now() - run.ms);
  assert.equal((await submit({ kills: [20] })).status, 422);
  for (const invalid of [partial, {kills:run.kills.slice(1)}, {kills:[...run.kills,run.ms]},
    {ms:run.ms+1}, {ms:run.ms-1}, {ms:9000,kills:run.kills.map(t=>t/6|0)},
    {kills:[...Array(9).fill(600),...run.kills.slice(9)]}]) {
    assert.equal((await submit(invalid)).status, 422);
  }
  assert.equal((await submit({ name: "<悪>" })).status, 400);
  const { mine } = await submit();
  // Score by wave: kills 1–29, 30–59, 60–89, 90–108.
  const score = 29*2400 + 2*30*5350 + 3*30*8350 + 4*19*10800;
  assert.deepEqual(mine, { id: 1, rank: 1, name: "鐘", score, count: 108, best: 108, ms: run.ms });
  assert.equal((await submit({ name: "別人" })).status, 409);
  assert.equal((await submit({ kills: [500] })).status, 422);
  assert.equal((await submit({ kills: [500,...run.kills.slice(1).map(t=>t+1)], ms:run.ms+1 })).status, 409);
  assert.deepEqual((await submit()).mine, mine);
  assert.deepEqual((await api("ranking?mine=1")).top, [mine]);
});

test("faster clears beat higher scores, ties use start order even outside the top ten", async () => {
  const { api, db } = setup();
  const insert = db.prepare("INSERT INTO trials (ticket,started,score,name,count,best,ms) VALUES (?,0,?,?,108,1,?)");
  for (let i = 0; i < 12; i++) insert.run(String(i), i === 11 ? 2800 : 4500, "鐘" + i, i===11 ? 49999 : 50000);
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
  db.exec("UPDATE trials SET started=0");
  assert.equal((await api("publish", { token, name: "年越し", ...run })).status, 409);
  await api("start", {});
  assert.equal(db.prepare("SELECT count(*) AS n FROM trials").get().n, 1);
  env.LIMIT.limit = () => ({ success: false });
  assert.equal((await api("start", {})).status, 429);
});

test("the estimate includes every faster entry and only earlier starters on a tie", async () => {
  const {db,api}=setup();
  const add=db.prepare("INSERT INTO trials (ticket,started,score,name,count,best,ms) VALUES (?,0,108000,'鐘',108,1,?)");
  add.run("fast",25000);
  add.run("earlier",28000);
  const {id}=await api("start",{});
  add.run("later",28000);
  const estimate=time=>api("ranking?time="+time+"&start="+id);
  assert.deepEqual(await estimate(28000),{status:200,rank:3,ahead:28000});
  assert.deepEqual(await estimate(27999),{status:200,rank:2,ahead:25000});
  assert.deepEqual(await estimate(22000),{status:200,rank:1,ahead:null});
  assert.equal((await estimate("bad")).status,400);
  assert.equal((await api("ranking?time=27000&start=-1")).status,400);
});

test("refills allow full crowds but never an extra kill before the next tick",()=>{
  const kills=[...Array(10).fill(1000),...Array(5).fill(1250)];
  assert.ok(verify({ms:3000,kills}));
  assert.ok(!verify({ms:3000,kills:[...kills,1499]}));
  assert.ok(verify({ms:3000,kills:[...kills,1500]}));
});
