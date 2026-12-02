// HTML 내보내기 — 프레젠테이션을 브라우저로 여는 한 파일로 (2026.12.02)
//
// 슬라이드는 웹으로 짓고 웹으로 보는 것이 가장 온전하다. PPTX · PDF 는 그 순간의 모습만 담지만, 이 파일은
// CSS 움직임 · 라이브 요소(live/ · 캔버스 · WebGL · 스크립트)까지 앱 화면과 같게 돈다. 받는 사람은 앱 없이 브라우저로 연다.
//
// 목차
//   buildHtml       쪽마다 화면 밖 창에 그려 런타임이 그린 문서(rt.js pageHtml)를 받아 한 파일로
//   Packer          문서 하나의 그림 · 서식 · 글꼴 · 라이브 문서를 읽어 담는다. 같은 파일은 한 번만 (자원 표 R)
//   viewerHtml      보기 화면 — 쪽을 화면에 맞춰 키우고 ← → · 누름 · 휠로 넘긴다. 지금 쪽 앞뒤만 띄운다
//   webOnlyOf       PPTX · PDF 에서 달라지는 것 — 슬라이드 HTML 만 읽고 센다(내보내기 창이 열리자마자 보인다)
//
// 담는 길
//   - 쪽 문서는 iframe(srcdoc · sandbox="allow-scripts") 하나씩 — 앱의 슬라이드 창과 같다. 서식이 쪽끼리 섞이지 않는다
//   - 그림 · 글꼴은 data: 로 바꿔 자원 표에 한 번만 두고, 쪽 문서에는 자리표(__CPPTR<n>__)를 둔다. 쪽을 띄울 때 채운다.
//     쪽마다 테마 글꼴(수 MB)을 따로 담으면 열 장이면 파일이 수십 MB 가 되었다
//   - 라이브 요소는 그 문서를 읽어 srcdoc 으로 넣는다. 앱이 붙인 라이브 런타임(live.js)은 떼고, 쪽 넘김 키만 넘기는 작은 스크립트를 단다
import { type Deck } from "./deck";
import { ask, offscreen, tell } from "./frames";
import { hfOf } from "./headerFooter";

export interface HtmlBuild { data: Uint8Array; slides: number; live: number; bytes: number }

const TOKEN = (i: number) => `__CPPTR${i}__`;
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
		// 자리표(__CPPTR<n>__)는 이미 담은 것이다 — 링크 서식을 <style> 로 바꾼 뒤 다시 훑을 때 만난다
		if (!v || v.startsWith("__CPPTR") || /^(data:|blob:|#|about:|javascript:|mailto:)/i.test(v)) return null;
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
export const liveSource = (html: string) => html.replace(/<script data-cppt-live>[\s\S]*?<\/script>/, "");

/** 라이브 문서 · 쪽 문서가 쓰지 않은 쪽 넘김 키를 위로 넘긴다 (보기 화면이 받는다) */
const LIVE_KEYS = `addEventListener("keydown",function(e){if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey)return;var t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End|Escape| |f|F)$/.test(e.key)){parent.postMessage({cpptKey:e.key,shift:e.shiftKey},"*");e.preventDefault()}});addEventListener("message",function(e){if(e.data&&e.data.cpptKey&&e.source!==parent)parent.postMessage(e.data,"*")});`;
/** 쪽 문서 — 키를 넘기고, 라이브 요소 밖을 누르면 다음 쪽 */
const SLIDE_KEYS = LIVE_KEYS + `addEventListener("click",function(e){if(e.target.closest&&e.target.closest("a,iframe,video,audio,button,input,select,textarea"))return;parent.postMessage({cpptKey:e.shiftKey?"ArrowLeft":"ArrowRight"},"*")});`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** <script> 안에 둘 JSON — </script 로 끝나지 않게 */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

/** 쪽 문서에 키 · 누름 넘기기를 단다 (쪽 문서의 스크립트는 rt.js pageHtml 이 모두 뗐다) */
export function withSlideKeys(html: string) {
	const tag = `<script>${SLIDE_KEYS}</script>`;
	const at = html.toLowerCase().lastIndexOf("</body>");
	return at < 0 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}

export function viewerHtml(title: string, size: { w: number; h: number }, slides: { title: string; html: string }[], res: string[], lang = "ko") {
	return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="ClaudePPT">
<title>${esc(title)}</title>
<style>
html,body{margin:0;height:100%;background:#111;overflow:hidden;font:13px/1.4 system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif}
#stage{position:fixed;inset:0}
#stage iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#fff;visibility:hidden}
#stage iframe.on{visibility:visible}
#bar{position:fixed;right:16px;bottom:14px;display:flex;gap:4px;align-items:center;padding:4px;border-radius:8px;background:rgba(20,20,20,.72);color:#eee;opacity:0;transition:opacity .25s;user-select:none}
body.ui #bar{opacity:1}
#bar button{all:unset;cursor:pointer;min-width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:#eee}
#bar button:hover{background:rgba(255,255,255,.14)}
#bar button:focus-visible{outline:2px solid #8ab4ff}
#no{padding:0 8px;font-variant-numeric:tabular-nums;color:#ccc}
@media print{#bar{display:none}}
</style>
</head>
<body>
<div id="stage" aria-live="polite"></div>
<div id="bar" role="toolbar" aria-label="${lang === "ko" ? "슬라이드" : "Slides"}">
<button id="prev" aria-label="${lang === "ko" ? "이전 슬라이드" : "Previous slide"}">&#8249;</button>
<span id="no"></span>
<button id="next" aria-label="${lang === "ko" ? "다음 슬라이드" : "Next slide"}">&#8250;</button>
<button id="full" aria-label="${lang === "ko" ? "전체 화면" : "Full screen"}">&#9974;</button>
</div>
<script type="application/json" id="cppt-res">${scriptJson(res)}</script>
<script type="application/json" id="cppt-slides">${scriptJson(slides)}</script>
<script>
(function(){
var R=JSON.parse(document.getElementById("cppt-res").textContent);
var S=JSON.parse(document.getElementById("cppt-slides").textContent);
var W=${size.w},H=${size.h},cur=0,frames={},stage=document.getElementById("stage");
function fill(h){return h.replace(/__CPPTR(\\d+)__/g,function(_,i){return R[+i]||""})}
function fit(f){var s=Math.min(innerWidth/W,innerHeight/H);f.style.width=W+"px";f.style.height=H+"px";f.style.transform="translate("+(innerWidth-W*s)/2+"px,"+(innerHeight-H*s)/2+"px) scale("+s+")"}
function frame(i){if(frames[i])return frames[i];var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.setAttribute("allow","autoplay; fullscreen");f.title=S[i].title||String(i+1);f.srcdoc=fill(S[i].html);fit(f);stage.appendChild(f);return frames[i]=f}
function go(i){i=Math.max(0,Math.min(S.length-1,i));cur=i;
for(var k in frames){if(Math.abs(k-i)>1){frames[k].remove();delete frames[k]}}
frame(i);if(i+1<S.length)frame(i+1);if(i>0)frame(i-1);
for(var k in frames)frames[k].classList.toggle("on",+k===i);
document.getElementById("no").textContent=(i+1)+" / "+S.length;
document.title=(S[i].title?S[i].title+" · ":"")+${JSON.stringify(title)};
if(location.hash!=="#"+(i+1))history.replaceState(null,"","#"+(i+1))}
function key(k,shift){
if(k==="ArrowRight"||k==="ArrowDown"||k==="PageDown"||k===" "&&!shift)go(cur+1);
else if(k==="ArrowLeft"||k==="ArrowUp"||k==="PageUp"||k===" "&&shift)go(cur-1);
else if(k==="Home")go(0);else if(k==="End")go(S.length-1);
else if(k==="f"||k==="F")full();
else if(k==="Escape"&&document.fullscreenElement)document.exitFullscreen()}
function full(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen()}
addEventListener("keydown",function(e){if(e.ctrlKey||e.altKey||e.metaKey)return;key(e.key,e.shiftKey);if(/^(Arrow|Page| |Home|End)/.test(e.key))e.preventDefault()});
addEventListener("message",function(e){var m=e.data;if(m&&typeof m.cpptKey==="string")key(m.cpptKey,!!m.shift)});
addEventListener("resize",function(){for(var k in frames)fit(frames[k])});
var wheelAt=0;addEventListener("wheel",function(e){var n=Date.now();if(n-wheelAt<400)return;wheelAt=n;go(cur+(e.deltaY>0?1:-1))},{passive:true});
var hide;addEventListener("mousemove",function(){document.body.classList.add("ui");clearTimeout(hide);hide=setTimeout(function(){document.body.classList.remove("ui")},1800)});
document.getElementById("prev").onclick=function(){go(cur-1)};
document.getElementById("next").onclick=function(){go(cur+1)};
document.getElementById("full").onclick=full;
var start=parseInt(location.hash.slice(1),10);go(start>0?start-1:0);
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
	const slides: { title: string; html: string }[] = [];
	const list = deck.slides.map((ref, i) => ({ ref, i })).filter(({ ref }) => !ref.skip);
	for (let k = 0; k < list.length; k++) {
		progress(k, list.length);
		const { ref, i } = list[k];
		let res: any;
		for (let attempt = 0; ; attempt++) {
			const { win, dispose } = await offscreen(projectId, ref.file, deck.size.w, deck.size.h);
			try {
				tell(win, { t: "hf", ...(hfOf(deck, i) ?? {}) });
				res = await ask(win, { t: "html" }, 30000);
				break;
			} catch (e) { if (attempt >= 1) throw e; }
			finally { dispose(); }
		}
		if (res.error) throw new Error(`${i + 1}쪽: ${res.error}`);
		const html = await pack.doc(res.data.html, res.data.base);
		slides.push({ title: ref.title || "", html: withSlideKeys(html) });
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

/** 프레젠테이션 전체 — 숨긴 슬라이드 포함 (PPTX 에는 숨긴 채 들어간다). 읽지 못한 쪽은 건너뛴다 */
export async function webOnlyOf(deck: Deck, read: (file: string) => Promise<string>): Promise<WebOnly[]> {
	const out: WebOnly[] = [];
	await Promise.all(deck.slides.map(async (ref, i) => {
		const html = await read(ref.file).catch(() => "");
		const w = webOnlyIn(html);
		if (w.live || w.motion) out.push({ no: i + 1, title: ref.title || "", ...w });
	}));
	return out.sort((a, b) => a.no - b.no);
}
