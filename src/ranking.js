import { playerName } from "./rules.js";

const $=selector=>document.querySelector(selector);
let currentId=0;
try { currentId=Number(localStorage.getItem("joya.last"))||0; }
catch(e) { console.info("No local ranking history",e.name); }

async function api(path,body) {
  const options=body ? {method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json"}} : {};
  const response=await fetch("/api/"+path,{...options,signal:AbortSignal.timeout(7500)});
  if (!response.ok) {
    const messages={
      409:"参加券の期限が切れたか、すでに使われています。",
      422:"プレイ記録を確認できませんでした。",
      429:"アクセスが集中しています。1分ほど待ってください。"
    };
    throw new Error(messages[response.status]||"番付に接続できません。");
  }
  return response.json();
}

export function enroll() {
  return api("start",{}).catch(e=>({error:e.message}));
}

function row(tag,item,own) {
  const node=document.createElement(tag);
  if (item.id===currentId) node.className="mine";
  for(const [type,text] of [["span",item.rank+"位"],["span",own?"あなたの記録":item.name],["b",item.score.toLocaleString()+" 点"]]) {
    const part=document.createElement(type);
    part.textContent=text;
    node.append(part);
  }
  return node;
}

let request=0;
async function showBoard(data) {
  const version=++request;
  $("#top").replaceChildren();
  $("#mine").replaceChildren();
  $("#rankStatus").textContent="集計中…";
  $("#board").showModal();
  try {
    const {mine,top}=data || await api("ranking?mine="+currentId);
    if (request!==version) return;
    $("#rankStatus").textContent=top.length?"歴代上位 10 件":"まだ記録がありません。最初の一人になろう。";
    if(mine) $("#mine").append(row("div",mine,true));
    $("#top").replaceChildren(...top.map(item=>row("li",item,false)));
  } catch(e) {
    $("#rankStatus").textContent="番付を読み込めませんでした。時間をおいてお試しください。";
  }
}
for (const button of document.querySelectorAll("[data-board]")) button.onclick=()=>showBoard();

export function submission(ticket,record) {
  const form=$("#entry"), notice=$("#notice");
  notice.textContent=record.kills.length?"":"鐘を1体以上倒すと登録できます。";
  form.hidden=!record.kills.length;
  const submit=form.querySelector("button");
  submit.disabled=false;
  form.onsubmit=async e=>{
    e.preventDefault();
    const name=playerName($("#name").value);
    if (!name) {
      notice.textContent="文字か数字を含む名前にしてください。使える記号は「・」「_」「-」と空白です。";
      return;
    }
    submit.disabled=true;
    notice.textContent="登録中…";
    const attempt=await ticket;
    try {
      if (attempt.error) throw new Error("開始時に接続できなかったため、今回は登録できません。");
      const board=await api("publish",{name,token:attempt.token,...record});
      currentId=board.mine.id;
      try { localStorage.setItem("joya.last",String(currentId)); }
      catch(e) { console.info("Ranking available for this session",e.name); }
      if(!$("#result").open || form.onsubmit!==eHandler) return;
      notice.textContent="登録しました。世界番付 "+board.mine.rank+"位";
      form.hidden=true;
      showBoard(board);
    } catch(err) {
      if(form.onsubmit!==eHandler) return;
      notice.textContent=err.name==="Error"?err.message:"通信に失敗しました。もう一度お試しください。";
      submit.disabled=false;
    }
  };
  const eHandler=form.onsubmit;
}
