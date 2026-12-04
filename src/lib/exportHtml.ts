// HTML 내보내기 — 덱을 브라우저로 여는 한 파일로 (2026.12.02)
//
// 슬라이드는 웹으로 짓고 웹으로 보는 것이 가장 온전하다. PPTX · PDF 는 그 순간의 모습만 담지만, 이 파일은
// CSS 움직임 · 라이브 요소(live/ · 캔버스 · WebGL · 스크립트)까지 앱 화면과 같게 돈다. 받는 사람은 앱 없이 브라우저로 연다.
//
// 목차
//   buildHtml       쪽마다 화면 밖 창에 그려 런타임이 그린 문서(rt.js pageHtml)를 받아 한 파일로
//   Packer          문서 하나의 그림 · 서식 · 글꼴 · 라이브 문서를 읽어 담는다. 같은 파일은 한 번만 (자원 표 R)
//   viewerHtml      보기 화면 — 쪽을 화면에 맞춰 키우고 ← → · 누름 · 휠로 넘긴다. 지금 쪽 앞뒤만 띄운다.
//                   전환 · 자동 넘김 · 발표자 노트(N) · 슬라이드 목록(G) — 앱 쇼와 같은 deck.json 값
//                   읽기 보기(R · 좁은 화면 · 세로 화면이면 저절로) — 쪽을 세로로 이어 놓고 제목 · 노트를 글로 단다 (2026.12.03)
//   webOnlyOf       PPTX · PDF 에서 달라지는 것 — 슬라이드 HTML 만 읽고 센다(내보내기 창이 열리자마자 보인다)
//
// 담는 길
//   - 쪽 문서는 iframe(srcdoc · sandbox="allow-scripts") 하나씩 — 앱의 슬라이드 창과 같다. 서식이 쪽끼리 섞이지 않는다
//   - 그림 · 글꼴은 data: 로 바꿔 자원 표에 한 번만 두고, 쪽 문서에는 자리표(__DECKOR<n>__)를 둔다. 쪽을 띄울 때 채운다.
//     쪽마다 테마 글꼴(수 MB)을 따로 담으면 열 장이면 파일이 수십 MB 가 되었다
//   - 라이브 요소는 그 문서를 읽어 srcdoc 으로 넣는다. 앱이 붙인 라이브 런타임(live.js)은 떼고, 쪽 넘김 키만 넘기는 작은 스크립트를 단다
//   - 라이브 문서의 스크립트 파일 · importmap · 인라인 모듈의 상대 import 도 자리표로 — 앱이 실은 라이브러리(../_lib/three.js)까지 담긴다
import { type Deck, slideSize } from "./deck";
import { ask, offscreen, tell } from "./frames";
import { hfOf } from "./headerFooter";

export interface HtmlBuild { data: Uint8Array; slides: number; live: number; bytes: number }

const TOKEN = (i: number) => `__DECKOR${i}__`;
const URLS = /url\(\s*(["']?)([^"')]+)\1\s*\)/g;
const IMPORT = /@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?[^;]*;/g;

/** 문서의 바깥 파일을 읽어 담는다. fetcher 는 시험에서 바꾼다 (주소 → data: 주소 · 글) */
export class Packer {
	readonly res: string[] = [];
	private seen = new Map<string, Promise<string>>();
	live = 0;
	constructor(private fetcher: { data: (url: string) => Promise<string>; text: (url: string) => Promise<string> }) {}

	/** 담을 주소인가 — 덱 안 파일(같은 출처)만. data: · blob: · # · 바깥 주소는 그대로 둔다 */
	private ours(u: string, base: string): URL | null {
		const v = u.trim();
		// 자리표(__DECKOR<n>__)는 이미 담은 것이다 — 링크 서식을 <style> 로 바꾼 뒤 다시 훑을 때 만난다
		if (!v || v.startsWith("__DECKOR") || /^(data:|blob:|#|about:|javascript:|mailto:)/i.test(v)) return null;
		let abs: URL;
		try { abs = new URL(v, base); } catch { return null; }
		return abs.origin === new URL(base).origin ? abs : null;
	}
	/** 그림 · 글꼴 하나 → 자리표. 읽지 못하면 원래 주소 */
	async asset(u: string, base: string): Promise<string> {
		const abs = this.ours(u, base);
		if (!abs) return u;
		const key = abs.href.split("#")[0];
		if (!this.seen.has(key)) {
			this.seen.set(key, this.fetcher.data(key).then((d) => TOKEN(this.res.push(d) - 1), () => u));
		}
		return this.seen.get(key)!;
	}
	async css(text: string, base: string, depth = 0): Promise<string> {
		let out = text;
		if (depth < 4) {
			for (const m of [...text.matchAll(IMPORT)]) {
				const abs = this.ours(m[1], base);
				const inner = abs ? await this.fetcher.text(abs.href).then((t) => this.css(t, abs.href, depth + 1), () => "") : "";
				out = out.replace(m[0], inner);
			}
		}
		const done = new Map<string, string>();
		for (const m of [...out.matchAll(URLS)]) {
			if (done.has(m[0])) continue;
			done.set(m[0], `url("${await this.asset(m[2], base)}")`);
		}
		for (const [k, v] of done) out = out.split(k).join(v);
		return out;
	}
	/** importmap 의 imports · scopes 주소를 자리표로. 읽지 못하는 JSON 은 그대로 */
	async importMap(text: string, base: string): Promise<string> {
		let map: { imports?: Record<string, string>; scopes?: Record<string, Record<string, string>> };
		try { map = JSON.parse(text); } catch { return text; }
		const each = async (o?: Record<string, string>) => { for (const k of Object.keys(o || {})) o![k] = await this.asset(o![k], base); };
		await each(map.imports);
		for (const s of Object.values(map.scopes || {})) await each(s);
		return JSON.stringify(map);
	}
	/** 인라인 모듈의 import · export from · import() 가운데 상대 · 같은 출처 주소만. 맨 이름(three)은 importmap 이 잇는다 */
	async modules(code: string, base: string): Promise<string> {
		const SPEC = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"'\n]+)\2/g;
		const done = new Map<string, string>();
		for (const m of [...code.matchAll(SPEC)]) {
			if (!/^(\.{1,2}\/|\/)/.test(m[3]) || done.has(m[3])) continue;
			done.set(m[3], await this.asset(m[3], base));
		}
		return code.replace(SPEC, (all, head, q, spec) => (done.has(spec) ? head + q + done.get(spec) + q : all));
	}
	/** HTML 문서 하나 — 서식은 <style> 로, 그림은 자리표로, 라이브 요소(iframe)는 srcdoc 으로 */
	async doc(html: string, base: string, depth = 0): Promise<string> {
		const d = new DOMParser().parseFromString(html, "text/html");
		for (const l of [...d.querySelectorAll<HTMLLinkElement>("link[rel~=stylesheet][href]")]) {
			const abs = this.ours(l.getAttribute("href")!, base);
			const st = d.createElement("style");
			st.textContent = abs ? await this.fetcher.text(abs.href).then((t) => this.css(t, abs.href), () => "") : "";
			if (abs) l.replaceWith(st);
		}
		for (const s of [...d.querySelectorAll("style")]) s.textContent = await this.css(s.textContent || "", base);
		for (const el of [...d.querySelectorAll<HTMLElement>("[style]")]) {
			const v = el.getAttribute("style")!;
			if (v.includes("url(")) el.setAttribute("style", await this.css(v, base));
		}
		for (const [sel, attr] of [["img[src]", "src"], ["video[src]", "src"], ["video[poster]", "poster"], ["audio[src]", "src"], ["source[src]", "src"], ["track[src]", "src"], ["image[href]", "href"], ["use[href]", "href"], ["input[src]", "src"]] as const) {
			for (const el of [...d.querySelectorAll(sel)]) el.setAttribute(attr, await this.asset(el.getAttribute(attr)!, base));
		}
		for (const el of [...d.querySelectorAll("image, use")]) {
			const v = el.getAttribute("xlink:href");
			if (v) el.setAttribute("xlink:href", await this.asset(v, base));
		}
		// 해상도별 그림은 담지 않는다 — src 하나로 충분하고, 담지 않은 주소가 남으면 파일 밖을 찾는다
		for (const el of [...d.querySelectorAll("[srcset]")]) el.removeAttribute("srcset");
		// 라이브 문서의 스크립트 파일(../_lib/d3.js · 덱 안 .js) — srcdoc 안에서는 상대 주소가 풀리지 않는다
		for (const el of [...d.querySelectorAll("script[src]")]) el.setAttribute("src", await this.asset(el.getAttribute("src")!, base));
		// 모듈 — importmap 의 주소와 인라인 모듈의 import "…" 도 담는다 (three.js 는 importmap 으로 잇는다 · 프롬프트 「Live elements」)
		for (const el of [...d.querySelectorAll("script[type=importmap]")]) el.textContent = await this.importMap(el.textContent || "", base);
		for (const el of [...d.querySelectorAll("script[type=module]:not([src])")]) el.textContent = await this.modules(el.textContent || "", base);
		for (const f of [...d.querySelectorAll("iframe[src]")]) {
			const abs = depth < 2 ? this.ours(f.getAttribute("src")!, base) : null;
			if (!abs) continue;
			const text = await this.fetcher.text(abs.href).catch(() => "");
			if (!text) continue;
			this.live++;
			f.setAttribute("srcdoc", await this.doc(liveSource(text), abs.href, depth + 1));
			f.removeAttribute("src");
			f.removeAttribute("data-poster");
		}
		if (depth > 0) d.head.prepend(Object.assign(d.createElement("script"), { textContent: LIVE_KEYS }));
		return "<!doctype html>\n" + d.documentElement.outerHTML;
	}
}

/** 앱이 내줄 때 붙인 라이브 런타임을 뗀다 — 받은 사람의 브라우저에서는 앱이 없다 */
export const liveSource = (html: string) => html.replace(/<script data-decko-live>[\s\S]*?<\/script>/, "");

/** 라이브 문서 · 쪽 문서가 쓰지 않은 쪽 넘김 키를 위로 넘긴다 (보기 화면이 받는다) */
const LIVE_KEYS = `addEventListener("keydown",function(e){if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey)return;var t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End|Escape| |f|F)$/.test(e.key)){parent.postMessage({deckoKey:e.key,shift:e.shiftKey},"*");e.preventDefault()}});addEventListener("message",function(e){if(e.data&&e.data.deckoKey&&e.source!==parent)parent.postMessage(e.data,"*")});`;
/** 쪽 문서 — 키를 넘기고, 라이브 요소 밖을 누르면 다음 쪽. 앞으로 넘어 들어오면(deckoEnter) 한 번 도는 CSS 움직임(등장)을 처음부터 다시 튼다.
 *  2026.12.02 : 보기 화면은 다음 쪽을 미리 읽어 두어, 넘어갔을 때 등장 움직임이 이미 끝나 있었다 */
const SLIDE_KEYS = LIVE_KEYS + `addEventListener("click",function(e){if(e.target.closest&&e.target.closest("a,iframe,video,audio,button,input,select,textarea"))return;parent.postMessage({deckoKey:e.shiftKey?"ArrowLeft":"ArrowRight",click:1},"*")});addEventListener("message",function(e){if(!e.data||!e.data.deckoEnter||e.source!==parent||!document.getAnimations)return;document.getAnimations().forEach(function(a){try{if(a.effect&&a.effect.getComputedTiming().endTime!==Infinity){a.cancel();a.play()}}catch(x){}})});`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** <script> 안에 둘 JSON — </script 로 끝나지 않게 */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

/** 쪽 문서에 키 · 누름 넘기기를 단다 (쪽 문서의 스크립트는 rt.js pageHtml 이 모두 뗐다) */
export function withSlideKeys(html: string) {
	const tag = `<script>${SLIDE_KEYS}</script>`;
	const at = html.toLowerCase().lastIndexOf("</body>");
	return at < 0 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}

/** 보기 화면에 넘기는 쪽 하나 — notes 는 발표자 노트(N 키), tr 은 쪽으로 들어올 때의 전환 */
/** w · h: 덱 크기와 다른 쪽의 크기 (2026.12.04 쪽마다 다른 크기). 없으면 덱 크기 */
export interface ViewSlide { title: string; html: string; notes?: string; tr?: { kind: string; dur: number; dir?: string; after?: number; noClick?: true }; w?: number; h?: number }

export function viewerHtml(title: string, size: { w: number; h: number }, slides: ViewSlide[], res: string[], lang = "ko") {
	const ko = lang === "ko";
	return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Decko">
<title>${esc(title)}</title>
<style>
html,body{margin:0;height:100%;background:#111;overflow:hidden;font:13px/1.4 system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif}
#stage{position:fixed;inset:0;overflow:hidden}
.slot{position:absolute;inset:0;visibility:hidden}
.slot.on,.slot.out{visibility:visible}
.slot.out{z-index:1}
.slot.in{z-index:2}
.slot iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#fff}
#bar{position:fixed;right:16px;bottom:14px;z-index:5;display:flex;gap:4px;align-items:center;padding:4px;border-radius:8px;background:rgba(20,20,20,.72);color:#eee;opacity:0;transition:opacity .25s;user-select:none}
body.ui #bar,body.side #bar,body.notes #bar{opacity:1}
#bar button{all:unset;cursor:pointer;min-width:28px;height:28px;padding:0 4px;box-sizing:border-box;display:grid;place-items:center;border-radius:6px;color:#eee}
#bar button:hover,#bar button[aria-pressed=true]{background:rgba(255,255,255,.14)}
#bar button:focus-visible{outline:2px solid #8ab4ff}
#no{padding:0 8px;font-variant-numeric:tabular-nums;color:#ccc}
#side{position:fixed;left:0;top:0;bottom:0;z-index:4;width:min(300px,80vw);overflow:auto;padding:12px 8px;box-sizing:border-box;background:rgba(20,20,20,.94);color:#ddd;transform:translateX(-100%);transition:transform .2s}
body.side #side{transform:none}
#side button{all:unset;cursor:pointer;display:flex;gap:10px;width:100%;box-sizing:border-box;padding:7px 10px;border-radius:6px}
#side button:hover{background:rgba(255,255,255,.08)}
#side button[aria-current=true]{background:rgba(255,255,255,.16);color:#fff}
#side button:focus-visible{outline:2px solid #8ab4ff}
#side i{font-style:normal;min-width:2ch;text-align:right;color:#888;font-variant-numeric:tabular-nums}
#notes{position:fixed;left:0;right:0;bottom:0;z-index:3;max-height:34vh;overflow:auto;padding:14px 20px 56px;box-sizing:border-box;background:rgba(20,20,20,.94);color:#eee;font-size:15px;line-height:1.6;white-space:pre-wrap;display:none}
body.notes #notes{display:block}
#notes:empty::before{content:"${ko ? "이 슬라이드에는 노트가 없습니다" : "No notes for this slide"}";color:#888}
#read{position:fixed;inset:0;overflow-y:auto;display:none;padding:12px 12px 72px;box-sizing:border-box;overscroll-behavior:contain}
body.read #stage,body.read #notes,body.read #note{display:none}
body.read #read{display:block}
body.read #bar{opacity:1}
.page{max-width:1100px;margin:0 auto 32px}
#read header{max-width:1100px;margin:8px auto 20px;padding:0 2px;color:#eee}
#read header h1{margin:0;font-size:20px;font-weight:700;line-height:1.35}
#read header p{margin:4px 0 0;font-size:13px;color:#999}
.page .frame{position:relative;width:100%;overflow:hidden;border-radius:6px;background:#fff}
.page .frame iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#fff}
.page h2{margin:10px 2px 0;font-size:15px;font-weight:600;color:#eee}
.page h2 i{font-style:normal;margin-right:8px;color:#888;font-variant-numeric:tabular-nums}
.page p{margin:6px 2px 0;font-size:14px;line-height:1.65;color:#bbb;white-space:pre-wrap}
@media print{#bar,#side,#notes{display:none}}
@media (prefers-reduced-motion:reduce){#side{transition:none}}
</style>
</head>
<body>
<div id="stage" aria-live="polite"></div>
<main id="read" aria-label="${ko ? "읽기 보기" : "Reading view"}"></main>
<nav id="side" aria-label="${ko ? "슬라이드 목록" : "Slide list"}"></nav>
<div id="notes" role="region" aria-label="${ko ? "발표자 노트" : "Speaker notes"}"></div>
<div id="bar" role="toolbar" aria-label="${ko ? "슬라이드" : "Slides"}">
<button id="list" aria-pressed="false" title="${ko ? "슬라이드 목록 (G)" : "Slide list (G)"}" aria-label="${ko ? "슬라이드 목록" : "Slide list"}">&#9776;</button>
<button id="prev" aria-label="${ko ? "이전 슬라이드" : "Previous slide"}">&#8249;</button>
<span id="no"></span>
<button id="next" aria-label="${ko ? "다음 슬라이드" : "Next slide"}">&#8250;</button>
<button id="note" aria-pressed="false" title="${ko ? "발표자 노트 (N)" : "Speaker notes (N)"}" aria-label="${ko ? "발표자 노트" : "Speaker notes"}">&#9998;</button>
<button id="mode" aria-pressed="false" title="${ko ? "읽기 보기: 슬라이드를 세로로 이어 읽기 (R)" : "Reading view: scroll through the slides (R)"}" aria-label="${ko ? "읽기 보기" : "Reading view"}">&#9636;</button>
<button id="full" title="${ko ? "전체 화면 (F)" : "Full screen (F)"}" aria-label="${ko ? "전체 화면" : "Full screen"}">&#9974;</button>
</div>
<script type="application/json" id="decko-res">${scriptJson(res)}</script>
<script type="application/json" id="decko-slides">${scriptJson(slides)}</script>
<script>
(function(){
var R=JSON.parse(document.getElementById("decko-res").textContent);
var S=JSON.parse(document.getElementById("decko-slides").textContent);
var W=${size.w},H=${size.h},cur=-1,slots={},stage=document.getElementById("stage"),body=document.body,timer=0;
var calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
function fill(h){return h.replace(/__DECKOR(\\d+)__/g,function(_,i){return R[+i]||""})}
function fit(f,i){var w=S[i].w||W,h=S[i].h||H,s=Math.min(innerWidth/w,innerHeight/h);f.style.width=w+"px";f.style.height=h+"px";f.style.transform="translate("+(innerWidth-w*s)/2+"px,"+(innerHeight-h*s)/2+"px) scale("+s+")"}
function slot(i){if(slots[i])return slots[i];var d=document.createElement("div");d.className="slot";var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.setAttribute("allow","autoplay; fullscreen");f.title=S[i].title||String(i+1);f.srcdoc=fill(S[i].html);fit(f,i);d.appendChild(f);stage.appendChild(d);return slots[i]=d}
// 쪽으로 들어올 때의 전환 — 앱 쇼와 같은 이름 · 방향(dir: l 오른쪽에서 · r 왼쪽에서 · u 아래에서 · d 위에서). 그리지 않는 것(나누기 · 바퀴 · 블라인드 · 형태 변환)은 밝기 변화로
function enter(n,o,tr){
if(!tr||calm||!n.animate||tr.kind==="cut"||tr.kind==="none"||!(tr.dur>0))return;
var ms=tr.dur*1000,d=tr.dir||"l",ax=d==="u"||d==="d"?"Y":"X",sg=d==="l"||d==="u"?1:-1,off=function(k){return "translate"+ax+"("+(k*100)+"%)"};
var o2={duration:ms,easing:"ease-in-out"},k=tr.kind,a=[],b=null;
if(k==="push"){a=[{transform:off(sg)},{transform:off(0)}];b=[{transform:off(0)},{transform:off(-sg)}]}
else if(k==="cover"){a=[{transform:off(sg)},{transform:off(0)}]}
else if(k==="uncover"){n.classList.remove("in");if(o){o.classList.add("in");b=[{transform:off(0)},{transform:off(-sg)}]}}
else if(k==="wipe"){var side={l:"inset(0 0 0 100%)",r:"inset(0 100% 0 0)",u:"inset(100% 0 0 0)",d:"inset(0 0 100% 0)"}[d]||"inset(0 0 0 100%)";a=[{clipPath:side},{clipPath:"inset(0 0 0 0)"}]}
else if(k==="zoom"){a=[{transform:"scale(.3)",opacity:0},{transform:"scale(1)",opacity:1}]}
else if(k==="circle"){a=[{clipPath:"circle(0% at 50% 50%)"},{clipPath:"circle(75% at 50% 50%)"}]}
else a=[{opacity:0},{opacity:1}];
var run=[];if(a.length)run.push(n.animate(a,o2));if(b&&o)run.push(o.animate(b,o2));
if(o){o.classList.add("out");Promise.all(run.map(function(x){return x.finished})).catch(function(){}).then(function(){o.classList.remove("out","in");n.classList.remove("in")})}}
function go(i,quiet){i=Math.max(0,Math.min(S.length-1,i));if(i===cur)return;var prev=cur;cur=i;clearTimeout(timer);
var keep={};keep[i]=1;keep[i+1]=1;keep[i-1]=1;if(prev>=0)keep[prev]=1;
var n=slot(i);if(i+1<S.length)slot(i+1);if(i>0)slot(i-1);
if(prev>=0&&i>prev){var nf=n.querySelector("iframe");nf&&nf.contentWindow&&nf.contentWindow.postMessage({deckoEnter:1},"*")}
var o=prev>=0?slots[prev]:null;
for(var k in slots){slots[k].classList.toggle("on",+k===i);slots[k].getAnimations&&+k!==prev&&+k!==i&&slots[k].getAnimations().forEach(function(x){x.cancel()})}
if(!quiet&&prev>=0&&i===prev+1){n.classList.add("in");enter(n,o,S[i].tr)}
setTimeout(function(){for(var k in slots){if(Math.abs(k-cur)>1){slots[k].remove();delete slots[k]}}},(S[i].tr&&S[i].tr.dur||0)*1000+50);
mark(i);
// 자동 넘김(전환의 「다음 시간 후」) — 다음 쪽의 전환이 아니라 이 쪽의 값
var after=S[i].tr&&S[i].tr.after;if(after>0&&i+1<S.length)timer=setTimeout(function(){go(cur+1)},after*1000)}
// 지금 쪽 표시 — 번호 · 노트 · 목록 · 창 제목 · 주소(#n). 넘겨 보기와 읽기 보기가 함께 쓴다
function mark(i){
document.getElementById("no").textContent=(i+1)+" / "+S.length;
document.getElementById("notes").textContent=S[i].notes||"";
var bs=document.querySelectorAll("#side button");for(var j=0;j<bs.length;j++)bs[j].setAttribute("aria-current",j===i?"true":"false");
document.title=(S[i].title?S[i].title+" · ":"")+${JSON.stringify(title).replace(/</g, "\\u003c")};
if(location.hash!=="#"+(i+1))history.replaceState(null,"","#"+(i+1))}
// ── 읽기 보기 (2026.12.03 · Figma Sites 의 브레이크포인트) ── 좁은 화면 · 세로 화면이면 슬라이드를 세로로 이어 놓고 굴려 읽는다.
// 쪽마다 아래에 제목과 노트를 글로 둔다(휴대폰으로 받은 보고서를 읽는 사람에게는 노트가 설명이다). 쪽 창은 화면 가까이 온 것만 띄우고 멀어지면 걷는다.
// R · 막대 단추로 손으로 바꾸면 그 뒤로는 화면 크기가 바뀌어도 그대로 둔다
var read=document.getElementById("read"),pages=[],rcur=0,manual=null,narrow=matchMedia("(max-width: 760px), (orientation: portrait) and (max-width: 1100px)");
function isRead(){return body.classList.contains("read")}
function rfit(pg){var fr=pg.firstChild,f=fr.firstChild,i=+pg.getAttribute("data-i"),w=S[i].w||W,h=S[i].h||H,s=fr.clientWidth/w;fr.style.height=Math.round(h*s)+"px";if(f){f.style.width=w+"px";f.style.height=h+"px";f.style.transform="scale("+s+")"}}
function load(pg,on){var fr=pg.firstChild,i=+pg.getAttribute("data-i");
if(on&&!fr.firstChild){var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.setAttribute("allow","autoplay; fullscreen");f.title=S[i].title||String(i+1);f.srcdoc=fill(S[i].html);fr.appendChild(f);rfit(pg)}
else if(!on&&fr.firstChild)fr.removeChild(fr.firstChild)}
// 머리 — 무엇을 받았는지(제목 · 쪽 수). 휴대폰으로 링크를 연 사람은 첫 쪽보다 이것을 먼저 찾는다 (2026.12.03)
function build(){if(pages.length)return;
var hd=document.createElement("header"),h1=document.createElement("h1"),hp=document.createElement("p");h1.textContent=${JSON.stringify(title).replace(/</g, "\\u003c")};hp.textContent=${JSON.stringify(ko ? "슬라이드 {n}장" : "{n} slides").replace(/</g, "\\u003c")}.replace("{n}",S.length);hd.appendChild(h1);hd.appendChild(hp);read.appendChild(hd);
S.forEach(function(s,i){var pg=document.createElement("section");pg.className="page";pg.setAttribute("data-i",i);var fr=document.createElement("div");fr.className="frame";pg.appendChild(fr);
var h=document.createElement("h2");var n=document.createElement("i");n.textContent=String(i+1);h.appendChild(n);h.appendChild(document.createTextNode(s.title||"${ko ? "제목 없음" : "Untitled"}"));pg.appendChild(h);
if(s.notes){var p=document.createElement("p");p.textContent=s.notes;pg.appendChild(p)}read.appendChild(pg);pages.push(pg)});
if(!("IntersectionObserver" in window)){pages.forEach(function(p){load(p,true)});return}
var near=new IntersectionObserver(function(es){es.forEach(function(e){load(e.target,e.isIntersecting)})},{root:read,rootMargin:"150% 0px"});
pages.forEach(function(p){near.observe(p)})}
// 지금 쪽 — 화면 위 가장자리 아래에 반 넘게 남은 첫 쪽. 휴대폰은 한 화면에 쪽이 여럿 보여, 화면 가운데 줄로 재면 위에 다 보이는 쪽을 두고 다음 쪽이 잡혔다.
// 키 · 목록 · 주소로 간 쪽은 굴러가는 동안 지킨다(held) — 끝 무렵 쪽으로 가면 굴림이 맨 끝에 닿아 마지막 쪽으로 잡혔다
var seenAt=0,held=0;read.addEventListener("scroll",function(){if(seenAt)return;seenAt=requestAnimationFrame(function(){seenAt=0;if(!isRead()||Date.now()-held<900)return;
var top=read.scrollTop,i=pages.length-1;for(var k=0;k<pages.length;k++){if(pages[k].offsetTop+pages[k].offsetHeight/2>top){i=k;break}}
// 맨 끝까지 굴렸으면 마지막 쪽 — 마지막 쪽은 화면 위까지 올라오지 못한다
if(read.scrollTop+read.clientHeight>=read.scrollHeight-2)i=pages.length-1;
if(i!==rcur){rcur=i;mark(i)}})},{passive:true});
function goRead(i){i=Math.max(0,Math.min(S.length-1,i));var pg=pages[i];held=Date.now();if(pg)pg.scrollIntoView({block:"start",behavior:calm?"auto":"smooth"});rcur=i;mark(i)}
function setMode(r){if(r===isRead())return;var at=Math.max(0,r?cur:rcur);body.classList.toggle("read",r);document.getElementById("mode").setAttribute("aria-pressed",String(r));
// 넘겨 보기의 쪽 창은 걷는다 — 뒤에서 움직임 · 라이브 요소가 돌지 않게. 돌아오면 지금 쪽부터 다시 띄운다
if(r){clearTimeout(timer);for(var k in slots){slots[k].remove();delete slots[k]}build();pages.forEach(rfit);var pg=pages[at];held=Date.now();if(pg)read.scrollTop=at?pg.offsetTop-12:0;rcur=at;mark(at)}
else{cur=-1;go(at,true)}}
function toggle(c,id){var on=body.classList.toggle(c);document.getElementById(id).setAttribute("aria-pressed",String(on));return on}
function key(k,shift){
if(k==="r"||k==="R"){manual=!isRead();setMode(manual);return}
if(isRead()){
if(k==="ArrowRight"||k==="ArrowDown"||k==="PageDown"||k===" "&&!shift||k==="Enter")goRead(rcur+1);
else if(k==="ArrowLeft"||k==="ArrowUp"||k==="PageUp"||k===" "&&shift||k==="Backspace")goRead(rcur-1);
else if(k==="Home")goRead(0);else if(k==="End")goRead(S.length-1);
else if(k==="f"||k==="F")full();
else if(k==="g"||k==="G"){if(toggle("side","list")){var c0=document.querySelector("#side [aria-current=true]");c0&&c0.focus()}}
else if(k==="Escape"&&body.classList.contains("side"))toggle("side","list");
return}
if(k==="ArrowRight"||k==="ArrowDown"||k==="PageDown"||k===" "&&!shift||k==="Enter")go(cur+1);
else if(k==="ArrowLeft"||k==="ArrowUp"||k==="PageUp"||k===" "&&shift||k==="Backspace")go(cur-1);
else if(k==="Home")go(0);else if(k==="End")go(S.length-1);
else if(k==="f"||k==="F")full();
else if(k==="n"||k==="N")toggle("notes","note");
else if(k==="g"||k==="G"){if(toggle("side","list")){var c=document.querySelector("#side [aria-current=true]");c&&c.focus()}}
else if(k==="Escape"){if(body.classList.contains("side"))toggle("side","list");else if(document.fullscreenElement)document.exitFullscreen()}}
function full(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen()}
var side=document.getElementById("side");
S.forEach(function(s,i){var b=document.createElement("button");var n=document.createElement("i");n.textContent=String(i+1);var t=document.createElement("span");t.textContent=s.title||"${ko ? "제목 없음" : "Untitled"}";b.appendChild(n);b.appendChild(t);b.onclick=function(){if(isRead())goRead(i);else go(i,true);toggle("side","list")};side.appendChild(b)});
addEventListener("keydown",function(e){if(e.ctrlKey||e.altKey||e.metaKey)return;if(body.classList.contains("side")&&e.target.closest&&e.target.closest("#side")&&/^(Enter| )$/.test(e.key))return;key(e.key,e.shiftKey);if(/^(Arrow|Page| |Home|End|Backspace)/.test(e.key))e.preventDefault()});
// 쪽 창이 넘긴 키 · 누름 — 읽기 보기에서는 쪽을 누르면 다음으로 넘어가지 않고(누름이 오른쪽 화살표로 온다) 굴려 읽는다
addEventListener("message",function(e){var m=e.data;if(m&&m.click&&S[cur]&&S[cur].tr&&S[cur].tr.noClick)return;if(m&&typeof m.deckoKey==="string"&&!(isRead()&&!/^(f|F|r|R|Escape)$/.test(m.deckoKey)))key(m.deckoKey,!!m.shift)});
addEventListener("resize",function(){for(var k in slots)fit(slots[k].firstChild,+k);if(isRead())pages.forEach(rfit)});
var wheelAt=0;addEventListener("wheel",function(e){if(isRead()||e.target.closest&&e.target.closest("#side,#notes"))return;var n=Date.now();if(n-wheelAt<400)return;wheelAt=n;go(cur+(e.deltaY>0?1:-1))},{passive:true});
var hide;addEventListener("mousemove",function(){body.classList.add("ui");clearTimeout(hide);hide=setTimeout(function(){body.classList.remove("ui")},1800)});
document.getElementById("prev").onclick=function(){if(isRead())goRead(rcur-1);else go(cur-1)};
document.getElementById("next").onclick=function(){if(isRead())goRead(rcur+1);else go(cur+1)};
document.getElementById("mode").onclick=function(){manual=!isRead();setMode(manual)};
var onNarrow=function(){if(manual===null)setMode(narrow.matches)};if(narrow.addEventListener)narrow.addEventListener("change",onNarrow);else narrow.addListener&&narrow.addListener(onNarrow);
document.getElementById("full").onclick=full;
document.getElementById("note").onclick=function(){toggle("notes","note")};
document.getElementById("list").onclick=function(){toggle("side","list")};
addEventListener("hashchange",function(){var n=parseInt(location.hash.slice(1),10);if(n>0){if(isRead())goRead(n-1);else go(n-1,true)}});
// 처음부터 좁은 화면이면 넘겨 보기 쪽 창을 띄우지 않고 바로 읽기 보기로
var start=parseInt(location.hash.slice(1),10),first=start>0?Math.min(S.length,start)-1:0;
if(narrow.matches){cur=first;setMode(true)}else go(first,true);
})();
</script>
</body>
</html>
`;
}

const dataOf = (url: string) =>
	fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
		.then((b) => new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.onerror = rej; fr.readAsDataURL(b); }));
const textOf = (url: string) => fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); });

/** 숨긴 슬라이드(쇼에서 건너뛰기)는 뺀다 — 받는 사람이 보는 순서 그대로 */
export async function buildHtml(deck: Deck, projectId: string, progress: (i: number, n: number) => void = () => {}, lang = "ko"): Promise<HtmlBuild> {
	const pack = new Packer({ data: dataOf, text: textOf });
	const slides: ViewSlide[] = [];
	const list = deck.slides.map((ref, i) => ({ ref, i })).filter(({ ref }) => !ref.skip);
	for (let k = 0; k < list.length; k++) {
		progress(k, list.length);
		const { ref, i } = list[k];
		let res: any;
		for (let attempt = 0; ; attempt++) {
			const { win, dispose } = await offscreen(projectId, ref.file, slideSize(deck, ref).w, slideSize(deck, ref).h);
			try {
				tell(win, { t: "hf", ...(hfOf(deck, i) ?? {}) });
				res = await ask(win, { t: "html" }, 30000);
				break;
			} catch (e) { if (attempt >= 1) throw e; }
			finally { dispose(); }
		}
		if (res.error) throw new Error(`${i + 1}쪽: ${res.error}`);
		const html = await pack.doc(res.data.html, res.data.base);
		// 전환은 그리는 것만, 자동 넘김(after) · 클릭 끄기(noClick)는 「없음」 전환에도 붙는다. 쪽을 누르면 click 표가 붙어 와서 noClick 쪽은 넘기지 않는다 (2026.12.04)
		const tr = ref.transition && (ref.transition.kind !== "none" || ref.transition.after || ref.transition.noClick) ? ref.transition : undefined;
		const own = ref.size && (ref.size.w !== deck.size.w || ref.size.h !== deck.size.h) ? { w: ref.size.w, h: ref.size.h } : {};
		slides.push({ title: ref.title || "", html: withSlideKeys(html), ...(ref.notes?.trim() ? { notes: ref.notes } : {}), ...(tr ? { tr } : {}), ...own });
	}
	progress(list.length, list.length);
	const text = viewerHtml(deck.title, deck.size, slides, pack.res, lang);
	const data = new TextEncoder().encode(text);
	return { data, slides: slides.length, live: pack.live, bytes: data.length };
}

// ── PPTX · PDF 에서 달라지는 것 ──

export interface WebOnly { no: number; title: string; live: number; motion: boolean }

/** 쪽 HTML 하나에서 센다. live = iframe 수(라이브 요소), motion = CSS 움직임(@keyframes · animation)을 쓰는가.
 *  애니메이션 효과(data-anim)는 PowerPoint 애니메이션으로 나가므로 세지 않는다 */
export function webOnlyIn(html: string): { live: number; motion: boolean } {
	const live = (html.match(/<iframe\b/gi) || []).length;
	const motion = /@keyframes\b/i.test(html) || /(^|[\s;{"'])animation(-name)?\s*:/i.test(html.replace(/data-anim[\w-]*\s*=\s*("[^"]*"|'[^']*')/gi, ""));
	return { live, motion };
}

/** 덱 전체 — 숨긴 슬라이드 포함 (PPTX 에는 숨긴 채 들어간다). 읽지 못한 쪽은 건너뛴다 */
export async function webOnlyOf(deck: Deck, read: (file: string) => Promise<string>): Promise<WebOnly[]> {
	const out: WebOnly[] = [];
	await Promise.all(deck.slides.map(async (ref, i) => {
		const html = await read(ref.file).catch(() => "");
		const w = webOnlyIn(html);
		if (w.live || w.motion) out.push({ no: i + 1, title: ref.title || "", ...w });
	}));
	return out.sort((a, b) => a.no - b.no);
}
