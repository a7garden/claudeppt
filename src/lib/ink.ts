// 슬라이드 쇼 중 도구 — 펜 · 형광펜 · 지우개 · 레이저 포인터 · 검은/흰 화면 · 모든 슬라이드 보기 (PowerPoint 쇼 단축키와 같다) (2026.12.01)
//
// 목차
//   ShowTool · Stroke         도구 갈래 · 잉크 한 획(쪽 px 좌표)
//   showKeyAction             쇼에서 누른 키 → 할 일. 쪽 넘기기 키(→ · Space …)는 여기서 다루지 않는다 (Show.tsx)
//   addPoint · eraseAt        획에 점 더하기(너무 가까운 점은 버린다) · 지우개가 닿은 획 지우기
//   strokePath · inkHtml      획 → SVG path · 쇼를 마칠 때 남기기로 한 잉크 → 쪽에 넣을 HTML (그림 상자 하나)
//
// 잉크는 쇼 동안만 앱이 들고 있다. 쇼를 마칠 때 「유지」를 고르면 쪽마다 SVG 그림 하나로 쪽 HTML 에 넣는다 —
// 그림 상자라 편집 화면에서 고르고 옮기고 지울 수 있고, PPTX 로는 다른 SVG 처럼 그림으로 나간다

export type ShowTool = "arrow" | "pen" | "hl" | "eraser" | "laser" | "zoom";
export interface Stroke { tool: "pen" | "hl"; color: string; w: number; pts: [number, number][] }

/** PowerPoint 기본 펜 색 · 굵기 (쪽 px) — 형광펜은 굵고 반투명한 노랑 */
export const PEN = { color: "#e81123", w: 3 };
export const HL = { color: "#ffe600", w: 18, alpha: 0.45 };
export const PEN_COLORS = ["#e81123", "#0078d4", "#107c10", "#000000", "#ffffff", "#ffe600", "#ff8c00", "#8e44ad"];

export type ShowKeyAction =
	| { a: "tool"; tool: ShowTool }
	| { a: "clearInk" }
	| { a: "screen"; v: "black" | "white" }
	| { a: "grid" }
	| { a: "inkVisible" }
	| { a: "hideUi" };

/** 쇼에서 누른 키 → 할 일 (PowerPoint 쇼 단축키). 없으면 null.
 *  Ctrl+P 펜 · Ctrl+I 형광펜 · Ctrl+E 지우개 · Ctrl+L 레이저 포인터 · Ctrl+A 화살표 · E 잉크 모두 지우기
 *  B 또는 . 검은 화면 · W 또는 , 흰 화면 · G 모든 슬라이드 보기 · Ctrl+M 잉크 보이기/숨기기 · Ctrl+H 단추 숨기기 */
export function showKeyAction(e: { key: string; ctrlKey: boolean; metaKey?: boolean; altKey: boolean; shiftKey?: boolean }): ShowKeyAction | null {
	const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
	if (e.altKey) return null;
	if (e.ctrlKey || e.metaKey) {
		const tool: Record<string, ShowTool> = { p: "pen", i: "hl", e: "eraser", l: "laser", a: "arrow" };
		if (tool[k]) return { a: "tool", tool: tool[k] };
		if (k === "m") return { a: "inkVisible" };
		if (k === "h") return { a: "hideUi" };
		return null;
	}
	if (k === "e") return { a: "clearInk" };
	if (k === "b" || k === ".") return { a: "screen", v: "black" };
	if (k === "w" || k === ",") return { a: "screen", v: "white" };
	if (k === "g" || k === "-") return { a: "grid" };
	return null;
}

/** 획에 점을 더한다 — 앞 점과 1.5px 안이면 버린다 (마우스가 쉬는 동안 점이 쌓여 SVG 가 불지 않게) */
export function addPoint(s: Stroke, x: number, y: number) {
	const p = s.pts[s.pts.length - 1];
	if (p && Math.hypot(p[0] - x, p[1] - y) < 1.5) return false;
	s.pts.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
	return true;
}

/** (x, y) 에서 r 안을 지나는 획을 뺀 목록 — PowerPoint 지우개처럼 획을 통째로 지운다. 지운 것이 없으면 같은 배열 */
export function eraseAt(list: Stroke[], x: number, y: number, r = 10): Stroke[] {
	const near = (s: Stroke) => {
		const pad = r + s.w / 2;
		if (s.pts.length === 1) return Math.hypot(s.pts[0][0] - x, s.pts[0][1] - y) <= pad;
		for (let i = 1; i < s.pts.length; i++) if (segDist(s.pts[i - 1], s.pts[i], x, y) <= pad) return true;
		return false;
	};
	const out = list.filter((s) => !near(s));
	return out.length === list.length ? list : out;
}

/** 점 (x, y) 에서 선분 a-b 까지 거리 */
function segDist(a: [number, number], b: [number, number], x: number, y: number) {
	const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
	const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
	return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
}

/** 획 → SVG path d. 점 하나면 짧은 선(끝 모양이 둥글어 점으로 보인다). ox · oy 만큼 옮긴다 */
export function strokePath(s: Stroke, ox = 0, oy = 0) {
	const f = (v: number) => String(Math.round(v * 10) / 10);
	const p = s.pts.map(([x, y]) => [x - ox, y - oy]);
	if (p.length === 1) return `M${f(p[0][0])} ${f(p[0][1])}h0.1`;
	return "M" + p.map(([x, y]) => `${f(x)} ${f(y)}`).join("L");
}

/** 획 하나의 SVG 속성 — 형광펜은 반투명 · 곱하기로 겹쳐 글자를 가리지 않는다 */
export const strokeAttrs = (s: Stroke) =>
	`fill="none" stroke="${s.color}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"${s.tool === "hl" ? ` stroke-opacity="${HL.alpha}"` : ""}`;

/** 쇼를 마치며 남기기로 한 잉크 → 쪽에 넣을 HTML. 획을 모두 감싼 상자 하나(그림)로 — 편집 화면에서 한 번에 고르고 옮긴다. 없으면 null */
export function inkHtml(list: Stroke[]): string | null {
	const pts = list.flatMap((s) => s.pts.map(([x, y]) => [x, y, s.w / 2] as const));
	if (!pts.length) return null;
	const x0 = Math.floor(Math.min(...pts.map((p) => p[0] - p[2]))), y0 = Math.floor(Math.min(...pts.map((p) => p[1] - p[2])));
	const x1 = Math.ceil(Math.max(...pts.map((p) => p[0] + p[2]))), y1 = Math.ceil(Math.max(...pts.map((p) => p[1] + p[2])));
	const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
	const paths = list.map((s) => `<path d="${strokePath(s, x0, y0)}" ${strokeAttrs(s)}/>`).join("");
	return `<div data-ink="" data-name="잉크" style="position:absolute;left:${x0}px;top:${y0}px;width:${w}px;height:${h}px">` +
		`<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;overflow:visible">${paths}</svg></div>`;
}
