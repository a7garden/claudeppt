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
//   chartPptx                 차트 + 쪽에서 잰 모양(글꼴 · 색) → pptxgenjs addChart 의 종류 · 값 · 설정 (콤보는 여러 갈래)
// 그리는 쪽(rt.js)은 같은 꼴을 따로 읽는다 — 한쪽을 고치면 다른 쪽도
//
// 2026.12.01 : 차트 서식을 더했다 — 누적 · 100% 누적(세로 · 가로 막대 · 영역) · 콤보(마지막 계열을 보조 축 꺾은선으로) · 도넛형 · 분산형,
//              범례 위치 · 데이터 레이블 위치 · 눈금선 · 축 제목 · 색 변경(테마 · 단색 · 회색) · 계열 색. 새 값은 모두 빠지면 예전 차트와 같다

export type ChartType = "col" | "bar" | "line" | "pie" | "area" | "doughnut" | "scatter";
export const CHART_TYPES: ChartType[] = ["col", "bar", "line", "pie", "area", "doughnut", "scatter"];
export type ChartStack = "none" | "stacked" | "percent";
export type LegendPos = "b" | "t" | "r" | "l";
export type LabelPos = "auto" | "out" | "in" | "ctr";
export type ChartPalette = "theme" | "mono" | "gray";
export interface ChartSeries { name: string; values: number[] }
/** labels — 데이터 레이블. 원형 · 도넛형은 첫 계열만 그린다. 분산형의 cats 는 X 값(숫자)이다.
 *  stack 은 세로 · 가로 막대 · 영역만 · combo 는 세로 막대에서 계열이 둘 이상일 때 마지막 계열을 보조 축 꺾은선으로.
 *  colors 는 계열(원형은 조각)마다 직접 고른 색 — null 이면 palette 를 따른다 */
export interface ChartSpec {
	type: ChartType; title: string; legend: boolean; labels: boolean; cats: string[]; series: ChartSeries[];
	stack: ChartStack; combo: boolean; legendPos: LegendPos; labelPos: LabelPos; grid: boolean; catTitle: string; valTitle: string;
	palette: ChartPalette; colors: (string | null)[];
}

/** 너무 큰 차트는 받지 않는다 — 속성 하나에 든 JSON 이라 쪽 파일 · 협업 메시지가 커진다 */
const MAX_CATS = 50, MAX_SERIES = 12;
export const canStack = (t: ChartType) => t === "col" || t === "bar" || t === "area";
export const isRound = (t: ChartType) => t === "pie" || t === "doughnut";
const HEX = /^#?[0-9a-f]{6}$/i;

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
	return o;
}

/** 새 차트 — 항목 넷 · 계열 셋 (원형 · 도넛형은 첫 계열만 쓴다 · 분산형은 X 값). 이름은 PowerPoint 한국어판의 예제와 같다 */
export function sampleChart(type: ChartType): ChartSpec {
	const base = { stack: "none" as const, combo: false, legendPos: "b" as const, labelPos: "auto" as const, grid: true, catTitle: "", valTitle: "", palette: "theme" as const, colors: [] };
	if (type === "scatter") return { ...base, type, title: "", legend: true, labels: false, cats: ["0.7", "1.8", "2.6", "3.5"], series: [{ name: "Y 값", values: [2.7, 3.2, 0.8, 2.4] }] };
	return {
		...base, type, title: "", legend: true, labels: false,
		cats: ["항목 1", "항목 2", "항목 3", "항목 4"],
		series: isRound(type)
			? [{ name: "판매", values: [8.2, 3.2, 1.4, 1.2] }]
			: [{ name: "계열 1", values: [4.3, 2.5, 3.5, 4.5] }, { name: "계열 2", values: [2.4, 4.4, 1.8, 2.8] }, { name: "계열 3", values: [2, 2, 3, 5] }],
	};
}

/** 쪽에서 잰 차트의 모양 — rt.js 가 테마 색 · 글꼴로 그린 그대로. colors 는 계열(원형은 조각) 차례의 색 (색 변경 · 계열 색을 풀어 둔 것) */
export interface ChartLook { colors: string[]; font: string; ink: string; line: string; size: number }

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
	};
	if (!spec.combo || spec.type !== "col" || spec.series.length < 2) return { type: PPTX_TYPE[spec.type], data, opts, multi: null };
	// 콤보 — 앞 계열은 묶은 세로 막대, 마지막 계열은 보조 축 꺾은선 (PowerPoint 「묶은 세로 막대형 - 꺾은선형, 보조 축」)
	const last = data.length - 1;
	const multi = [
		{ type: "bar", data: data.slice(0, last), options: { barDir: "col", barGrouping: "clustered", chartColors: colors.slice(0, last) } },
		{ type: "line", data: data.slice(last), options: { chartColors: colors.slice(last), secondaryValAxis: true, secondaryCatAxis: true, lineDataSymbol: "circle", lineSize: 2 } },
	];
	return {
		type: "bar" as const, data, multi,
		// 축 제목은 축마다 따로 — 위에 한 번만 주면 숨긴 보조 가로 축에도 제목이 붙어 두 번 나온다 (2026.12.01 PowerPoint 쪽 그림에서 보았다)
		opts: {
			...opts, showCatAxisTitle: false, showValAxisTitle: false,
			valAxes: [{ showValAxisTitle: !!spec.valTitle, valAxisTitle: spec.valTitle || undefined }, { showValAxisTitle: false, valGridLine: { style: "none" } }],
			catAxes: [{ showCatAxisTitle: !!spec.catTitle, catAxisTitle: spec.catTitle || undefined }, { catAxisHidden: true, showCatAxisTitle: false }],
		},
	};
}
