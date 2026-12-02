// 띄운 칸이 창 · 감싼 칸 밖으로 나가 잘리면 안으로 당긴다 (2026.12.02)
//
// 2026.12.02 : 대화칸의 「프레젠테이션 전체」 범위 메뉴처럼 단추 옆에 붙여 띄운 칸(absolute)이
//   좁은 칸 · 창 오른쪽 끝을 넘어 반쯤 잘려 보였다. 칸마다 자리를 재는 대신 여기 한 곳에서 모두 본다 —
//   새로 생기는 칸을 지켜보다가(MutationObserver) 그 칸과 크기가 바뀔 때(ResizeObserver) 다시 잰다.
//
// 목차
//   SEL            지켜보는 띄운 칸 (리본 메뉴 · 우클릭 메뉴는 Ribbon.tsx · ContextMenu.tsx 가 따로 창 안에 둔다)
//   clipBox        칸이 보일 수 있는 자리 — 창에서 여백을 뺀 것과, 칸을 자르는 조상 칸(overflow)의 겹친 자리
//   nudge          잘리는 만큼 translate 로 옮긴다. CSS 가 준 translate(가운데 맞춤 -50% 등)에 더한다
//   watchKeepInView 앱이 한 번 켠다 (App.tsx)

const SEL = ".pop, .scope-menu, .st-menu";
/** 창 · 칸 가장자리에서 띄울 여백 (px) */
const GAP = 8;

/** 칸이 보일 수 있는 자리. 칸을 담는 블록(offsetParent)부터 위로 — 그 아래 칸의 overflow 는 absolute 칸을 자르지 않는다 */
function clipBox(el: HTMLElement) {
	let l = GAP, t = GAP, r = innerWidth - GAP, b = innerHeight - GAP;
	for (let p = el.offsetParent as HTMLElement | null; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
		const cs = getComputedStyle(p);
		if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
		const q = p.getBoundingClientRect();
		if (cs.overflowX !== "visible") { l = Math.max(l, q.left + GAP); r = Math.min(r, q.right - GAP); }
		if (cs.overflowY !== "visible") { t = Math.max(t, q.top + GAP); b = Math.min(b, q.bottom - GAP); }
	}
	return { l, t, r, b };
}

/** CSS 가 준 translate 를 x · y 두 값으로 ("none" · "-50%" · "-50% -50%") */
function baseTranslate(el: HTMLElement): [string, string] {
	const v = getComputedStyle(el).translate;
	if (!v || v === "none") return ["0px", "0px"];
	const [x, y = "0px"] = v.split(" ");
	return [x, y];
}

/** 잘리는 만큼 옮긴다. 한쪽이 넘치면 반대로, 칸보다 크면 왼쪽 · 위쪽 머리가 보이게 */
export function nudge(el: HTMLElement) {
	if (!el.isConnected) return;
	el.style.translate = "";
	const r = el.getBoundingClientRect();
	if (!r.width || !r.height) return;
	// 나타나는 효과(@keyframes in 의 translateX)가 도는 중이면 그만큼 빼고 잰다 — 다 나타난 뒤 자리를 맞춘다
	const tr = getComputedStyle(el).transform;
	const m = tr && tr !== "none" ? new DOMMatrixReadOnly(tr) : null;
	const left = r.left - (m?.m41 ?? 0), top = r.top - (m?.m42 ?? 0);
	const box = clipBox(el);
	let dx = 0, dy = 0;
	if (left + r.width > box.r) dx = box.r - (left + r.width);
	if (left + dx < box.l) dx = box.l - left;
	if (top + r.height > box.b) dy = box.b - (top + r.height);
	if (top + dy < box.t) dy = box.t - top;
	if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
	const [x, y] = baseTranslate(el);
	el.style.translate = `calc(${x} + ${Math.round(dx)}px) calc(${y} + ${Math.round(dy)}px)`;
}

/** 앱 전체의 띄운 칸을 지켜본다. 끄는 함수를 돌려준다 */
export function watchKeepInView(root: Node = document.body) {
	const ro = new ResizeObserver((list) => { for (const e of list) nudge(e.target as HTMLElement); });
	const each = (n: Node, f: (el: HTMLElement) => void) => {
		if (!(n instanceof HTMLElement)) return;
		if (n.matches(SEL)) f(n);
		n.querySelectorAll<HTMLElement>(SEL).forEach(f);
	};
	const mo = new MutationObserver((recs) => {
		for (const rec of recs) {
			rec.addedNodes.forEach((n) => each(n, (el) => ro.observe(el)));
			rec.removedNodes.forEach((n) => each(n, (el) => ro.unobserve(el)));
		}
	});
	mo.observe(root, { childList: true, subtree: true });
	each(root, (el) => ro.observe(el));
	// 창 크기가 바뀌면 열려 있는 칸을 다시 잰다
	const resize = () => document.querySelectorAll<HTMLElement>(SEL).forEach(nudge);
	addEventListener("resize", resize);
	return () => { mo.disconnect(); ro.disconnect(); removeEventListener("resize", resize); };
}
