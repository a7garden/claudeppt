// 슬라이드 iframe(런타임 rt.js)과 주고받는 말. 슬라이드는 deck:// 의 다른 출처라 postMessage 로만 닿는다.
import { deckUrl } from "./api";

/** 슬라이드 iframe 의 sandbox: 스크립트만 허락하고 출처는 이름 없는 것으로. 앱 창의 쪽 · 화면 밖 쪽(내보내기 · 썸네일) 모두 같다 (Workspace.tsx SlideFrame) */
export const SLIDE_SANDBOX = "allow-scripts";

type Msg = { __deck: 1; t: string; req?: string; [k: string]: any };
const waiting = new Map<string, (m: Msg) => void>();
const kept = new Map<string, unknown>();
const subs = new Set<(m: Msg, src: MessageEventSource | null) => void>();

window.addEventListener("message", (e) => {
	const m = e.data as Msg;
	if (!m || !m.__deck) return;
	// 이 창이 띄운 슬라이드 창에서 온 말만. 슬라이드 안 라이브 요소(live/ · 스크립트가 돈다)의 창은 부모가 슬라이드 창이라 여기서 걸러진다 —
	// 그 창이 슬라이드 런타임 흉내를 내 편집 · 메뉴 말을 보내지 못하게 (2026.12.02)
	const src = e.source as Window | null;
	if (src && src !== window && src.parent !== window) return;
	if (m.t === "menu") return refire(m, e.source);
	if (m.t === "down") return outside();
	// 고친 요소의 길을 다시 뜬 쪽에 넘긴다 (rt.js keep). 슬라이드는 sandbox 라 sessionStorage 를 못 쓴다
	if (m.t === "keep") return void kept.set(m.key, m.k);
	if (m.t === "keepAsk") {
		const k = kept.get(m.key) ?? null;
		kept.delete(m.key);
		return void (e.source as Window | null)?.postMessage({ __deck: 1, t: "keepIs", k }, "*");
	}
	if (m.req && waiting.has(m.req)) {
		waiting.get(m.req)!(m);
		waiting.delete(m.req);
		return;
	}
	for (const f of subs) f(m, e.source);
});

/** 슬라이드 창 안을 눌렀다 — 앱 창의 「바깥을 누르면 닫는다」 처리기들(드롭다운 · 리본 메뉴 · 제목 줄 판)이 받도록 mousedown · pointerdown 을 쏜다.
 *  문서 뿌리(html)에 쏜다: 어느 판 안도 아니라 contains 가 거짓이 되고, React 뿌리(#root) 밑을 지나지 않아 무대 · 쪽 목록의 누름 처리는 돌지 않는다.
 *  window 에 쏘면 처리기들의 Node.contains(window) 가 TypeError 로 멈춘다 */
function outside() {
	const at = document.documentElement;
	at.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
	at.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
}

/** 슬라이드 창 안의 우클릭을 그 iframe 에 다시 쏜다 — 앱의 onContextMenu 들이 보통 우클릭처럼 받는다.
 *  창이 잰 자리(1:1 슬라이드 픽셀)와 그 자리 요소는 사건의 __deck 에 붙인다. iframe 은 transform 으로 줄여 그리므로 배율을 곱한다 */
function refire(m: Msg, src: MessageEventSource | null) {
	for (const f of document.querySelectorAll("iframe")) {
		if (f.contentWindow !== src) continue;
		const r = f.getBoundingClientRect();
		const k = r.width / (f.offsetWidth || r.width);
		// 무대 창은 쪽 둘레에 작업 영역을 두어 창 기준(cx · cy)과 쪽 기준(x · y) 자리가 다르다 (rt.js setBleed)
		const cx = typeof m.cx === "number" ? m.cx : m.x, cy = typeof m.cy === "number" ? m.cy : m.y;
		const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: r.left + cx * k, clientY: r.top + cy * k });
		(ev as MouseEvent & { __deck?: Msg }).__deck = m;
		f.dispatchEvent(ev);
		return;
	}
}

export const onFrame = (f: (m: Msg, src: MessageEventSource | null) => void) => {
	subs.add(f);
	return () => void subs.delete(f);
};

export const tell = (win: Window | null | undefined, msg: Record<string, unknown>) => win?.postMessage({ __deck: 1, ...msg }, "*");

export function ask<T = Msg>(win: Window, msg: Record<string, unknown>, ms = 20000): Promise<T> {
	const req = Math.random().toString(36).slice(2);
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => { waiting.delete(req); reject(new Error("슬라이드가 응답하지 않습니다")); }, ms);
		waiting.set(req, (m) => { clearTimeout(timer); resolve(m as T); });
		win.postMessage({ __deck: 1, ...msg, req }, "*");
	});
}

/** 쪽 파일 → 그 쪽 뒤에 깔 마스터 · 레이아웃 층 HTML (store 가 단다 · layer.ts). 화면 밖 창이 준비되면 보낸다 */
let layerSource: ((file: string) => Promise<string>) | null = null;
export const setLayerSource = (f: (file: string) => Promise<string>) => { layerSource = f; };

/** 화면 밖에 1:1 크기 iframe 을 띄워 런타임이 준비되면 넘긴다. 내보내기 · 썸네일 굽기 · 판 비교에 쓴다. rev 를 주면 그 판의 쪽이다. */
export function offscreen(id: string, file: string, w: number, h: number, rev?: string): Promise<{ win: Window; dispose: () => void }> {
	return new Promise((resolve, reject) => {
		const f = document.createElement("iframe");
		f.style.cssText = `position:fixed;left:-${w + 200}px;top:0;width:${w}px;height:${h}px;border:0;visibility:hidden;pointer-events:none`;
		const dispose = () => { off(); f.remove(); };
		const timer = setTimeout(() => { dispose(); reject(new Error(`${file} 을 열지 못했다`)); }, 20000);
		const off = onFrame((m, src) => {
			if (m.t === "ready" && src === f.contentWindow) {
				clearTimeout(timer);
				off();
				const win = f.contentWindow!;
				// 마스터 · 레이아웃 층을 깔고(그림까지 읽힌 뒤) 넘긴다 — 쪽 그림 · 인쇄 · PDF 에 층이 보여야 한다 (layer.ts · 2026.12.02)
				void (layerSource?.(file) ?? Promise.resolve("")).catch(() => "")
					.then((html) => (html ? ask(win, { t: "layer", html }, 8000).catch(() => {}) : undefined))
					.then(() => resolve({ win, dispose: () => f.remove() }));
			}
		});
		f.setAttribute("sandbox", SLIDE_SANDBOX);
		f.src = deckUrl(id, file, rev) + "?x=" + Date.now();
		document.body.appendChild(f);
	});
}
