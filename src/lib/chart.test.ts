// 차트 값 읽기 · PowerPoint 차트로 넘길 것 (chart.ts)
import { describe, expect, it } from "vitest";
import { chartOf, chartPptx, chartXml, compactChart, errSizes, sampleChart, styleOf, trendFit, trendName } from "./chart";

const LOOK = { colors: ["2F6FDE", "E5482D", "1A9E77"], font: "Pretendard", ink: "222222", line: "DDDDDD", size: 16 };

describe("차트 값 읽기", () => {
	it("읽을 수 없거나 항목 · 계열이 없으면 없다", () => {
		expect(chartOf(null)).toBeNull();
		expect(chartOf("{")).toBeNull();
		expect(chartOf(`{"cats":[],"series":[{"values":[]}]}`)).toBeNull();
	});
	it("빠진 값은 기본값 · 값 수는 항목 수에 맞추고 숫자가 아니면 0", () => {
		const c = chartOf(`{"type":"zz","cats":["가","나","다"],"series":[{"values":[1,"x"]}]}`)!;
		expect(c.type).toBe("col");
		expect(c.legend).toBe(true);
		expect(c.labels).toBe(false);
		expect(c.series[0]).toEqual({ name: "계열 1", values: [1, 0, 0] });
	});
	it("예제는 PowerPoint 와 같은 꼴 · 원형은 계열 하나", () => {
		expect(sampleChart("col").series.length).toBe(3);
		expect(sampleChart("pie").series.length).toBe(1);
		expect(chartOf(JSON.stringify(sampleChart("line")))).toEqual(sampleChart("line"));
	});
});

describe("PowerPoint 차트로", () => {
	it("세로 · 가로 막대는 bar 의 방향으로", () => {
		expect(chartPptx(sampleChart("col"), LOOK)).toMatchObject({ type: "bar", opts: { barDir: "col" } });
		expect(chartPptx(sampleChart("bar"), LOOK)).toMatchObject({ type: "bar", opts: { barDir: "bar" } });
		expect(chartPptx(sampleChart("area"), LOOK).type).toBe("area");
	});
	it("계열마다 항목 이름 · 값 · 테마 색을 돌려 쓴다", () => {
		const c = chartPptx({ ...sampleChart("line"), series: [1, 2, 3, 4].map((i) => ({ name: `s${i}`, values: [i, i, i, i] })) }, LOOK);
		expect(c.data[1]).toEqual({ name: "s2", labels: ["항목 1", "항목 2", "항목 3", "항목 4"], values: [2, 2, 2, 2] });
		expect(c.opts.chartColors).toEqual(["2F6FDE", "E5482D", "1A9E77", "2F6FDE"]);
	});
	it("가로 막대는 첫 항목이 위에 오게 차례를 뒤집는다 (PowerPoint 는 아래부터 그린다)", () => {
		const c = chartPptx({ ...sampleChart("bar"), cats: ["가", "나"], series: [{ name: "s", values: [1, 2] }] }, LOOK);
		expect(c.data[0]).toMatchObject({ labels: ["나", "가"], values: [2, 1] });
		expect(c.opts.dataLabelFormatCode).toBe("General");
	});
	it("원형은 첫 계열만 · 색은 조각마다", () => {
		const c = chartPptx({ ...sampleChart("col"), type: "pie" }, LOOK);
		expect(c.data.length).toBe(1);
		expect(c.opts.chartColors.length).toBe(4);
	});
	it("제목 · 범례 · 데이터 레이블 · 글자 크기(px → pt)", () => {
		const c = chartPptx({ ...sampleChart("col"), title: "매출", legend: false, labels: true }, LOOK);
		expect(c.opts).toMatchObject({ showTitle: true, title: "매출", showLegend: false, showValue: true, catAxisLabelFontSize: 12, catAxisLabelFontFace: "Pretendard" });
	});
});

describe("차트 서식 (2026.12.01)", () => {
	it("새 칸이 없는 옛 차트는 기본값 · 쓸 때는 기본값을 빼 옛 꼴 그대로", () => {
		const old = `{"type":"col","title":"","legend":true,"labels":false,"cats":["가"],"series":[{"name":"s","values":[1]}]}`;
		const c = chartOf(old)!;
		expect(c).toMatchObject({ stack: "none", combo: false, legendPos: "b", labelPos: "auto", grid: true, palette: "theme", colors: [] });
		expect(JSON.stringify(compactChart(c))).toBe(old);
	});
	it("누적은 막대 · 영역만 · 콤보는 세로 막대에 계열 둘 이상일 때만", () => {
		expect(chartOf(`{"type":"line","stack":"stacked","cats":["가"],"series":[{"values":[1]}]}`)!.stack).toBe("none");
		expect(chartOf(`{"type":"col","combo":true,"cats":["가"],"series":[{"values":[1]}]}`)!.combo).toBe(false);
		expect(chartOf(`{"type":"bar","stack":"percent","cats":["가"],"series":[{"values":[1]}]}`)!.stack).toBe("percent");
	});
	it("PowerPoint 쪽: 누적 · 100% 누적 · 범례 · 레이블 위치 · 눈금선 · 축 제목", () => {
		const c = chartPptx({ ...sampleChart("col"), stack: "percent", legendPos: "r", labels: true, labelPos: "in", grid: false, catTitle: "분기", valTitle: "억 원" }, LOOK);
		expect(c.opts).toMatchObject({ barGrouping: "percentStacked", valAxisLabelFormatCode: "0%", legendPos: "r", dataLabelPosition: "inEnd", valGridLine: { style: "none" }, catAxisTitle: "분기", valAxisTitle: "억 원", showCatAxisTitle: true });
		expect(chartPptx({ ...sampleChart("area"), stack: "stacked" }, LOOK).opts.barGrouping).toBe("stacked");
		expect(chartPptx(sampleChart("area"), LOOK).opts.barGrouping).toBe("standard");
	});
	it("도넛형 · 분산형", () => {
		const d = chartPptx(sampleChart("doughnut"), LOOK);
		expect(d).toMatchObject({ type: "doughnut", opts: { holeSize: 50 } });
		const s = chartPptx(sampleChart("scatter"), LOOK);
		expect(s.type).toBe("scatter");
		expect(s.data[0]).toEqual({ name: "X", values: [0.7, 1.8, 2.6, 3.5] });
		expect(s.opts.lineSize).toBe(0);
	});
	it("콤보 — 마지막 계열은 보조 축 꺾은선", () => {
		const c = chartPptx({ ...sampleChart("col"), combo: true }, LOOK);
		expect(c.multi!.length).toBe(2);
		expect(c.multi![0]).toMatchObject({ type: "bar" });
		expect(c.multi![0].data.length).toBe(2);
		expect(c.multi![1]).toMatchObject({ type: "line", options: { secondaryValAxis: true } });
		expect(c.multi![1].data[0].name).toBe("계열 3");
	});
	it("계열 색은 #rrggbb 만 받는다", () => {
		expect(chartOf(`{"cats":["가"],"series":[{"values":[1]}],"colors":["#AA0011","red",null,"00ff00"]}`)!.colors).toEqual(["#aa0011", null, null, "#00ff00"]);
	});
});
describe("축 서식 · 차트 스타일 · 추세선 · 오차 막대 (2026.12.02)", () => {
	const base = `"cats":["가","나","다","라"],"series":[{"name":"s","values":[1,2,3,10]}]`;
	it("새 칸이 없으면 자동 · 쓸 때는 그대로 빠진다", () => {
		const c = chartOf(`{${base}}`)!;
		expect(c).toMatchObject({ valMin: null, valMax: null, valUnit: null, style: 1, gap: null, bg: "none", border: false, trend: "none", trendSer: -1, err: "none", errVal: null });
		expect(Object.keys(compactChart(c))).toEqual(["type", "title", "legend", "labels", "cats", "series"]);
	});
	it("축 최소 · 최대 · 주 단위 — 최소가 최대보다 크면 최대를 버리고, 단위는 0 보다 커야", () => {
		expect(chartOf(`{${base},"valMin":0,"valMax":20,"valUnit":2}`)).toMatchObject({ valMin: 0, valMax: 20, valUnit: 2 });
		expect(chartOf(`{${base},"valMin":5,"valMax":5,"valUnit":0}`)).toMatchObject({ valMin: 5, valMax: null, valUnit: null });
		expect(chartOf(`{${base},"valMax":-5}`)!.valMax).toBe(-5);
		const c = chartPptx(chartOf(`{${base},"valMin":0,"valMax":20,"valUnit":2}`)!, LOOK);
		expect(c.opts).toMatchObject({ valAxisMinVal: 0, valAxisMaxVal: 20, valAxisMajorUnit: 2 });
		// 100% 누적 · 원형에는 쓰지 않는다
		expect(chartPptx({ ...chartOf(`{${base},"valMin":0}`)!, type: "col", stack: "percent" }, LOOK).opts.valAxisMinVal).toBeUndefined();
		expect(compactChart({ ...chartOf(`{${base},"valMin":1}`)!, type: "pie" }).valMin).toBeUndefined();
	});
	it("콤보는 주 축에만 축 범위를 준다", () => {
		const c = chartPptx({ ...sampleChart("col"), combo: true, valMin: 0, valMax: 10 }, LOOK);
		expect(c.opts.valAxisMaxVal).toBe(10);
		expect(c.opts.valAxes[1]).toMatchObject({ valAxisMinVal: undefined, valAxisMaxVal: undefined });
	});
	it("차트 스타일 — 고르면 서식 칸이 한 벌로 바뀌고 PPTX 에는 차트 영역 배경 · 테두리 · 간격 · c:style", () => {
		expect(styleOf(4)).toEqual({ style: 4, grid: false, labels: true, labelPos: "auto", gap: 30, bg: "none", border: true });
		expect(styleOf(99).style).toBe(1);
		const spec = { ...sampleChart("col"), ...styleOf(6) };
		const c = chartPptx(spec, { ...LOOK, bg: "222222", edge: "" });
		expect(c.opts).toMatchObject({ barGapWidthPct: 80, chartArea: { fill: { color: "222222" }, roundedCorners: false } });
		expect(chartXml(`<c:chartSpace><c:roundedCorners val="0"/><c:chart/></c:chartSpace>`, spec, LOOK)).toContain(`<c:roundedCorners val="0"/><c:style val="42"/>`);
		expect(chartXml(`<c:roundedCorners val="0"/>`, sampleChart("col"), LOOK)).toBe(`<c:roundedCorners val="0"/>`);
	});
	it("추세선 식 — 항목 축은 x = 1, 2, 3 … (PowerPoint 와 같다)", () => {
		const xs = [1, 2, 3, 4];
		const lin = trendFit(xs, [2, 4, 6, 8], "linear") as { f: (x: number) => number };
		expect(lin.f(5)).toBeCloseTo(10);
		const ex = trendFit(xs, [2, 4, 8, 16], "exp") as { f: (x: number) => number };
		expect(ex.f(5)).toBeCloseTo(32);
		const pw = trendFit(xs, [1, 4, 9, 16], "power") as { f: (x: number) => number };
		expect(pw.f(5)).toBeCloseTo(25);
		const po = trendFit(xs, [1, 4, 9, 16], "poly") as { f: (x: number) => number };
		expect(po.f(5)).toBeCloseTo(25);
		const lg = trendFit(xs, xs.map((x) => 3 + 2 * Math.log(x)), "log") as { f: (x: number) => number };
		expect(lg.f(6)).toBeCloseTo(3 + 2 * Math.log(6));
		expect(trendFit(xs, [4, 8, 6, 12], "movingAvg")).toEqual({ pts: [[2, 6], [3, 7], [4, 9]] });
		// 지수는 0 · 음수가 있으면 그리지 않는다
		expect(trendFit(xs, [0, 1, 2, 3], "exp")).toBeNull();
	});
	it("오차 막대 크기 — 표준 오차는 점마다 s/√n · 표준 편차는 평균에 s × 배수 (PowerPoint 실측)", () => {
		expect(errSizes([1, 2, 3, 10], "stdErr", null)!.size[0]).toBeCloseTo(2.041, 3);
		expect(errSizes([1, 2, 3, 10], "stdDev", null)).toMatchObject({ at: 4 });
		expect(errSizes([1, 2, 3, 10], "stdDev", 2)!.size[0]).toBeCloseTo(8.165, 3);
		expect(errSizes([4, 8], "percent", null)!.size).toEqual([0.2, 0.4]);
		expect(errSizes([4, 8], "fixed", 1.5)!.size).toEqual([1.5, 1.5]);
	});
	it("PPTX 차트 XML — 추세선 · 오차 막대를 계열의 항목(cat) 앞에 넣는다", () => {
		const spec = { ...sampleChart("col"), trend: "linear" as const, trendSer: 1, err: "percent" as const, errVal: 10 };
		const ser = `<c:ser><c:idx val="0"/><c:dLbls/><c:cat/><c:val/></c:ser>`;
		const out = chartXml(ser + ser + ser, spec, LOOK);
		const parts = out.split("</c:ser>");
		expect(parts[0]).not.toContain("trendline");
		expect(parts[1]).toContain(`<c:dLbls/><c:trendline><c:name>선형 (계열 2)</c:name>`);
		expect(parts[1]).toContain(`<a:srgbClr val="E5482D"/>`);
		expect(parts[1]).toMatch(/<\/c:trendline><c:errBars><c:errBarType val="both"\/><c:errValType val="percentage"\/><c:noEndCap val="0"\/><c:val val="10"\/>/);
		expect(parts[2]).toContain("<c:errBars>");
		// 분산형은 세로 방향(y) · X 값(xVal) 앞
		const sc = chartXml(`<c:ser><c:xVal/><c:yVal/></c:ser>`, { ...sampleChart("scatter"), err: "stdErr" }, LOOK);
		expect(sc).toContain(`<c:errBars><c:errDir val="y"/><c:errBarType val="both"/><c:errValType val="stdErr"/><c:noEndCap val="0"/><c:spPr>`);
		expect(sc.indexOf("<c:errBars>")).toBeLessThan(sc.indexOf("<c:xVal/>"));
		// 누적에는 추세선을 넣지 않는다 (PowerPoint 도 못 넣는다)
		expect(chartXml(ser, { ...spec, trendSer: -1, err: "none", stack: "stacked" }, LOOK)).toBe(ser);
	});
	it("추세선 이름 — 한글 차트는 PowerPoint 한국어판 이름, 아니면 영어판", () => {
		expect(trendName({ ...sampleChart("col"), trend: "movingAvg" }, 0)).toBe("2 구간 이동 평균 (계열 1)");
		expect(trendName({ ...sampleChart("col"), cats: ["a"], series: [{ name: "s", values: [1] }], trend: "exp" }, 0)).toBe("Expon. (s)");
	});
});
