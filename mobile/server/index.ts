// kkeonae — 꺼내보카 스토어 앱 서버. 앱에는 DB 키도 시험 규칙 코드도 없고, 이 함수가 결과 데이터만 내려 준다.
// 시험 규칙은 웹 index.html(CONFIG·loadHistory·buildTest)을 그대로 읽어 여기서 실행 → 매주 CONFIG만 고치면 앱도 따라감.
import { createClient } from "npm:@supabase/supabase-js@2";
const SITE = "https://kyungmukim.github.io/vocab-test/", PIN = "https://cdn.jsdelivr.net/gh/KyungMuKim/vocab-test@7f5f7a5/";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DAY = 86400000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const kst = (t: number | string) => new Date(new Date(t).getTime() + 9 * 3600000).toISOString().slice(0, 10);
const addDay = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const hash = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, "0")).join("");

const cache = new Map<string, { t: number; v: string }>();
async function page(name: string) {
  const c = cache.get(name); if (c && Date.now() - c.t < 60000) return c.v;
  for (const base of [SITE, PIN]) { try { const r = await fetch(base + name); if (!r.ok) continue; const v = await r.text(); if (name === "index.html" && !v.includes("function statBlock(")) continue; cache.set(name, { t: Date.now(), v }); return v; } catch (_) { /* 다음 주소 */ } }
  if (c) return c.v; throw new Error("rules unavailable");
}
async function core() {   // 요청마다 새로 만들어 시계 이동이 서로 섞이지 않게 함
  const html = await page("index.html"), a = html.indexOf("const CONFIG = {"), b = html.indexOf("function statBlock(");
  let src = html.slice(a, b); src = src.slice(0, src.lastIndexOf("}") + 1);
  const clock = { off: 0 };
  class D extends Date { constructor(...x: any[]) { if (x.length) super(...(x as [any])); else super(Date.now() + clock.off); } static now() { return Date.now() + clock.off; } }
  const f = async (u: string) => ({ ok: true, json: async () => JSON.parse(await page(String(u).split("?")[0])) });
  const C = new Function("Date", "alert", "window", "document", "fetch", src + "\n;return {CONFIG,PRECEDENT,loadPrecedents,loadHistory,buildTest,loadEE,eeView,unitName,koenPrompt};")(D, () => {}, { supabase: { createClient: () => db } }, { getElementById: () => null }, f);
  return { C, clock };
}
let appCfg: { t: number; v: any } | null = null;
async function appConfig() {   // 수업 요일·휴강일은 웹 app.html의 APP 한 곳에서만 관리
  if (appCfg && Date.now() - appCfg.t < 60000) return appCfg.v;
  const h = await (await fetch(SITE + "app.html")).text(), a = h.indexOf("const APP = {"), b = h.indexOf("\n};", a);
  if (a < 0 || b < 0) throw new Error("APP not found");
  const v = new Function(h.slice(a, b + 3) + "\nreturn APP;")(); appCfg = { t: Date.now(), v }; return v;
}

async function load(id: string) {
  const { data: st, error } = await db.from("students").select("id,name,class_day").eq("id", id).eq("active", true).maybeSingle();
  if (error) throw error; if (!st) return null;
  const [{ C, clock }, APP, ev] = await Promise.all([core(), appConfig(), db.rpc("app_recall_state", { p_student: id })]);
  if (ev.error) throw ev.error;
  const hist = await C.loadHistory(id), today = kst(Date.now()), days = APP.DAYS_BY_ID[id] || APP.DAYS[st.class_day] || null;
  const took = hist.attempts.some((a: any) => kst(a.taken_at) === today);
  let date: string | null = null;
  if (days) for (let i = took ? 1 : 0; i < 30; i++) { const d = addDay(today, i); if (days.includes(new Date(d + "T00:00:00Z").getUTCDay()) && !APP.NO_TEST_DATES.includes(d)) { date = d; break; } }
  clock.off = date ? Math.round((Date.parse(date) - Date.parse(today)) / DAY) * DAY : 0;
  let test: any = null; try { test = await C.buildTest(st, hist); } catch (e) { console.error("buildTest", e); } clock.off = 0;
  const rOf = Object.fromEntries(hist.attempts.map((a: any) => [a.id, a.round])), hby: any = {};
  hist.rawItems.slice().sort((x: any, y: any) => (rOf[x.attempt_id] - rOf[y.attempt_id]) || (x.seq - y.seq)).forEach((it: any) => { if (it.word_id) (hby[it.word_id] = hby[it.word_id] || []).push({ r: rOf[it.attempt_id], a: it.answer, ok: !!it.correct }); });
  let list: any[] = [], nRandom = 0, poolMode = false; const hidden = !test || test.diag || test.cloze || test.diagPlus;
  if (!hidden) {
    const news = test.ee && test.eePool ? test.eePool : test.items;
    if (test.ee) { const EE = await C.loadEE(); news.forEach((q: any) => { const r = C.eeView((EE.words || {})[q.unit + "|" + q.en], test.eeSchool); q.eeRec = r; q.toEn = true; q.prompt = r && (r.hs || []).includes(test.eeSchool) ? r.d : ""; }); }
    else if (test.koen) news.forEach((q: any) => { q.toEn = true; q.prompt = C.koenPrompt(test, q); });
    list = news.concat(test.review.filter((r: any) => (r.type === "wrong" || r.type === "sr") && r.unit < (C.CONFIG.EXAM_UNIT_MIN || 940)));
    nRandom = test.review.filter((r: any) => r.type === "random").length;
  }
  if (!list.length && hist.wrongPool.length) { poolMode = true; list = hist.wrongPool.slice(0, 40).map((w: any) => ({ word_id: w.word_id, en: w.en, unit: w.unit, type: "wrong" })); }
  const need = [...new Set([...list.filter(t => !t.ko).map(t => t.word_id), ...hist.srPool.filter((w: any) => w.unit > 60).map((w: any) => w.word_id)])], ko: any = {};
  for (let i = 0; i < need.length; i += 300) { const { data } = await db.from("words").select("id,ko").in("id", need.slice(i, i + 300)); (data || []).forEach((w: any) => ko[w.id] = w.ko || []); }
  list.forEach(t => { t.ko = t.ko || ko[t.word_id] || []; if (t.toEn && !t.prompt) t.prompt = C.koenPrompt(null, { ko: t.ko }); });
  await C.loadPrecedents(list);
  const units = new Set<number>([...list.map(t => t.unit), ...((test && test.newUnits) || []), ...hist.srPool.map((w: any) => w.unit)]);
  const ans = hist.rawItems.filter((i: any) => String(i.answer || "").trim());
  return {
    st: { id: st.id, name: st.name }, date, today, nRandom, hidden, poolMode, hby,
    test: test && { round: test.round, newUnits: test.newUnits || [], diag: !!test.diag, nReview: (test.review || []).length },
    attempts: hist.attempts.map((a: any) => ({ round: a.round, rev_total: a.rev_total, taken_at: a.taken_at })),
    srPool: hist.srPool.map((w: any) => ({ en: w.en, word_id: w.word_id, unit: w.unit, streak: w.streak, miss: w.miss, known: w.known, ...(w.unit > 60 ? { ko: ko[w.word_id] || [] } : {}) })),
    targets: list, events: ev.data || [], prec: [...C.PRECEDENT.map.entries()], un: Object.fromEntries([...units].map(u => [u, C.unitName(u)])),
    hit: ans.length >= 50 ? Math.round(ans.filter((i: any) => i.correct).length / ans.length * 100) : 0,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  try {
    const raw = await req.text(); if (raw.length > 400000) return out({ error: "too large" }, 413);
    const b = JSON.parse(raw);
    if (b.op === "login") {
      const { data, error } = await db.rpc("app_login", { p_name: String(b.name || ""), p_pin: String(b.pin || "") }); if (error) throw error;
      if (data.locked) return out({ locked: true }); if (!data.id) return out({ token: null });
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x => x.toString(16).padStart(2, "0")).join("");
      const { error: e } = await db.from("app_session").insert({ token_hash: await hash(token), student_id: data.id }); if (e) throw e;
      return out({ token });
    }
    if (!/^[0-9a-f]{64}$/.test(b.token || "")) return out({ error: "auth" }, 401);
    const th = await hash(b.token), { data: s, error } = await db.from("app_session").select("student_id").eq("token_hash", th).maybeSingle();
    if (error) throw error; if (!s) return out({ error: "auth" }, 401);
    if (b.op === "logout") { await db.from("app_session").delete().eq("token_hash", th); return out({ ok: true }); }
    if (b.op === "load") { await db.from("app_session").update({ last_at: new Date().toISOString() }).eq("token_hash", th); const r = await load(s.student_id); return r ? out(r) : out({ error: "auth" }, 401); }
    if (b.op === "log") { const { data, error: e } = await db.rpc("app_recall_log", { p_student: s.student_id, p_rows: b.rows || [] }); if (e) throw e; return out({ n: data }); }
    if (b.op === "study") {
      const p = b.row || {}, n = (x: any, m = 100000) => Math.max(0, Math.min(m, Math.round(+x || 0)));
      const row = { active_sec: n(p.active_sec, 86400), cards: p.cards && typeof p.cards === "object" ? p.cards : {}, revealed: n(p.revealed), tried: n(p.tried), done: n(p.done), last_at: new Date().toISOString() };
      const u = await db.from("study_log").update(row).eq("id", p.id).eq("student_id", s.student_id).select("id"); if (u.error) throw u.error;
      if (!u.data.length) { const i = await db.from("study_log").insert({ id: p.id, student_id: s.student_id, src: "app", kind: p.kind === "new" ? "new" : "review", round_next: p.round_next ?? null, n_words: n(p.n_words), n_stuck: n(p.n_stuck), ...row }); if (i.error) throw i.error; }
      return out({ ok: true });
    }
    return out({ error: "op" }, 400);
  } catch (e) { console.error(e); return out({ error: "server" }, 500); }
});
