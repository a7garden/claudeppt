// 표 스타일 (PowerPoint 「표 디자인 › 표 스타일」) — 스타일마다 칸 자리(머리글 행 · 요약 행 · 줄무늬 · 첫째 · 마지막 열)별 CSS 규칙 (2026.12.01).
// 규칙은 여기 한 곳에만 둔다: 리본 갤러리 미리 보기가 이것으로 그리고, 고르면 rt.js 가 같은 규칙을 표의 칸마다 인라인 서식으로 입힌다.
// 인라인 서식이라 내보내기(rt.js extract → exportPptx)가 지금처럼 칸 채우기 · 테두리 · 글자색을 그대로 PowerPoint 표 칸 서식으로 낸다.
// 표에는 data-tbl-style(스타일 이름) · data-tbl-opts(켠 옵션)를 남긴다 — 옵션을 켜고 끄면 같은 스타일을 다시 입힌다.
//
// 목차
//   TBL_OPTS · DEFAULT_OPTS   옵션 이름 (속성에 쓰는 짧은 이름 — 공유 덱 팀원 편집은 속성 값 32자까지다)
//   TBL_KINDS · TBL_COLORS    스타일 갈래(스타일 없음 · 밝게 · 보통 1 · 보통 2 · 어둡게) × 테마 색
//   tblRules                  스타일 이름 → 칸 자리별 규칙
//   tblCellStyle              (규칙, 옵션, 칸 자리) → 그 칸에 입힐 서식 — rt.js 의 applyTblRules 와 같은 차례로 합친다 (미리 보기 · 시험용)

export type TblOpt = "hdr" | "tot" | "brow" | "fcol" | "lcol" | "bcol";
/** PowerPoint 「표 스타일 옵션」 차례: 머리글 행 · 요약 행 · 줄무늬 행 · 첫째 열 · 마지막 열 · 줄무늬 열 */
export const TBL_OPTS: TblOpt[] = ["hdr", "tot", "brow", "fcol", "lcol", "bcol"];
/** PowerPoint 새 표의 기본 — 머리글 행 · 줄무늬 행 */
export const DEFAULT_OPTS: TblOpt[] = ["hdr", "brow"];

export type TblKind = "none" | "light1" | "medium1" | "medium2" | "dark1";
export const TBL_KINDS: TblKind[] = ["none", "light1", "medium1", "medium2", "dark1"];
/** 테마 색 — theme.css 의 강조 색과 팔레트 */
export const TBL_COLORS = ["accent", "c2", "c3", "c4", "c5", "c6"] as const;
export type TblColor = (typeof TBL_COLORS)[number];

/** 칸 자리별 서식 (CSS 속성 → 값). edgeTop · edgeBottom 은 표 맨 위 · 맨 아래 변 */
export interface TblRules {
	cell?: Record<string, string>;
	body?: Record<string, string>;
	band1?: Record<string, string>;
	band2?: Record<string, string>;
	bandCol?: Record<string, string>;
	first?: Record<string, string>;
	last?: Record<string, string>;
	header?: Record<string, string>;
	total?: Record<string, string>;
	edgeTop?: string;
	edgeBottom?: string;
}

const colorVar = (c: TblColor) => (c === "accent" ? "var(--accent, #2f6fde)" : `var(--${c}, var(--accent, #2f6fde))`);
const PAPER = "var(--paper, #ffffff)";
const INK = "var(--ink, #1a1a1a)";

/** 스타일 이름 「갈래:색」 (예: medium2:accent) → 규칙. 모르는 이름이면 null */
export function tblRules(id: string): TblRules | null {
	const [kind, col = "accent"] = id.split(":") as [TblKind, TblColor];
	if (!TBL_KINDS.includes(kind) || !TBL_COLORS.includes(col)) return null;
	const A = colorVar(col);
	// 테마 색을 흰색 · 검정과 섞은 옅은 · 짙은 칸 — 내보낼 때 rt.js 가 1px 캔버스로 실제 색을 읽는다
	const tint = (p: number) => `color-mix(in srgb, ${A} ${p}%, #ffffff)`;
	const shade = (p: number) => `color-mix(in srgb, ${A} ${p}%, #000000)`;
	const line = (w: number, c: string) => `${w}px solid ${c}`;
	switch (kind) {
		// 스타일 없음, 표 눈금 — 채우기 없이 가는 검은 눈금
		case "none": return { cell: { border: line(1, INK), color: INK } };
		// 밝게 스타일 1 — 채우기 없이 위 · 아래 변과 머리글 아래만 테마 색. 줄무늬는 아주 옅게
		case "light1": return {
			cell: { border: "none", color: INK },
			band1: { background: tint(16) },
			bandCol: { background: tint(16) },
			header: { "font-weight": "700", "border-bottom": line(1.5, A) },
			total: { "font-weight": "700", "border-top": line(1.5, A) },
			first: { "font-weight": "700" }, last: { "font-weight": "700" },
			edgeTop: line(1.5, A), edgeBottom: line(1.5, A),
		};
		// 보통 스타일 1 — 테마 색 눈금 · 머리글 칠 · 옅은 줄무늬
		case "medium1": return {
			cell: { border: line(1, A), color: INK, background: PAPER },
			band1: { background: tint(22) },
			bandCol: { background: tint(22) },
			header: { background: A, color: PAPER, "font-weight": "700" },
			total: { "font-weight": "700", "border-top": `3px double ${A}` },
			first: { "font-weight": "700" }, last: { "font-weight": "700" },
		};
		// 보통 스타일 2 — PowerPoint 새 표의 기본. 흰 눈금 · 머리글 칠 · 두 단계 줄무늬
		case "medium2": return {
			cell: { border: line(1, PAPER), color: INK },
			body: { background: tint(22) },
			band1: { background: tint(40) },
			band2: { background: tint(22) },
			bandCol: { background: tint(40) },
			header: { background: A, color: PAPER, "font-weight": "700" },
			total: { background: A, color: PAPER, "font-weight": "700", "border-top": `3px double ${PAPER}` },
			first: { background: A, color: PAPER, "font-weight": "700" },
			last: { background: A, color: PAPER, "font-weight": "700" },
		};
		// 어둡게 스타일 1 — 짙은 칸에 흰 글자
		case "dark1": return {
			cell: { border: "none", color: PAPER, background: A },
			band1: { background: shade(82) },
			bandCol: { background: shade(82) },
			header: { background: shade(55), "font-weight": "700", "border-bottom": line(2, PAPER) },
			total: { background: shade(55), "font-weight": "700", "border-top": line(2, PAPER) },
			first: { background: shade(65), "font-weight": "700" },
			last: { background: shade(65), "font-weight": "700" },
		};
	}
}

/** 칸 하나의 자리 — 행 · 열 시작과 끝(포함), 표의 행 · 열 수 */
export interface CellAt { r: number; c: number; r2: number; c2: number; rows: number; cols: number }

/** 그 칸에 입힐 서식 — 칸 → 몸(줄무늬) → 첫째 · 마지막 열 → 머리글 · 요약 행 차례로 덮는다 (PowerPoint 표 스타일의 겹침 차례와 같다) */
export function tblCellStyle(rules: TblRules, opts: Iterable<TblOpt>, at: CellAt): Record<string, string> {
	const o = new Set(opts);
	const head = o.has("hdr") && at.r === 0;
	const total = o.has("tot") && at.r2 === at.rows - 1 && !head;
	const out: Record<string, string> = { ...rules.cell };
	if (!head && !total) {
		const bi = at.r - (o.has("hdr") ? 1 : 0);
		const ci = at.c - (o.has("fcol") ? 1 : 0);
		Object.assign(out, o.has("brow") ? (bi % 2 === 0 ? rules.band1 : rules.band2 ?? rules.body) : rules.body);
		if (o.has("bcol") && ci % 2 === 0) Object.assign(out, rules.bandCol);
	}
	if (o.has("fcol") && at.c === 0) Object.assign(out, rules.first);
	if (o.has("lcol") && at.c2 === at.cols - 1) Object.assign(out, rules.last);
	if (head) Object.assign(out, rules.header);
	if (total) Object.assign(out, rules.total);
	if (at.r === 0 && rules.edgeTop) out["border-top"] = rules.edgeTop;
	if (at.r2 === at.rows - 1 && rules.edgeBottom) out["border-bottom"] = rules.edgeBottom;
	return out;
}

/** 표 스타일이 입히고 지우는 속성 — 다시 입힐 때 이것만 걷는다 (칸 여백 · 맞춤 · 글꼴 크기 같은 손 서식은 남긴다) */
export const TBL_MANAGED = ["background", "background-color", "color", "font-weight", "border", "border-top", "border-right", "border-bottom", "border-left"];

/** 셀 여백 (PowerPoint 「셀 여백」) — 위 · 오른쪽 · 아래 · 왼쪽 px. 기본은 위아래 0.13cm · 좌우 0.25cm */
export const CM = 96 / 2.54;
export const TBL_PADS = {
	normal: [0.13, 0.25, 0.13, 0.25].map((v) => Math.round(v * CM * 10) / 10),
	none: [0, 0, 0, 0],
	narrow: [0.13, 0.13, 0.13, 0.13].map((v) => Math.round(v * CM * 10) / 10),
	wide: [0.38, 0.38, 0.38, 0.38].map((v) => Math.round(v * CM * 10) / 10),
} as const;
export type TblPad = keyof typeof TBL_PADS;

/** 텍스트 방향 (PowerPoint 「텍스트 방향」) → 칸 CSS · PPTX tcPr vert 값 */
export const TBL_DIRS = {
	horz: { css: { "writing-mode": "", "text-orientation": "" }, vert: null },
	vert: { css: { "writing-mode": "vertical-rl", "text-orientation": "sideways" }, vert: "vert" },
	vert270: { css: { "writing-mode": "sideways-lr", "text-orientation": "" }, vert: "vert270" },
	stack: { css: { "writing-mode": "vertical-rl", "text-orientation": "upright" }, vert: "wordArtVert" },
} as const;
export type TblDir = keyof typeof TBL_DIRS;

/** 슬라이드 창이 알리는 표 서식 (rt.js tblInfo) — cell 은 지금 칸(글을 고친 칸)이 있을 때만 */
export interface TblInfo {
	style: string | null;
	opts: string[];
	shadow: boolean;
	w: number;
	h: number;
	scope: "cell" | "row" | "col" | "table";
	/** 들고 있는 테두리 그리기 도구 — 표 그리기 · 지우개 (rt.js tdraw · 2026.12.02) */
	draw?: "draw" | "erase" | null;
	cell: { dir: TblDir; align: string; valign: string; pad: number[]; rowH: number; colW: number; merged: boolean } | null;
}
