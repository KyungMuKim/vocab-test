// 저장소의 app.html(웹과 공용 원본)을 앱 안에 넣을 www/ 로 만든다. 라이브러리와 글꼴은 앱에 포함한다.
import { transform } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
const root = new URL("../../", import.meta.url), here = new URL("../", import.meta.url), www = new URL("www/", here), nm = new URL("node_modules/", here);
await rm(www, { recursive:true, force:true }); await mkdir(new URL("fonts/", www), { recursive:true });
let h = await readFile(new URL("app.html", root), "utf8");
const cut = (re, to) => { if(!re.test(h)) throw new Error("app.html에서 찾지 못함: " + re); h = h.replace(re, to); };
let css = "";
for(const [pkg, fam, ws, subs] of [["ibm-plex-sans-kr","IBM Plex Sans KR",[400,500,700],null],["zilla-slab","Zilla Slab",[600,700],["latin"]]]){
  for(const w of ws){ const src = new URL(`@fontsource/${pkg}/`, nm); let c = await readFile(new URL(subs ? `latin-${w}.css` : `${w}.css`, src), "utf8");
    for(const f of new Set([...c.matchAll(/files\/([^)"']+\.woff2)/g)].map(m => m[1]))) await cp(new URL("files/" + f, src), new URL("fonts/" + f, www));
    css += c.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, "").replace(/\.\/files\//g, "") + "\n"; } }
await writeFile(new URL("fonts/fonts.css", www), css);
cut(/<link rel="preconnect"[^>]*googleapis[^>]*>\s*/, ""); cut(/<link rel="preconnect"[^>]*gstatic[^>]*>\s*/, "");
cut(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="fonts/fonts.css">');
cut(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]*><\/script>\s*/, "");
cut(/^\s*FALLBACK_CORE:.*$/m, ""); cut(/^\s*DAYS: .*$/m, ""); cut(/^\s*DAYS_BY_ID: .*$/m, "");
// 채점기는 시험 사이트와 같은 코드를 빌드할 때 그대로 떼어 옴(주석 제거)
const site = await readFile(new URL("index.html", root), "utf8"), g0 = site.indexOf("/* ================= 자동 채점"), g1 = site.indexOf("/* 문장 빈칸 채점"), h0 = site.indexOf("/* 첫 글자 힌트"), h1 = site.indexOf("/* ================= 유틸"), sh = site.match(/^const shuffle = .*$/m);
if([g0,g1,h0,h1].some(x => x < 0) || !sh) throw new Error("index.html에서 채점기를 찾지 못함");
const p0 = site.indexOf("async function loadPrecedents(", g0), p1 = site.indexOf("\nconst normEn", p0); if(p0 < 0 || p1 < 0 || p1 > g1) throw new Error("loadPrecedents 위치");
const grader = (await transform(`const GRADER = (() => {\n${site.slice(g0,p0)}\n${site.slice(p1,g1)}\n${site.slice(h0,h1)}\n${sh[0]}\nreturn { norm, autoGrade, autoGradeEn, gradeWithPrecedent, PRECEDENT, lev, meaningTokens, enHint, normEn, shuffle };\n})();`, { minifyWhitespace:true, legalComments:"none", charset:"utf8" })).code;
// <web> 구간을 앱 전용 코드로 교체
const native = await readFile(new URL("src/native.js", here), "utf8"); let first = true, nWeb = 0;
h = h.replace(/\/\*<web>\*\/[\s\S]*?\/\*<\/web>\*\//g, () => { nWeb++; const x = first ? grader + "\n" + native : ""; first = false; return x; });
if(nWeb !== 4) throw new Error("web 구간 수: " + nWeb);
for(const bad of ["C.sb", "new Function", "supabase.createClient", "eyJ", "teacher_pin"]) if(h.includes(bad)) throw new Error("앱에 들어가면 안 되는 코드: " + bad);
cut(/<link rel="manifest"[^>]*>\s*/, "");
await writeFile(new URL("index.html", www), h);
for(const f of ["study_data.json","app-icon-192.png"]) await cp(new URL(f, root), new URL(f, www));
console.log("www:", (await readdir(www)).join(", "));
