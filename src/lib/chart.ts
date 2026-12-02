// 차트 (PowerPoint 「삽입 › 차트」) — 2026.12.01
//
// 쪽 HTML 에는 차트 상자 하나에 data-chart 속성(JSON)만 둔다:
//   <div data-chart='{"type":"col","title":"매출","legend":true,"cats":["1분기","2분기"],"series":[{"name":"2025","values":[4.3,2.5]}]}' style="position:absolute;…"></div>
// 그림(SVG)은 슬라이드 런타임(rt.js drawChart)이 그 값으로 그린다 — HTML 에 그림을 함께 두면 Claude 가 값만 고쳤을 때 그림과 어긋난다.
// 내보낼 때는 같은 값으로 PowerPoint 차트(pptxgenjs addChart)를 만든다 — 그림이 아니라 PowerPoint 에서 값을 고칠 수 있는 차트다.
//
// 목차
//   ChartSpec · CHART_TYPES   차트 꼴 (세로 막대 · 가로 막대 · 꺾은선 · 원형 · 영역 · 도넛형 · 분산형) 과 서식(누적 · 콤보 · 범례 · 레이블 · 눈금선 · 축 제목 · 색)
//   chartOf                   data-chart 글 → 차트. 모자란 값은 메우고, 읽을 수 없으면 null
//   compactChart              쓸 때는 기본값을 뺀다 — HTML 이 짧고 Claude 가 읽기 쉽다 (옛 차트와 같은 꼴로 남는다)
//   sampleChart               새 차트의 예제 값 (PowerPoint 가 넣는 것과 같은 꼴)
//   CHART_STYLES · styleOf    차트 스타일 갤러리 — 배경 · 눈금선 · 레이블 · 막대 간격 · 테두리를 한 번에 (PowerPoint 「차트 스타일」)
//   trendFit · errSizes       추세선 식 · 오차 막대 크기 — PowerPoint 와 같은 셈 (rt.js 가 같은 셈을 따로 들고 그린다)
//   chartPptx                 차트 + 쪽에서 잰 모양(글꼴 · 색) → pptxgenjs addChart 의 종류 · 값 · 설정 (콤보는 여러 갈래)
//   chartXml                  pptxgenjs 가 쓰지 못하는 것(추세선 · 오차 막대 · c:style)을 다 쓴 차트 XML 에 넣는다
// 그리는 쪽(rt.js)은 같은 꼴을 따로 읽는다 — 한쪽을 고치면 다른 쪽도
//
// 2026.12.01 : 차트 서식을 더했다 — 누적 · 100% 누적(세로 · 가로 막대 · 영역) · 콤보(마지막 계열을 보조 축 꺾은선으로) · 도넛형 · 분산형,
//              범례 위치 · 데이터 레이블 위치 · 눈금선 · 축 제목 · 색 변경(테마 · 단색 · 회색) · 계열 색. 새 값은 모두 빠지면 예전 차트와 같다
// 2026.12.02 : 축 최소값 · 최대값 · 주 단위 · 차트 스타일 · 추세선 · 오차 막대를 더했다. 이것도 빠지면 예전 차트와 같다

export type ChartType = "col" | "bar" | "line" | "pie" | "area" | "doughnut" | "scatter";
export const CHART_TYPES: ChartType[] = ["col", "bar", "line", "pie", "area", "doughnut", "scatter"];
export type ChartStack = "none" | "stacked" | "percent";
export type LegendPos = "b" | "t" | "r" | "l";
export type LabelPos = "auto" | "out" | "in" | "ctr";
export type ChartPalette = "theme" | "mono" | "gray";
/** 추세선 — PowerPoint 「추세선 옵션」의 종류. 다항식은 2차, 이동 평균은 2구간 (PowerPoint 기본) */
export type TrendType = "none" | "linear" | "exp" | "log" | "poly" | "power" | "movingAvg";
export const TREND_TYPES: Exclude<TrendType, "none">[] = ["linear", "exp", "log", "poly", "power", "movingAvg"];
/** 오차 막대 — PowerPoint 「오차량」 (표준 오차 · 백분율 · 표준 편차 · 고정값) */
export type ErrType = "none" | "stdErr" | "percent" | "stdDev" | "fixed";
export const ERR_TYPES: Exclude<ErrType, "none">[] = ["stdErr", "percent", "stdDev", "fixed"];
/** 오차량을 비워 두면 — PowerPoint 「차트 요소 추가 › 오차 막대」 의 값 (백분율 5% · 표준 편차 1) */
export const ERR_DEFAULT: Record<Exclude<ErrType, "none">, number> = { stdErr: 0, percent: 5, stdDev: 1, fixed: 1 };
/** 차트 영역 배경 — 없음 · 옅은 테마 바탕(--soft) · 어두운 바탕(글자 색 --ink 를 바탕으로, 글은 흰색) */
export type ChartBg = "none" | "soft" | "dark";
export interface ChartSeries { name: string; values: number[] }
/** labels — 데이터 레이블. 원형 · 도넛형은 첫 계열만 그린다. 분산형의 cats 는 X 값(숫자)이다.
 *  stack 은 세로 · 가로 막대 · 영역만 · combo 는 세로 막대에서 계열이 둘 이상일 때 마지막 계열을 보조 축 꺾은선으로.
 *  colors 는 계열(원형은 조각)마다 직접 고른 색 — null 이면 palette 를 따른다.
 *  valMin · valMax · valUnit 은 세로(값) 축의 최소값 · 최대값 · 주 단위 — null 이면 자동. 콤보는 주 축만 · 원형 · 100% 누적에는 없다.
 *  style 은 마지막에 고른 차트 스타일 번호(1 이 기본), gap 은 막대 간격 너비(%, null 이면 기본), bg · border 는 차트 영역 배경 · 테두리.
 *  trend 는 추세선 종류, trendSer 는 그 계열 번호(-1 이면 모든 계열) · err 는 모든 계열의 오차 막대, errVal 은 오차량(null 이면 ERR_DEFAULT) */
export interface ChartSpec {
	type: ChartType; title: string; legend: boolean; labels: boolean; cats: string[]; series: ChartSeries[];
	stack: ChartStack; combo: boolean; legendPos: LegendPos; labelPos: LabelPos; grid: boolean; catTitle: string; valTitle: string;
	palette: ChartPalette; colors: (string | null)[];
	valMin: number | null; valMax: number | null; valUnit: number | null;
	style: number; gap: number | null; bg: ChartBg; border: boolean;
	trend: TrendType; trendSer: number; err: ErrType; errVal: number | null;
}

/** 너무 큰 차트는 받지 않는다 — 속성 하나에 든 JSON 이라 쪽 파일 · 협업 메시지가 커진다 */
const MAX_CATS = 50, MAX_SERIES = 12;
export const canStack = (t: ChartType) => t === "col" || t === "bar" || t === "area";
export const isRound = (t: ChartType) => t === "pie" || t === "doughnut";
/** 값 축 최소 · 최대 · 단위를 쓰는 차트 — 100% 누적은 PowerPoint 가 0~1 로 재어 화면 % 와 단위가 달라 뺀다 */
export const canAxis = (s: Pick<ChartSpec, "type" | "stack">) => !isRound(s.type) && s.stack !== "percent";
/** 추세선 — PowerPoint 는 누적 · 원형에 추세선을 넣지 못한다 */
export const canTrend = (s: Pick<ChartSpec, "type" | "stack">) => !isRound(s.type) && s.stack === "none";
/** 오차 막대 — 원형에는 없고, 100% 누적은 웹 % 와 PowerPoint 0~1 의 단위가 달라 뺀다 */
export const canErr = (s: Pick<ChartSpec, "type" | "stack">) => !isRound(s.type) && s.stack !== "percent";
const HEX = /^#?[0-9a-f]{6}$/i;
const numOr = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 차트 스타일 — PowerPoint 「차트 디자인 › 차트 스타일」 처럼 서식 몇 가지를 한 벌로. 고르면 그 칸들을 바꾸고 번호를 남긴다.
 *  cstyle 은 PPTX 의 c:style (1~48, 6행이 어두운 바탕) — 실제 모양은 함께 쓰는 서식이 정한다
 *  2026.12.02 : 일곱 벌. PowerPoint 의 세로 막대형 스타일 1 · 2 · 3 · 5 · 6 · 7 · 8 을 본떴다 (그림자 · 그라데이션은 웹과 PPTX 가 같게 그려지지 않아 뺐다) */
export interface ChartStyle { grid: boolean; labels: boolean; gap: number | null; bg: ChartBg; border: boolean; cstyle: number }
export const CHART_STYLES: ChartStyle[] = [
	{ grid: true, labels: false, gap: null, bg: "none", border: false, cstyle: 2 },
	{ grid: false, labels: true, gap: 50, bg: "none", border: false, cstyle: 2 },
	{ grid: true, labels: false, gap: 80, bg: "soft", border: false, cstyle: 2 },
	{ grid: false, labels: true, gap: 30, bg: "none", border: true, cstyle: 2 },
	{ grid: true, labels: false, gap: null, bg: "soft", border: true, cstyle: 2 },
	{ grid: true, labels: false, gap: 80, bg: "dark", border: false, cstyle: 42 },
	{ grid: false, labels: true, gap: 50, bg: "dark", border: false, cstyle: 42 },
];
/** 스타일 n(1부터)을 입히면 바뀔 칸들 */
export function styleOf(n: number): Partial<ChartSpec> {
	const s = CHART_STYLES[n - 1] || CHART_STYLES[0];
	return { style: CHART_STYLES.indexOf(s) + 1, grid: s.grid, labels: s.labels, labelPos: "auto", gap: s.gap, bg: s.bg, border: s.border };
}

/** 추세선 식 — PowerPoint 와 같게 항목 축은 x = 1, 2, 3 …, 분산형은 X 값으로 최소 제곱 맞춤. 맞출 수 없으면 null
 *  (지수 · 거듭제곱은 y > 0, 로그 · 거듭제곱은 x > 0 이어야 한다 — PowerPoint 도 그때는 추세선을 그리지 않는다).
 *  이동 평균은 식이 아니라 점 목록(앞 2구간 평균)으로 돌려준다 */
export function trendFit(xs: number[], ys: number[], type: TrendType): { f: (x: number) => number } | { pts: [number, number][] } | null {
	const n = Math.min(xs.length, ys.length);
	if (type === "none" || n < 2) return null;
	if (type === "movingAvg") return { pts: xs.slice(1, n).map((x, i) => [x, (ys[i] + ys[i + 1]) / 2] as [number, number]) };
	const line = (X: number[], Y: number[]) => {
		const mx = X.reduce((a, b) => a + b, 0) / n, my = Y.reduce((a, b) => a + b, 0) / n;
		const sxx = X.reduce((a, x) => a + (x - mx) ** 2, 0), sxy = X.reduce((a, x, i) => a + (x - mx) * (Y[i] - my), 0);
		if (!sxx) return null;
		const b = sxy / sxx;
		return { a: my - b * mx, b };
	};
	const X = xs.slice(0, n), Y = ys.slice(0, n);
	if (type === "linear") { const l = line(X, Y); return l && { f: (x) => l.a + l.b * x }; }
	if (type === "exp") { if (Y.some((y) => y <= 0)) return null; const l = line(X, Y.map(Math.log)); return l && { f: (x) => Math.exp(l.a + l.b * x) }; }
	if (type === "log") { if (X.some((x) => x <= 0)) return null; const l = line(X.map(Math.log), Y); return l && { f: (x) => l.a + l.b * Math.log(x) }; }
	if (type === "power") { if (X.some((x) => x <= 0) || Y.some((y) => y <= 0)) return null; const l = line(X.map(Math.log), Y.map(Math.log)); return l && { f: (x) => Math.exp(l.a) * x ** l.b }; }
	// 2차 다항식 — 정규 방정식 3×3 을 크라메르 공식으로
	if (n < 3) return null;
	const S = (p: number) => X.reduce((a, x) => a + x ** p, 0), T = (p: number) => X.reduce((a, x, i) => a + x ** p * Y[i], 0);
	const m = [[n, S(1), S(2)], [S(1), S(2), S(3)], [S(2), S(3), S(4)]], r = [T(0), T(1), T(2)];
	const det = (q: number[][]) => q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]);
	const d = det(m);
	if (Math.abs(d) < 1e-12) return null;
	const [c0, c1, c2] = [0, 1, 2].map((j) => det(m.map((row, i) => row.map((v, k) => (k === j ? r[i] : v)))) / d);
	return { f: (x) => c0 + c1 * x + c2 * x * x };
}

/** 오차 막대 — 점마다 (가운데, 크기). 가운데는 보통 그 점의 값이고, 표준 편차만 계열 평균이다 (PowerPoint 가 그렇게 그린다).
 *  표준 오차는 표본 표준 편차 / √n, 표준 편차는 표본 표준 편차 × 배수 — 계열마다 센다.
 *  2026.12.02 : 값 1 · 2 · 3 · 10 계열을 PowerPoint 로 그려 맞췄다 (표준 오차 ±2.04 가 점마다 · 표준 편차 ±4.08 이 평균 4 에) */
export function errSizes(ys: number[], type: ErrType, val: number | null): { at: number | null; size: number[] } | null {
	const n = ys.length;
	if (type === "none" || !n) return null;
	const v = val ?? ERR_DEFAULT[type];
	if (type === "percent") return { at: null, size: ys.map((y) => (Math.abs(y) * v) / 100) };
	if (type === "fixed") return { at: null, size: ys.map(() => Math.abs(v)) };
	if (n < 2) return { at: null, size: ys.map(() => 0) };
	const mean = ys.reduce((a, b) => a + b, 0) / n;
	const sd = Math.sqrt(ys.reduce((a, y) => a + (y - mean) ** 2, 0) / (n - 1));
	if (type === "stdErr") return { at: null, size: ys.map(() => sd / Math.sqrt(n)) };
	return { at: mean, size: ys.map(() => sd * Math.abs(v)) };
}

export function chartOf(raw: string | null | undefined): ChartSpec | null {
	if (!raw) return null;
	let j: any;
	try { j = JSON.parse(raw); } catch { return null; }
	if (!j || typeof j !== "object") return null;
	const cats = Array.isArray(j.cats) ? j.cats.slice(0, MAX_CATS).map((c: unknown) => String(c ?? "")) : [];
	const series: ChartSeries[] = (Array.isArray(j.series) ? j.series : []).slice(0, MAX_SERIES)
		.filter((s: any) => s && typeof s === "object")
		.map((s: any, i: number) => ({
			name: String(s.name ?? `계열 ${i + 1}`),
			// 항목 수에 맞춘다 — 빈 칸 · 글은 0 (PowerPoint 도 빈 칸을 0 으로 그린다)
			values: cats.map((_: string, k: number) => { const v = Number(Array.isArray(s.values) ? s.values[k] : 0); return Number.isFinite(v) ? v : 0; }),
		}));
	if (!cats.length || !series.length) return null;
	const type: ChartType = CHART_TYPES.includes(j.type) ? j.type : "col";
	const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
	return {
		type,
		title: typeof j.title === "string" ? j.title : "",
		legend: j.legend !== false,
		labels: j.labels === true,
		cats, series,
		stack: canStack(type) ? pick(j.stack, ["none", "stacked", "percent"] as const, "none") : "none",
		combo: type === "col" && series.length > 1 && j.combo === true,
		legendPos: pick(j.legendPos, ["b", "t", "r", "l"] as const, "b"),
		labelPos: pick(j.labelPos, ["auto", "out", "in", "ctr"] as const, "auto"),
		grid: j.grid !== false,
		catTitle: typeof j.catTitle === "string" ? j.catTitle : "",
		valTitle: typeof j.valTitle === "string" ? j.valTitle : "",
		palette: pick(j.palette, ["theme", "mono", "gray"] as const, "theme"),
		colors: Array.isArray(j.colors) ? j.colors.slice(0, MAX_CATS).map((c: unknown) => (typeof c === "string" && HEX.test(c) ? (c.startsWith("#") ? c : "#" + c).toLowerCase() : null)) : [],
		// 최소가 최대보다 크면 최대를 버린다 (PowerPoint 도 그 둘을 함께 둘 수 없다) · 단위는 0 보다 커야
		valMin: numOr(j.valMin), valMax: numOr(j.valMax) !== null && (numOr(j.valMin) === null || j.valMin < j.valMax) ? j.valMax : null,
		valUnit: numOr(j.valUnit) !== null && j.valUnit > 0 ? j.valUnit : null,
		style: Number.isInteger(j.style) && j.style >= 1 && j.style <= CHART_STYLES.length ? j.style : 1,
		gap: Number.isInteger(j.gap) && j.gap >= 0 && j.gap <= 500 ? j.gap : null,
		bg: pick(j.bg, ["none", "soft", "dark"] as const, "none"),
		border: j.border === true,
		trend: pick(j.trend, ["none", ...TREND_TYPES] as const, "none"),
		trendSer: Number.isInteger(j.trendSer) && j.trendSer >= 0 && j.trendSer < series.length ? j.trendSer : -1,
		err: pick(j.err, ["none", ...ERR_TYPES] as const, "none"),
		errVal: numOr(j.errVal) !== null && j.errVal > 0 ? j.errVal : null,
	};
}

/** 쪽에 쓸 꼴 — 기본값인 칸은 뺀다 (옛 차트 · Claude 가 쓴 차트와 같은 꼴로 남는다) */
export function compactChart(s: ChartSpec): Record<string, unknown> {
	const o: Record<string, unknown> = { type: s.type, title: s.title, legend: s.legend, labels: s.labels, cats: s.cats, series: s.series };
	if (s.stack !== "none" && canStack(s.type)) o.stack = s.stack;
	if (s.combo && s.type === "col") o.combo = true;
	if (s.legendPos !== "b") o.legendPos = s.legendPos;
	if (s.labelPos !== "auto") o.labelPos = s.labelPos;
	if (!s.grid) o.grid = false;
	if (s.catTitle) o.catTitle = s.catTitle;
	if (s.valTitle) o.valTitle = s.valTitle;
	if (s.palette !== "theme") o.palette = s.palette;
	if (s.colors.some(Boolean)) o.colors = s.colors;
	// 그 차트에 쓸 수 없는 값은 남기지 않는다 — 원형 · 누적으로 바꾸면 PowerPoint 도 축 범위 · 추세선 · 오차 막대를 걷는다
	if (canAxis(s)) { if (s.valMin !== null) o.valMin = s.valMin; if (s.valMax !== null) o.valMax = s.valMax; if (s.valUnit !== null) o.valUnit = s.valUnit; }
	if (s.style !== 1) o.style = s.style;
	if (s.gap !== null) o.gap = s.gap;
	if (s.bg !== "none") o.bg = s.bg;
	if (s.border) o.border = true;
	if (s.trend !== "none" && canTrend(s)) { o.trend = s.trend; if (s.trendSer >= 0) o.trendSer = s.trendSer; }
	if (s.err !== "none" && canErr(s)) { o.err = s.err; if (s.errVal !== null) o.errVal = s.errVal; }
	return o;
}

/** 새 차트 — 항목 넷 · 계열 셋 (원형 · 도넛형은 첫 계열만 쓴다 · 분산형은 X 값). 이름은 PowerPoint 한국어판의 예제와 같다 */
export function sampleChart(type: ChartType): ChartSpec {
	const base = {
		stack: "none" as const, combo: false, legendPos: "b" as const, labelPos: "auto" as const, grid: true, catTitle: "", valTitle: "", palette: "theme" as const, colors: [],
		valMin: null, valMax: null, valUnit: null, style: 1, gap: null, bg: "none" as const, border: false, trend: "none" as const, trendSer: -1, err: "none" as const, errVal: null,
	};
	if (type === "scatter") return { ...base, type, title: "", legend: true, labels: false, cats: ["0.7", "1.8", "2.6", "3.5"], series: [{ name: "Y 값", values: [2.7, 3.2, 0.8, 2.4] }] };
	return {
		...base, type, title: "", legend: true, labels: false,
		cats: ["항목 1", "항목 2", "항목 3", "항목 4"],
		series: isRound(type)
			? [{ name: "판매", values: [8.2, 3.2, 1.4, 1.2] }]
			: [{ name: "계열 1", values: [4.3, 2.5, 3.5, 4.5] }, { name: "계열 2", values: [2.4, 4.4, 1.8, 2.8] }, { name: "계열 3", values: [2, 2, 3, 5] }],
	};
}

/** 쪽에서 잰 차트의 모양 — rt.js 가 테마 색 · 글꼴로 그린 그대로. colors 는 계열(원형은 조각) 차례의 색 (색 변경 · 계열 색을 풀어 둔 것).
 *  bg · edge 는 차트 영역 배경 · 테두리 색(없으면 빈 글) — 어두운 바탕이면 ink · line 도 rt.js 가 밝은 색으로 바꿔 넘긴다 */
export interface ChartLook { colors: string[]; font: string; ink: string; line: string; size: number; bg?: string; edge?: string }

const PPTX_TYPE: Record<ChartType, "bar" | "line" | "pie" | "area" | "doughnut" | "scatter"> = { col: "bar", bar: "bar", line: "line", pie: "pie", area: "area", doughnut: "doughnut", scatter: "scatter" };
const hex = (c: string) => c.replace(/^#/, "").toUpperCase();
const LABEL_POS: Record<Exclude<LabelPos, "auto">, string> = { out: "outEnd", in: "inEnd", ctr: "ctr" };

/** pptxgenjs addChart(type, data, opts) 에 넘길 것. x · y · w · h 는 부르는 쪽이 더한다. size 는 쪽 px 글자 크기 → pt.
 *  콤보면 multi 가 [{ type, data, options }, …] — addChart(multi, opts) 로 부른다 */
export interface ChartPptx { type: string; data: any[]; opts: Record<string, any>; multi: any[] | null }
export function chartPptx(spec: ChartSpec, look: ChartLook): ChartPptx {
	const pt = Math.round(look.size * 0.75 * 10) / 10;
	const round = isRound(spec.type), scatter = spec.type === "scatter";
	// 가로 막대 — PowerPoint 는 첫 항목을 아래에 그린다. 웹(rt.js)처럼 첫 항목이 위에 오게 차례를 뒤집어 넘긴다 (2026.12.01 PowerPoint 쪽 그림과 견주었다)
	const flip = spec.type === "bar" ? <T,>(a: T[]) => [...a].reverse() : <T,>(a: T[]) => a;
	const list = round ? spec.series.slice(0, 1) : spec.series;
	// 분산형 — pptxgenjs 는 첫 묶음을 X 값으로 읽는다
	const data = scatter
		? [{ name: "X", values: spec.cats.map((c) => Number(c) || 0) }, ...list.map((s) => ({ name: s.name, values: s.values }))]
		: list.map((s) => ({ name: s.name, labels: flip(spec.cats), values: flip(s.values) }));
	// 원형 · 도넛형은 조각마다 · 나머지는 계열마다 색
	const n = round ? spec.cats.length : spec.series.length;
	const colors = Array.from({ length: n }, (_, i) => hex(look.colors[i % look.colors.length] || "4472C4"));
	const text = { fontFace: look.font || undefined, color: hex(look.ink) };
	const grouping = spec.stack === "stacked" ? "stacked" : spec.stack === "percent" ? "percentStacked" : spec.type === "area" ? "standard" : "clustered";
	const opts: Record<string, any> = {
		barDir: spec.type === "bar" ? "bar" : "col",
		barGrouping: grouping,
		chartColors: colors,
		showLegend: spec.legend, legendPos: spec.legendPos, legendFontFace: text.fontFace, legendFontSize: pt, legendColor: text.color,
		showTitle: !!spec.title, title: spec.title || undefined, titleFontFace: text.fontFace, titleFontSize: Math.round(pt * 1.4), titleColor: text.color,
		catAxisLabelFontFace: text.fontFace, catAxisLabelFontSize: pt, catAxisLabelColor: text.color,
		valAxisLabelFontFace: text.fontFace, valAxisLabelFontSize: pt, valAxisLabelColor: text.color,
		valGridLine: spec.grid ? { color: hex(look.line), size: 0.75 } : { style: "none" }, catGridLine: { style: "none" },
		// 항목 이름은 늘 값 축의 낮은 끝에 — 음수 막대 위에 겹치지 않게 (웹도 축 아래 · 왼쪽에 쓴다)
		catAxisLabelPos: "low",
		// 값은 적은 그대로 — 기본 꼴(#,##0)이면 15.5 가 16 으로 나온다. 100% 누적은 백분율
		valAxisLabelFormatCode: spec.stack === "percent" ? "0%" : "General", dataLabelFormatCode: "General",
		showValue: spec.labels, dataLabelFontFace: text.fontFace, dataLabelFontSize: pt, dataLabelColor: text.color,
		...(spec.labelPos !== "auto" && !round ? { dataLabelPosition: LABEL_POS[spec.labelPos] } : {}),
		...(spec.catTitle && !round ? { showCatAxisTitle: true, catAxisTitle: spec.catTitle, catAxisTitleFontFace: text.fontFace, catAxisTitleFontSize: pt, catAxisTitleColor: text.color } : {}),
		...(spec.valTitle && !round ? { showValAxisTitle: true, valAxisTitle: spec.valTitle, valAxisTitleFontFace: text.fontFace, valAxisTitleFontSize: pt, valAxisTitleColor: text.color } : {}),
		// 원형 · 도넛형의 데이터 레이블은 값만(항목 이름은 범례에) · 조각 위라 흰 글 — 웹(rt.js)과 같다
		...(round ? { showPercent: false, showLabel: false, dataLabelColor: "FFFFFF", ...(spec.type === "pie" ? { dataLabelPosition: "bestFit" } : {}) } : {}),
		...(spec.type === "doughnut" ? { holeSize: 50 } : {}),
		lineDataSymbol: "circle", lineDataSymbolSize: 6, lineSize: scatter ? 0 : 2,
		// 축 최소 · 최대 · 주 단위 — 비우면 PowerPoint 자동 (c:scaling min · max · c:majorUnit)
		...(canAxis(spec) ? { valAxisMinVal: spec.valMin ?? undefined, valAxisMaxVal: spec.valMax ?? undefined, valAxisMajorUnit: spec.valUnit ?? undefined } : {}),
		// 막대 간격 너비 — 비우면 pptxgenjs 기본 150%
		...(spec.gap !== null ? { barGapWidthPct: spec.gap } : {}),
		// 차트 영역 배경 · 테두리 (차트 스타일). 둥근 모서리는 끈다 — 웹은 네모로 그린다
		...(look.bg || look.edge ? { chartArea: { fill: look.bg ? { color: hex(look.bg) } : undefined, border: look.edge ? { color: hex(look.edge), pt: 0.75 } : undefined, roundedCorners: false } } : {}),
	};
	if (!spec.combo || spec.type !== "col" || spec.series.length < 2) return { type: PPTX_TYPE[spec.type], data, opts, multi: null };
	// 콤보 — 앞 계열은 묶은 세로 막대, 마지막 계열은 보조 축 꺾은선 (PowerPoint 「묶은 세로 막대형 - 꺾은선형, 보조 축」)
	const last = data.length - 1;
	const multi = [
		{ type: "bar", data: data.slice(0, last), options: { barDir: "col", barGrouping: "clustered", chartColors: colors.slice(0, last), ...(spec.gap !== null ? { barGapWidthPct: spec.gap } : {}) } },
		{ type: "line", data: data.slice(last), options: { chartColors: colors.slice(last), secondaryValAxis: true, secondaryCatAxis: true, lineDataSymbol: "circle", lineSize: 2 } },
	];
	return {
		type: "bar" as const, data, multi,
		// 축 제목은 축마다 따로 — 위에 한 번만 주면 숨긴 보조 가로 축에도 제목이 붙어 두 번 나온다 (2026.12.01 PowerPoint 쪽 그림에서 보았다)
		opts: {
			...opts, showCatAxisTitle: false, showValAxisTitle: false,
			// 축 최소 · 최대 · 단위는 주 축만 — 위 opts 가 두 축에 다 섞여 들어가므로 보조 축에서 지운다
			valAxes: [{ showValAxisTitle: !!spec.valTitle, valAxisTitle: spec.valTitle || undefined }, { showValAxisTitle: false, valGridLine: { style: "none" }, valAxisMinVal: undefined, valAxisMaxVal: undefined, valAxisMajorUnit: undefined }],
			catAxes: [{ showCatAxisTitle: !!spec.catTitle, catAxisTitle: spec.catTitle || undefined }, { catAxisHidden: true, showCatAxisTitle: false }],
		},
	};
}

// ── PPTX 차트 XML 손보기 ──
// pptxgenjs 3.12 는 추세선 · 오차 막대 · c:style 을 쓰지 못한다. 다 쓴 ppt/charts/chartN.xml 에 넣는다 (exportPptx tidyZip).
// 계열(<c:ser>)은 문서 차례가 spec.series 차례와 같다 — 콤보도 막대 계열 다음에 꺾은선 계열이 온다.
// 스키마 차례(CT_BarSer · CT_LineSer · CT_AreaSer · CT_ScatterSer): … dLbls · trendline* · errBars · cat(xVal) · val(yVal) — 그래서 cat · xVal 바로 앞에 넣는다

const xmlEsc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TREND_XML: Record<Exclude<TrendType, "none">, string> = { linear: "linear", exp: "exp", log: "log", poly: "poly", power: "power", movingAvg: "movingAvg" };
const TREND_NAME: Record<Exclude<TrendType, "none">, [string, string]> = {
	linear: ["선형", "Linear"], exp: ["지수", "Expon."], log: ["로그", "Log."], poly: ["다항식", "Poly."], power: ["거듭제곱", "Power"], movingAvg: ["2 구간 이동 평균", "2 per. Mov. Avg."],
};
/** 추세선 이름 — 범례에 그대로 나온다. 차트 글에 한글이 있으면 PowerPoint 한국어판 이름, 아니면 영어판 이름 (rt.js 와 같다) */
export function trendName(spec: ChartSpec, si: number) {
	if (spec.trend === "none") return "";
	const ko = /[가-힣]/.test(spec.cats.join("") + spec.series.map((s) => s.name).join("") + spec.title);
	return `${TREND_NAME[spec.trend][ko ? 0 : 1]} (${spec.series[si]?.name ?? ""})`;
}
/** 추세선을 그릴 계열 번호들 */
export const trendSeries = (spec: ChartSpec) => (spec.trend === "none" || !canTrend(spec) ? [] : spec.trendSer >= 0 ? [spec.trendSer] : spec.series.map((_, i) => i));

export function chartXml(xml: string, spec: ChartSpec, look: ChartLook): string {
	let out = xml;
	// c:style — 스타일을 고른 차트만 (고르지 않은 차트는 pptxgenjs 가 쓴 그대로)
	if (spec.style !== 1 && !/<c:style\b/.test(out)) out = out.replace(/(<c:roundedCorners\b[^>]*\/>)/, `$1<c:style val="${CHART_STYLES[spec.style - 1].cstyle}"/>`);
	const trend = new Set(trendSeries(spec));
	const err = spec.err !== "none" && canErr(spec) ? spec.err : null;
	if (!trend.size && !err) return out;
	const errVal = err && err !== "stdErr" ? spec.errVal ?? ERR_DEFAULT[err] : null;
	const errXml = err
		? `<c:errBars>${spec.type === "scatter" ? `<c:errDir val="y"/>` : ""}<c:errBarType val="both"/><c:errValType val="${err === "percent" ? "percentage" : err === "fixed" ? "fixedVal" : err}"/><c:noEndCap val="0"/>`
			+ (errVal !== null ? `<c:val val="${errVal}"/>` : "")
			+ `<c:spPr><a:noFill/><a:ln w="9525" cap="flat"><a:solidFill><a:srgbClr val="${hex(look.ink)}"/></a:solidFill><a:round/></a:ln></c:spPr></c:errBars>`
		: "";
	let si = -1;
	return out.replace(/<c:ser>([\s\S]*?)<\/c:ser>/g, (all, body: string) => {
		si++;
		let add = "";
		if (trend.has(si)) {
			const t = spec.trend as Exclude<TrendType, "none">;
			add += `<c:trendline><c:name>${xmlEsc(trendName(spec, si))}</c:name>`
				+ `<c:spPr><a:ln w="19050" cap="rnd"><a:solidFill><a:srgbClr val="${hex(look.colors[si % look.colors.length] || "4472C4")}"/></a:solidFill><a:prstDash val="sysDot"/></a:ln></c:spPr>`
				+ `<c:trendlineType val="${TREND_XML[t]}"/>${t === "poly" ? `<c:order val="2"/>` : ""}${t === "movingAvg" ? `<c:period val="2"/>` : ""}`
				+ `<c:dispRSqr val="0"/><c:dispEq val="0"/></c:trendline>`;
		}
		add += errXml;
		if (!add) return all;
		const at = body.search(/<c:(cat|xVal|val|yVal)[\s/>]/);
		return at < 0 ? all : `<c:ser>${body.slice(0, at)}${add}${body.slice(at)}</c:ser>`;
	});
}
