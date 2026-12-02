// @vitest-environment happy-dom
// 마스터 · 레이아웃 층 — 틀 파일의 그림을 쪽 뒤에 깔고 PPTX 마스터 · 레이아웃 도형으로 낸다
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { describe, expect, it } from "vitest";
import type { Deck } from "./deck";
import { graphicsOf, layerFor, placeholdersOnly } from "./layer";
import { hideMasterSp, layoutPart, layoutTitles, putLayerShapes, putShapes, shapesOf } from "./layerPptx";

const sec = `<section class="slide" data-layout="Lx">
	<div class="t-title" data-ph="title" style="position:absolute;left:6%;top:6%"></div>
	<div class="band" style="position:absolute;left:0;top:0;width:100%;height:12px;background:#E5482D"></div>
	<img src="../assets/logo.png" style="position:absolute;right:20px;bottom:20px;width:80px">
</section>`;

describe("틀 파일의 그림", () => {
	it("개체 틀이 아닌 뿌리 자식만 그림이다", () => {
		const g = graphicsOf(sec);
		expect(g).toContain(`class="band"`);
		expect(g).toContain(`logo.png`);
		expect(g).not.toContain("data-ph");
	});
	it("새 슬라이드는 개체 틀만 받는다", () => {
		const p = placeholdersOnly(sec);
		expect(p).toContain(`data-ph="title"`);
		expect(p).not.toContain("band");
		expect(p).toContain(`data-layout="Lx"`);
	});
	const deck = (over: Partial<Deck> = {}): Deck => ({
		format: "claudeppt/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "",
		slides: [{ id: "a", file: "slides/a.html", layout: "Lx" }, { id: "b", file: "slides/b.html", layout: "title" }, { id: "c", file: "slides/c.html", layout: "Lx", hideBg: true }],
		layouts: [{ id: "title" }, { id: "Lx", name: "회사 본문", file: "layouts/Lx.html" }], master: "layouts/master.html", ...over,
	});
	const files: Record<string, string> = { "layouts/Lx.html": `<html><body>${sec}</body></html>`, "layouts/master.html": `<html><body><section class="slide" data-master><p class="foot">회사</p></section></body></html>` };
	const read = async (f: string) => files[f] ?? null;
	it("쪽의 층 — 마스터 그림 다음에 레이아웃 그림 · 프레젠테이션 파일이 없는 레이아웃은 마스터만 · 배경 그래픽 숨기기면 빈 글", async () => {
		const a = await layerFor(deck(), 0, read);
		expect(a.indexOf("foot")).toBeLessThan(a.indexOf("band"));
		const b = await layerFor(deck(), 1, read);
		expect(b).toContain("foot");
		expect(b).not.toContain("band");
		expect(await layerFor(deck(), 2, read)).toBe("");
		expect(await layerFor(deck({ master: undefined }), 1, read)).toBe("");
	});
	it("PPTX 레이아웃 이름 — 프레젠테이션 파일인 레이아웃만 · 겹치면 번호 · 꺾쇠 · 따옴표는 뺀다", () => {
		const d = deck({ layouts: [{ id: "title", file: "layouts/title.html" }, { id: "L1", name: "본문 <A>", file: "a" }, { id: "L2", name: "본문  A ", file: "b" }, { id: "L3" }] });
		expect([...layoutTitles(d, (id) => `기본 ${id}`)]).toEqual([["title", "기본 title"], ["L1", "본문  A"], ["L2", "본문  A 2"]]);
	});
});

describe("마스터 · 레이아웃 도형으로 옮기기", () => {
	const slideXml = `<p:sld><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="a"/></p:nvSpPr></p:sp><p:pic><p:nvPicPr><p:cNvPr id="3" name="p"/></p:nvPicPr><p:blipFill><a:blip r:embed="rId4"/></p:blipFill></p:pic><p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="c"/></p:nvGraphicFramePr><a:graphic><a:graphicData><c:chart r:id="rId5"/></a:graphicData></a:graphic></p:graphicFrame></p:spTree></p:cSld></p:sld>`;
	it("도형 부분 — 차트는 뺀다", () => {
		const s = shapesOf(slideXml);
		expect(s).toContain(`name="a"`);
		expect(s).toContain(`r:embed="rId4"`);
		expect(s).not.toContain("c:chart");
	});
	it("받는 쪽 번호 다음부터 다시 매기고 관계 id 를 바꾼다", () => {
		const target = `<p:sldLayout><p:cSld><p:spTree><p:cNvPr id="1"/><p:sp><p:cNvPr id="7" name="x"/></p:sp></p:spTree></p:cSld></p:sldLayout>`;
		const out = putShapes(target, shapesOf(slideXml), new Map([["rId4", "rIdCppt11"]]));
		expect(out).toContain(`<p:cNvPr id="8" name="a"/>`);
		expect(out).toContain(`<p:cNvPr id="9" name="p"/>`);
		expect(out).toContain(`r:embed="rIdCppt11"`);
		expect(out.indexOf(`name="a"`)).toBeGreaterThan(out.indexOf(`name="x"`));
	});
	it("배경 그래픽 숨기기 — showMasterSp=\"0\" 한 번", () => {
		const x = hideMasterSp(`<p:sld xmlns:p="p"><p:cSld/></p:sld>`);
		expect(x).toBe(`<p:sld showMasterSp="0" xmlns:p="p"><p:cSld/></p:sld>`);
		expect(hideMasterSp(x)).toBe(x);
	});
	it("pptxgenjs 파일 — 층 쪽의 도형 · 그림이 마스터 · 이름 맞는 레이아웃으로 간다", async () => {
		const png = "image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
		const m = new PptxGenJS();
		m.defineLayout({ name: "D", width: 1280 / 96, height: 720 / 96 });
		m.layout = "D";
		m.defineSlideMaster({ title: "회사 본문" });
		m.addSlide({ masterName: "회사 본문" }).addText("쪽 글", { x: 1, y: 2, w: 4, h: 1 });
		m.addSlide().addText("둘째 쪽", { x: 1, y: 2, w: 4, h: 1 });
		const l = new PptxGenJS();
		l.defineLayout({ name: "D", width: 1280 / 96, height: 720 / 96 });
		l.layout = "D";
		l.addSlide().addText("마스터 바닥 글", { x: 0.5, y: 6.8, w: 6, h: 0.4, fontSize: 12, color: "888888" });
		const s2 = l.addSlide();
		s2.addShape("rect" as any, { x: 0, y: 0, w: 1280 / 96, h: 0.2, fill: { color: "E5482D" } });
		s2.addImage({ data: png, x: 12, y: 6.6, w: 0.8, h: 0.6 });
		const main = await JSZip.loadAsync((await m.write({ outputType: "uint8array" })) as Uint8Array);
		const layer = await JSZip.loadAsync((await l.write({ outputType: "uint8array" })) as Uint8Array);
		const part = await layoutPart(main, "회사 본문");
		expect(part).toMatch(/^ppt\/slideLayouts\/slideLayout\d+\.xml$/);
		expect(await putLayerShapes(main, layer, 1, "ppt/slideMasters/slideMaster1.xml", "1")).toBe(true);
		expect(await putLayerShapes(main, layer, 2, part!, "2")).toBe(true);
		expect(await main.file("ppt/slideMasters/slideMaster1.xml")!.async("string")).toContain("마스터 바닥 글");
		const lx = await main.file(part!)!.async("string");
		expect(lx).toContain(`val="E5482D"`);
		const lrels = await main.file(part!.replace(/([^/]+)$/, "_rels/$1.rels"))!.async("string");
		const media = /Target="\.\.\/media\/(layer2-[^"]+)"/.exec(lrels)![1];
		expect(main.file(`ppt/media/${media}`)).toBeTruthy();
		main.file("ppt/slides/slide2.xml", hideMasterSp(await main.file("ppt/slides/slide2.xml")!.async("string")));
		if (process.env.CPPT_LAYER_OUT) (await import("node:fs")).writeFileSync(process.env.CPPT_LAYER_OUT, await main.generateAsync({ type: "uint8array" }));
	});
});
