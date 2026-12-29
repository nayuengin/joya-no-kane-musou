import { clock, GOAL, playerName } from "./rules.js";
import { openDialog } from "./dialogs.js";
import { getHero } from "./heroes.js";

const $ = selector => document.querySelector(selector);
let currentId = 0;
let activeFilter = "all";
try { currentId = Number(localStorage.getItem("joya.clear")) || 0; }
catch (e) { console.info("No local ranking history", e.name); }

async function api(path, body) {
  const options = body ? { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {};
  const response = await fetch("/api/" + path, { ...options, signal: AbortSignal.timeout(7500) });
  if (!response.ok) {
    const messages = {
      409: "参加券の期限が切れたか、すでに使われています。",
      422: "プレイ記録を確認できませんでした。",
      429: "アクセスが集中しています。1分ほど待ってください。",
    };
    throw new Error(messages[response.status] || "番付に接続できません。");
  }
  return response.json();
}

export function enroll() {
  return api("start", {}).catch(e => ({ error: e.message }));
}

function row(tag, item, own) {
  const node = document.createElement(tag);
  if (own || item.id === currentId) node.className = "mine";
  if (item.rank <= 3) node.dataset.place = item.rank;
  const hero = getHero(item.hero);
  const rankSpan = document.createElement("span");
  rankSpan.textContent = item.rank + "位";
  const badge = document.createElement("em");
  badge.className = "heroTag";
  badge.dataset.hero = hero.id;
  badge.textContent = hero.name;
  const nameSpan = document.createElement("span");
  nameSpan.textContent = own ? "あなたの記録" : item.name;
  const timeB = document.createElement("b");
  timeB.textContent = clock(item.ms);
  if (node.classList.contains("mine")) {
    rankSpan.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true"><use href="/ornament.svg#bell"/></svg>');
  }
  node.append(rankSpan, badge, nameSpan, timeB);
  return node;
}

let request = 0;
const filterTabs = [...document.querySelectorAll("[data-rank-hero]")];

function updateFilterButtons() {
  for (const btn of filterTabs) {
    const selected = btn.dataset.rankHero === activeFilter;
    btn.classList.toggle("active", selected);
    btn.tabIndex = selected ? 0 : -1;
    btn.setAttribute("aria-selected", String(selected));
  }
}

async function showBoard(data, filter = activeFilter) {
  activeFilter = filter;
  updateFilterButtons();
  const version = ++request;
  $("#top").replaceChildren();
  $("#mine").replaceChildren();
  $("#rankStatus").textContent = "集計中…";
  openDialog($("#board"));
  try {
    const query = `ranking?mine=${currentId}` + (filter && filter !== "all" ? `&hero=${filter}` : "");
    const { mine, top } = data || await api(query);
    if (request !== version) return;
    const label = filter && filter !== "all" ? `【${getHero(filter).name}】` : "";
    $("#rankStatus").textContent = top.length
      ? `${label}108体討伐　歴代トップ10（旧版含む）`
      : `${label}まだ記録がありません。最初の一人になりましょう。`;
    if (mine && !top.some(item => item.id === mine.id)) $("#mine").append(row("div", mine, true));
    $("#top").replaceChildren(...top.map((item, i) => {
      const entry = row("li", item, false);
      if (i < 10) entry.style.animationDelay = i * 24 + "ms";
      return entry;
    }));
  } catch (e) {
    $("#rankStatus").textContent = "番付を読み込めませんでした。時間をおいてお試しください。";
  }
}

for (const button of document.querySelectorAll("[data-board]")) {
  button.onclick = () => showBoard(null, "all");
}
for (const tab of filterTabs) {
  tab.onclick = () => showBoard(null, tab.dataset.rankHero);
}

export function submission(ticket, record) {
  const form = $("#entry"), notice = $("#notice");
  const estimate = $("#estimate");
  estimate.textContent = "";
  form.hidden = record.kills.length !== GOAL;
  notice.textContent = form.hidden ? "あと" + (GOAL - record.kills.length) + "体で世界番付に挑戦！" : "";
  if (form.hidden) { form.onsubmit = null; return; }
  const submit = form.querySelector("button");
  submit.disabled = false;
  form.onsubmit = async e => {
    e.preventDefault();
    const name = playerName($("#name").value);
    if (!name) {
      notice.textContent = "文字か数字を含む名前にしてください。使える記号は「・」「_」「-」と空白です。";
      return;
    }
    submit.disabled = true;
    notice.textContent = "登録中…";
    const attempt = await ticket;
    try {
      if (attempt.error) throw new Error("開始時に接続できなかったため、今回は登録できません。");
      const board = await api("publish", { name, token: attempt.token, ...record });
      currentId = board.mine.id;
      try { localStorage.setItem("joya.clear", String(currentId)); }
      catch (e) { console.info("Ranking available for this session", e.name); }
      const result = $("#result");
      if (!result.open || result.inert || form.onsubmit !== eHandler) return;
      notice.textContent = "登録しました。世界番付 " + board.mine.rank + "位";
      form.hidden = true;
      showBoard(board, "all");
    } catch (err) {
      if (form.onsubmit !== eHandler) return;
      notice.textContent = err.name === "Error" ? err.message : "通信に失敗しました。もう一度お試しください。";
      submit.disabled = false;
    }
  };
  const eHandler = form.onsubmit;
  ticket.then(async ({ id }) => {
    if (!id) return;
    try {
      const { rank, ahead } = await api("ranking?time=" + record.ms + "&start=" + id);
      if (form.onsubmit !== eHandler || form.hidden) return;
      estimate.textContent = "予想 " + rank + "位" + (ahead ? "　" + (rank - 1) + "位を抜くまで " + ((record.ms - ahead + 1) / 1000).toFixed(3) + "秒" : "");
    } catch (e) {
      if (form.onsubmit === eHandler) estimate.textContent = "予想順位を取得できませんでした。";
    }
  });
}
