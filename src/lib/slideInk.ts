// 쪽 잉크 — 리본 「그리기」의 펜 · 형광펜으로 쪽에 남기는 획 (2026.12.01).
// 슬라이드 쇼 중의 펜 · 형광펜은 ink.ts 다 (쇼 동안 앱이 들고 있다가 마칠 때 남길지 묻는다).
// 「Claude 의견 표시」(markup.ts · 쪽 위에 겹쳐 Claude 에게 가리키는 표시)와 다르다: 잉크는 쪽 HTML 에 <svg data-ink> 로 들어가 PPTX 까지 간다.
//
// 목차
//   useInk        지금 쓰는 잉크 도구(펜 · 연필 · 형광펜 · 획 지우개 · 점 지우개 · 올가미 · 없음) · 펜마다 색과 두께 · 「잉크를 도형으로」. 펜 설정은 이 PC 에 기억한다
//   thin          너무 촘촘한 점을 걷는다 (끌기 사건이 1px 마다 오면 경로가 쓸데없이 길어진다)
//   smoothPath    점들 → 2차 곡선 경로(d) · 상자. 점 사이 가운데를 지나는 곡선이라 손떨림이 덜 보인다
//   recognize     「잉크를 도형으로」 — 획 하나가 선 · 화살표 · 사각형 · 타원 · 삼각형으로 보이면 그 도형
//   inkPoints     우리가 만든 경로(d) → pptxgenjs 자유형(custGeom) 점. PowerPoint 에서 고칠 수 있는 선으로 나간다
//   splitStroke   점 지우개 — 획의 점들에서 지우개가 지나간 몫을 빼고 남은 토막들 (2026.12.02)
//
// 획은 슬라이드 창(rt.js)이 그리고, 다 그은 점들을 앱에 넘긴다(inkStroke). 다듬기 · 알아보기는 여기서 하고(시험할 수 있게) 결과를 돌려준다(inkPut)
import { create } from "zustand";

// 2026.12.02 : 연필(PowerPoint 「연필」 · 화면은 결이 있는 선) · 점 지우개(획의 지나간 몫만 지워 획을 나눈다)를 더했다
export type InkTool = "pen" | "pencil" | "highlighter" | "eraser" | "pointEraser" | "lasso";
/** 쪽에 남는 잉크의 갈래 — <svg data-ink> 값 */
export type InkKind = "pen" | "pencil" | "highlighter";
export interface Pen { color: string; width: number }
type Pt = [number, number];

/** 펜 두께(쪽 px) — PowerPoint 펜 두께 0.25 · 0.5 · 1 · 2 · 3.5 mm 와 같은 차례 (1mm ≈ 3.8px) */
export const PEN_WIDTHS = [1, 2, 4, 8, 13];
export const HL_WIDTHS = [8, 13, 20, 28];
/** 펜 색 — PowerPoint 펜 갤러리에 흔히 있는 것 · 형광펜 색 */
export const PEN_COLORS = ["#000000", "#ffffff", "#e03131", "#f08c00", "#2f9e44", "#1971c2", "#7048e8", "#868e96"];
export const HL_COLORS = ["#ffeb3b", "#69f0ae", "#40c4ff", "#ff80ab", "#ffab40"];

const KEY = "claudeppt.ink";
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })();

export const useInk = create<{
	tool: InkTool | null; pen: Pen; pencil: Pen; highlighter: Pen; shapes: boolean;
	/** 지우개 단추가 쥘 지우개 — 마지막에 고른 것 (PowerPoint 처럼 단추 위는 그것을 쥐고, ▾ 로 갈래를 고른다) */
	eraser: "eraser" | "pointEraser";
	setTool: (t: InkTool | null) => void; setPen: (k: InkKind, p: Partial<Pen>) => void; setShapes: (on: boolean) => void;
}>()((set, get) => ({
	tool: null,
	pen: saved.pen ?? { color: "#000000", width: 2 },
	pencil: saved.pencil ?? { color: "#495057", width: 2 },
	highlighter: saved.highlighter ?? { color: "#ffeb3b", width: 13 },
	shapes: !!saved.shapes,
	eraser: saved.eraser === "pointEraser" ? "pointEraser" : "eraser",
	setTool: (tool) => {
		if (tool !== "eraser" && tool !== "pointEraser") return set({ tool });
		set({ tool, eraser: tool });
		keep();
	},
	setPen: (k, p) => { set({ [k]: { ...get()[k], ...p } } as any); keep(); },
	setShapes: (shapes) => { set({ shapes }); keep(); },
}));
function keep() {
	const { pen, pencil, highlighter, shapes, eraser } = useInk.getState();
	try { localStorage.setItem(KEY, JSON.stringify({ pen, pencil, highlighter, shapes, eraser })); } catch {}
}

/** 슬라이드 창에 보낼 잉크 상태 — 쪽이 다시 읽혀도(고칠 때마다) 이어서 그리게 창이 뜰 때마다 보낸다 */
export const inkState = () => {
	const s = useInk.getState();
	const kind: InkKind = s.tool === "highlighter" || s.tool === "pencil" ? s.tool : "pen";
	return { tool: s.tool, pen: s[kind], hl: kind === "highlighter", kind };
};

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 앞 점과 min px 보다 가까운 점을 걷는다. 끝점은 늘 남긴다 */
export function thin(pts: Pt[], min = 2): Pt[] {
	if (pts.length < 3) return pts.slice();
	const out: Pt[] = [pts[0]];
	for (let i = 1; i < pts.length - 1; i++) {
		const [px, py] = out[out.length - 1];
		if (Math.hypot(pts[i][0] - px, pts[i][1] - py) >= min) out.push(pts[i]);
	}
	out.push(pts[pts.length - 1]);
	return out;
}

/** 점들 → 경로. 상자는 획 두께 반만큼 넓힌 쪽 좌표, d 는 상자 안 좌표. 점 하나(누르기만)면 짧은 점 하나를 그린다 */
export function smoothPath(raw: Pt[], width: number): { d: string; x: number; y: number; w: number; h: number } {
	const pts = thin(raw);
	const pad = width / 2 + 1;
	const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
	const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
	const w = Math.max(...xs) - Math.min(...xs) + pad * 2, h = Math.max(...ys) - Math.min(...ys) + pad * 2;
	const L = pts.map(([a, b]) => [r1(a - x), r1(b - y)] as Pt);
	let d = `M${L[0][0]} ${L[0][1]}`;
	if (L.length === 1) d += ` L${r1(L[0][0] + 0.1)} ${L[0][1]}`;
	else if (L.length === 2) d += ` L${L[1][0]} ${L[1][1]}`;
	else {
		// 점 i 를 조절점으로, i 와 i+1 의 가운데를 끝점으로 — 꺾인 데 없이 이어진다
		for (let i = 1; i < L.length - 1; i++) d += ` Q${L[i][0]} ${L[i][1]} ${r1((L[i][0] + L[i + 1][0]) / 2)} ${r1((L[i][1] + L[i + 1][1]) / 2)}`;
		d += ` L${L[L.length - 1][0]} ${L[L.length - 1][1]}`;
	}
	return { d, x: r1(x), y: r1(y), w: r1(w), h: r1(h) };
}

/** 알아본 도형 — rt.js makeEl 의 종류 이름 · 쪽 좌표 상자. 선 · 화살표는 시작에서 끝으로의 dx · dy 를 함께 */
export interface Recognized { kind: "line" | "arrow" | "rect" | "ellipse" | "triangle"; r: { x: number; y: number; w: number; h: number; dx?: number; dy?: number } }

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
/** 선분 ab 에서 점 p 까지 */
function segDist(p: Pt, a: Pt, b: Pt) {
	const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy;
	const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L)) : 0;
	return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}
/** Ramer–Douglas–Peucker — 꼭짓점만 남긴다 */
function rdp(p: Pt[], eps: number): Pt[] {
	if (p.length < 3) return p;
	let k = 0, far = 0;
	for (let i = 1; i < p.length - 1; i++) { const d = segDist(p[i], p[0], p[p.length - 1]); if (d > far) { far = d; k = i; } }
	if (far <= eps) return [p[0], p[p.length - 1]];
	return [...rdp(p.slice(0, k + 1), eps).slice(0, -1), ...rdp(p.slice(k), eps)];
}

/** 획 하나 → 도형. 모르겠으면 null (그대로 잉크로 둔다). 너무 작은 획(20px 안)은 알아보지 않는다 — 점 · 글씨 획이 도형으로 바뀌면 곤란하다 */
export function recognize(raw: Pt[]): Recognized | null {
	const p = thin(raw, 3);
	if (p.length < 2) return null;
	const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
	const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
	const diag = Math.hypot(w, h);
	if (diag < 20) return null;
	const len = lengthOf(p), a = p[0], z = p[p.length - 1];
	// 곧은 선 — 끝과 끝의 거리가 그은 길이와 거의 같다
	if (dist(a, z) / len > 0.92) return { kind: "line", r: { x, y, w, h, dx: z[0] - a[0], dy: z[1] - a[1] } };
	// 화살표 — 곧게 그은 뒤 끝에서 촉을 그리고 돌아왔다: 시작에서 가장 먼 점(촉 끝)까지가 곧고, 그 뒤는 짧다
	let tip = 0;
	p.forEach((q, i) => { if (dist(a, q) > dist(a, p[tip])) tip = i; });
	const shaft = p.slice(0, tip + 1), rest = p.slice(tip);
	if (tip > 0 && tip < p.length - 1 && dist(a, p[tip]) / lengthOf(shaft) > 0.9 && lengthOf(rest) < 0.6 * dist(a, p[tip]) && lengthOf(rest) > 0.08 * dist(a, p[tip])) {
		const T = p[tip];
		return { kind: "arrow", r: { x: Math.min(a[0], T[0]), y: Math.min(a[1], T[1]), w: Math.abs(T[0] - a[0]), h: Math.abs(T[1] - a[1]), dx: T[0] - a[0], dy: T[1] - a[1] } };
	}
	// 닫힌 도형 — 끝이 시작 가까이 돌아왔다
	if (dist(a, z) > 0.3 * diag || w < 12 || h < 12) return null;
	const box = { x, y, w, h };
	const ring = [...p.slice(0, -1), a];
	// 꼭짓점 수 — 닫힌 고리를 가장 먼 두 점에서 나눠 각각 줄인다 (한 번에 줄이면 시작점 자리가 꼭짓점으로 남는다)
	let far = 0;
	ring.forEach((q, i) => { if (dist(a, q) > dist(a, ring[far])) far = i; });
	const eps = 0.08 * diag;
	const corners = [...rdp(ring.slice(0, far + 1), eps).slice(0, -1), ...rdp(ring.slice(far), eps).slice(0, -1)];
	// 타원과 얼마나 맞나 — 상자에 내접한 타원의 식 값이 1 근처에 모인다
	const cx = x + w / 2, cy = y + h / 2;
	const vals = p.map(([px, py]) => Math.hypot((px - cx) / (w / 2), (py - cy) / (h / 2)));
	const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
	const dev = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
	if (corners.length === 3) return { kind: "triangle", r: box };
	if (corners.length === 4 && dev > 0.06) return { kind: "rect", r: box };
	if (dev < 0.12) return { kind: "ellipse", r: box };
	if (corners.length === 4) return { kind: "rect", r: box };
	return null;
}

/** 알아본 삼각형 — 꼭짓점이 있는 닫힌 잉크로 (보통 도형의 삼각형은 윤곽선을 그을 수 없다: clip-path 로 깎은 모양이다) */
export function triangleInk(r: Recognized["r"], width: number) {
	const pad = width / 2 + 1, w = r.w + pad * 2, h = r.h + pad * 2;
	return { d: `M${r1(w / 2)} ${r1(pad)} L${r1(w - pad)} ${r1(h - pad)} L${r1(pad)} ${r1(h - pad)} Z`, x: r1(r.x - pad), y: r1(r.y - pad), w: r1(w), h: r1(h) };
}

/** 경로(d: M · Q · L · Z 만) → pptxgenjs 자유형 점 (인치 · 상자 왼쪽 위 기준). sx · sy 는 그린 크기 / viewBox (사용자가 크기를 바꿨으면) */
export function inkPoints(d: string, sx = 1, sy = 1, px = 96) {
	const out: ({ x: number; y: number; moveTo?: boolean } | { x: number; y: number; curve: { type: "quadratic"; x1: number; y1: number } } | { close: true })[] = [];
	const X = (v: string) => (+v * sx) / px, Y = (v: string) => (+v * sy) / px;
	for (const m of d.matchAll(/([MQLZ])([^MQLZ]*)/g)) {
		const n = m[2].trim().split(/[\s,]+/);
		if (m[1] === "Z") out.push({ close: true });
		else if (m[1] === "M") out.push({ x: X(n[0]), y: Y(n[1]), moveTo: true });
		else if (m[1] === "L") out.push({ x: X(n[0]), y: Y(n[1]) });
		else out.push({ x: X(n[2]), y: Y(n[3]), curve: { type: "quadratic", x1: X(n[0]), y1: Y(n[1]) } });
	}
	return out;
}

/** 점 p 가 지우개 길 er(꺾은선 · 점 하나면 그 점)의 r 안에 드는가 */
const touched = (p: Pt, er: Pt[], r: number) => {
	if (er.length === 1) return dist(p, er[0]) <= r;
	for (let i = 1; i < er.length; i++) if (segDist(p, er[i - 1], er[i]) <= r) return true;
	return false;
};
/** 점 지우개 — 획의 점들(쪽 좌표, 2px 안팎 간격)에서 지우개 길 er 의 r 안에 든 점을 빼고 남은 토막을 돌려준다.
 *  닿은 점이 없으면 null (그 획은 그대로 둔다). 점 하나만 남은 토막은 버린다 — 점으로 남으면 지운 자리에 티가 남는다 */
export function splitStroke(pts: Pt[], er: Pt[], r: number): Pt[][] | null {
	if (!pts.length || !er.length) return null;
	const out: Pt[][] = [];
	let run: Pt[] = [], hit = false;
	for (const p of pts) {
		if (!touched(p, er, r)) { run.push(p); continue; }
		hit = true;
		if (run.length > 1) out.push(run);
		run = [];
	}
	if (run.length > 1) out.push(run);
	return hit ? out : null;
}
