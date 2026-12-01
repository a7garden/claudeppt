// 차트 값 읽기 · PowerPoint 차트로 넘길 것 (chart.ts)
import { describe, expect, it } from "vitest";
import { chartOf, chartPptx, compactChart, sampleChart } from "./chart";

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
