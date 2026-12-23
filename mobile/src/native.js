/* 스토어 앱 전용 코드 — app.html의 <web> 구간을 대신함. DB 키·시험 규칙·학생 정보는 앱에 들어 있지 않음 */
const SERVER = "https://xtxuozcbeqruuigeijsz.supabase.co/functions/v1/kkeonae";
async function call(body){
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 30000);
  try{ const r = await fetch(SERVER, { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify(body), signal:ctl.signal });
    if(r.status === 401){ const e = new Error("auth"); e.auth = true; throw e; } if(!r.ok) throw new Error("server " + r.status); return await r.json(); }
  finally{ clearTimeout(tm); }
}
async function loadCore(){
  const un = u => (U && U.un && U.un[u]) || (u + "단원");
  C = { ...GRADER, unitName:un, unitNames:a => (a||[]).length ? a.map(un).join(", ") : "복습만", loadPrecedents:() => {} };
}
const API = {
  log: rows => call({ op:"log", token:store.get("kn_me"), rows }),
  study: row => call({ op:"study", token:store.get("kn_me"), row }),
  word: async id => { const w = U.hist.srPool.find(x => x.word_id === id); return w ? { id, en:w.en, unit:w.unit, ko:w.ko || [] } : null; },
  logout: token => { call({ op:"logout", token }).catch(() => {}); }
};
async function loadOnline(token){
  let r; try{ r = await call({ op:"load", token }); }
  catch(e){ if(!e.auth) throw e; store.del("kn_me"); idb("del", "me"); U = null; return login(); }
  GRADER.PRECEDENT.map = new Map(r.prec);
  const targets = r.targets.map(t => describe(t, t.ko, r.hby)), events = r.events.map(e => ({ ...e, t:Date.parse(e.t) })), has = new Set(events.map(e => e.id));
  (store.get("kn_out_" + r.st.id) || []).forEach(p => { if(!has.has(p.id)) events.push({ id:p.id, w:p.word_id, p:p.phase, s:p.stage, r:p.result, a:p.answer, t:Date.parse(p.at) }); });
  U = { st:r.st, hist:{ attempts:r.attempts, srPool:r.srPool }, hby:r.hby, test:r.test, date:r.date, isToday:r.date === r.today, today:r.today, targets, byId:Object.fromEntries(targets.map(w => [w.id,w])), events,
    lastTest:r.attempts.reduce((m,a) => Math.max(m, Date.parse(a.taken_at)), 0), nRandom:r.nRandom, hidden:r.hidden, poolMode:r.poolMode, preview:false, un:r.un, hit:r.hit };
  flush(); home();
}
async function login(){
  root.innerHTML = `<div class="top"><div class="wrap">${barHTML()}<h1>단어를 꺼내 볼까요?</h1><p class="s" style="margin-top:6px">학원에서 받은 이름과 비밀번호로 들어와요. 한 번 들어오면 다시 묻지 않아요.</p></div></div>
  <form class="wrap" id="nf" style="padding-top:26px"><label class="ask" for="nm" style="display:block">이름</label><input class="in" id="nm" autocomplete="off" maxlength="20"><label class="ask" for="np" style="display:block;margin-top:22px">비밀번호 4자리</label><input class="in pin" id="np" type="password" inputmode="numeric" maxlength="4" autocomplete="off"><p class="note" id="nn" role="status"></p><button class="main" id="nb" style="margin-top:8px">들어가기</button><button type="button" class="lnk" style="width:100%;text-align:center;margin-top:10px" onclick="privacy()">개인정보 안내</button></form>`;
  $("nf").onsubmit = async e => { e.preventDefault(); const n = $("nm").value.trim(), p = $("np").value.trim(); if(!n || !/^\d{4}$/.test(p)){ $("nn").textContent = "이름과 숫자 4자리를 넣어 주세요."; return; } $("nb").disabled = true;
    try{ const data = await call({ op:"login", name:n, pin:p });
      if(data.locked) $("nn").textContent = "여러 번 틀려서 잠시 잠겼어요. 15분 뒤에 다시 해 주세요."; else if(!data.token){ $("nn").textContent = "이름이나 비밀번호가 달라요."; $("np").value = ""; } else { store.set("kn_me", data.token); loading(); return await loadUser(data.token); } }
    catch(x){ if($("nn")) $("nn").textContent = "연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요."; else fail(x); } if($("nb")) $("nb").disabled = false; };
}
