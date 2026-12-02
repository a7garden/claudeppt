// @vitest-environment happy-dom
// 차트 XML 손보기를 내보낸 PPTX 의 차트 파일에 짝지어 넣는다 (exportPptx putCharts · chart.ts chartXml)
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { describe, expect, it } from "vitest";
import { chartPptx, sampleChart } from "./chart";
import { putCharts } from "./exportPptx";

const LOOK = { colors: ["2F6FDE", "E5482D", "1A9E77"], font: "Pretendard", ink: "222222", line: "DDDDDD", size: 16 };

describe("PPTX 차트에 추세선 · 오차 막대 넣기", () => {
	it("한 쪽의 차트 여럿을 addChart 차례대로 짝짓는다 — 차트 파일 번호는 내보내기마다 이어 세므로 쪽 rels 의 rId 로", async () => {
		const pptx = new PptxGenJS();
		const a = { ...sampleChart("col"), trend: "linear" as const };
		const b = { ...sampleChart("line"), err: "stdErr" as const };
		const slide = pptx.addSlide();
		for (const spec of [a, b]) { const c = chartPptx(spec, LOOK); slide.addChart(c.type as any, c.data, { x: 0, y: 0, w: 4, h: 3, ...c.opts } as any); }
		pptx.addSlide();
		const zip = await JSZip.loadAsync((await pptx.write({ outputType: "uint8array" })) as Uint8Array);
		expect(await putCharts(zip, [[{ spec: a, look: LOOK }, { spec: b, look: LOOK }], []])).toBe(true);
		const rels = await zip.file("ppt/slides/_rels/slide1.xml.rels")!.async("string");
		const files = [...rels.matchAll(/Target="[^"]*?(charts\/chart\d+\.xml)"/g)].map((m) => `ppt/${m[1]}`);
		const xml = await Promise.all(files.map((f) => zip.file(f)!.async("string")));
		const withTrend = xml.filter((x) => x.includes("<c:trendline>")), withErr = xml.filter((x) => x.includes("<c:errBars>"));
		expect(withTrend.length).toBe(1);
		expect(withTrend[0]).toContain("<c:barChart>");
		expect(withErr.length).toBe(1);
		expect(withErr[0]).toContain("<c:lineChart>");
		// 계열 셋 모두 추세선 (trendSer 를 주지 않으면 모든 계열)
		expect(withTrend[0].match(/<c:trendline>/g)!.length).toBe(3);
	});
	it("손볼 것이 없으면 바꾸지 않는다", async () => {
		const pptx = new PptxGenJS();
		const c = chartPptx(sampleChart("col"), LOOK);
		pptx.addSlide().addChart(c.type as any, c.data, { x: 0, y: 0, w: 4, h: 3, ...c.opts } as any);
		const zip = await JSZip.loadAsync((await pptx.write({ outputType: "uint8array" })) as Uint8Array);
		expect(await putCharts(zip, [[{ spec: sampleChart("col"), look: LOOK }]])).toBe(false);
	});
});
