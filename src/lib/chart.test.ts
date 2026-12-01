// 차트 값 읽기 · PowerPoint 차트로 넘길 것 (chart.ts)
import { describe, expect, it } from "vitest";
import { chartOf, chartPptx, sampleChart } from "./chart";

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
