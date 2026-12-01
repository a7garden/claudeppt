// 차트 (PowerPoint 「삽입 › 차트」) — 2026.12.01
//
// 쪽 HTML 에는 차트 상자 하나에 data-chart 속성(JSON)만 둔다:
//   <div data-chart='{"type":"col","title":"매출","legend":true,"cats":["1분기","2분기"],"series":[{"name":"2025","values":[4.3,2.5]}]}' style="position:absolute;…"></div>
// 그림(SVG)은 슬라이드 런타임(rt.js drawChart)이 그 값으로 그린다 — HTML 에 그림을 함께 두면 Claude 가 값만 고쳤을 때 그림과 어긋난다.
// 내보낼 때는 같은 값으로 PowerPoint 차트(pptxgenjs addChart)를 만든다 — 그림이 아니라 PowerPoint 에서 값을 고칠 수 있는 차트다.
//
// 목차
//   ChartSpec · CHART_TYPES   차트 꼴 (세로 막대 · 가로 막대 · 꺾은선 · 원형 · 영역)
//   chartOf                   data-chart 글 → 차트. 모자란 값은 메우고, 읽을 수 없으면 null
//   sampleChart               새 차트의 예제 값 (PowerPoint 가 넣는 것과 같은 꼴)
//   chartPptx                 차트 + 쪽에서 잰 모양(글꼴 · 색) → pptxgenjs addChart 의 종류 · 값 · 설정
// 그리는 쪽(rt.js)은 같은 꼴을 따로 읽는다 — 한쪽을 고치면 다른 쪽도

export type ChartType = "col" | "bar" | "line" | "pie" | "area";
export const CHART_TYPES: ChartType[] = ["col", "bar", "line", "pie", "area"];
export interface ChartSeries { name: string; values: number[] }
/** labels — 데이터 레이블(값을 막대 · 점 위에). 원형은 첫 계열만 그린다 */
export interface ChartSpec { type: ChartType; title: string; legend: boolean; labels: boolean; cats: string[]; series: ChartSeries[] }

/** 너무 큰 차트는 받지 않는다 — 속성 하나에 든 JSON 이라 쪽 파일 · 협업 메시지가 커진다 */
const MAX_CATS = 50, MAX_SERIES = 12;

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
	return {
		type: CHART_TYPES.includes(j.type) ? j.type : "col",
		title: typeof j.title === "string" ? j.title : "",
		legend: j.legend !== false,
		labels: j.labels === true,
		cats, series,
	};
}

/** 새 차트 — 항목 넷 · 계열 셋 (원형은 첫 계열만 쓴다). 이름은 PowerPoint 한국어판의 예제와 같다 */
export function sampleChart(type: ChartType): ChartSpec {
	return {
		type, title: "", legend: true, labels: false,
		cats: ["항목 1", "항목 2", "항목 3", "항목 4"],
		series: type === "pie"
			? [{ name: "판매", values: [8.2, 3.2, 1.4, 1.2] }]
			: [{ name: "계열 1", values: [4.3, 2.5, 3.5, 4.5] }, { name: "계열 2", values: [2.4, 4.4, 1.8, 2.8] }, { name: "계열 3", values: [2, 2, 3, 5] }],
	};
}

/** 쪽에서 잰 차트의 모양 — rt.js 가 테마 색 · 글꼴로 그린 그대로 */
export interface ChartLook { colors: string[]; font: string; ink: string; line: string; size: number }

const PPTX_TYPE: Record<ChartType, "bar" | "line" | "pie" | "area"> = { col: "bar", bar: "bar", line: "line", pie: "pie", area: "area" };
const hex = (c: string) => c.replace(/^#/, "").toUpperCase();

/** pptxgenjs addChart(type, data, opts) 에 넘길 것. x · y · w · h 는 부르는 쪽이 더한다. size 는 쪽 px 글자 크기 → pt */
export function chartPptx(spec: ChartSpec, look: ChartLook) {
	const pt = Math.round(look.size * 0.75 * 10) / 10;
	const pie = spec.type === "pie";
	// 가로 막대 — PowerPoint 는 첫 항목을 아래에 그린다. 웹(rt.js)처럼 첫 항목이 위에 오게 차례를 뒤집어 넘긴다 (2026.12.01 PowerPoint 쪽 그림과 견주었다)
	const flip = spec.type === "bar" ? <T,>(a: T[]) => [...a].reverse() : <T,>(a: T[]) => a;
	const data = (pie ? spec.series.slice(0, 1) : spec.series).map((s) => ({ name: s.name, labels: flip(spec.cats), values: flip(s.values) }));
	// 원형은 조각마다 · 나머지는 계열마다 색 — 테마 색을 돌려 쓴다
	const n = pie ? spec.cats.length : spec.series.length;
	const colors = Array.from({ length: n }, (_, i) => hex(look.colors[i % look.colors.length] || "4472C4"));
	const text = { fontFace: look.font || undefined, color: hex(look.ink) };
	return {
		type: PPTX_TYPE[spec.type],
		data,
		opts: {
			barDir: spec.type === "bar" ? "bar" : "col",
			barGrouping: "clustered",
			chartColors: colors,
			showLegend: spec.legend, legendPos: "b", legendFontFace: text.fontFace, legendFontSize: pt, legendColor: text.color,
			showTitle: !!spec.title, title: spec.title || undefined, titleFontFace: text.fontFace, titleFontSize: Math.round(pt * 1.4), titleColor: text.color,
			catAxisLabelFontFace: text.fontFace, catAxisLabelFontSize: pt, catAxisLabelColor: text.color,
			valAxisLabelFontFace: text.fontFace, valAxisLabelFontSize: pt, valAxisLabelColor: text.color,
			valGridLine: { color: hex(look.line), size: 0.75 }, catGridLine: { style: "none" },
			// 항목 이름은 늘 값 축의 낮은 끝에 — 음수 막대 위에 겹치지 않게 (웹도 축 아래 · 왼쪽에 쓴다)
			catAxisLabelPos: "low",
			// 값은 적은 그대로 — 기본 꼴(#,##0)이면 15.5 가 16 으로 나온다
			valAxisLabelFormatCode: "General", dataLabelFormatCode: "General",
			showValue: spec.labels, dataLabelFontFace: text.fontFace, dataLabelFontSize: pt, dataLabelColor: text.color,
			// 원형의 데이터 레이블은 값만(항목 이름은 범례에) · 조각 위라 흰 글 — 웹(rt.js)과 같다
			...(pie ? { showPercent: false, showLabel: false, dataLabelPosition: "bestFit", dataLabelColor: "FFFFFF" } : {}),
			lineDataSymbol: "circle", lineDataSymbolSize: 6, lineSize: 2,
		},
	};
}
