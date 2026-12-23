// 저장소의 app.html(웹과 공용 원본)을 앱 안에 넣을 www/ 로 만든다. 라이브러리와 글꼴은 앱에 포함한다.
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
cut(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]*><\/script>/, '<script src="supabase.js"></script>');
cut(/<link rel="manifest"[^>]*>\s*/, "");
await writeFile(new URL("index.html", www), h);
await cp(new URL("@supabase/supabase-js/dist/umd/supabase.js", nm), new URL("supabase.js", www));
for(const f of ["study_data.json","naesin_ee.json","app-icon-192.png"]) await cp(new URL(f, root), new URL(f, www));
console.log("www:", (await readdir(www)).join(", "));
