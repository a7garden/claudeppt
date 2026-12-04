// @vitest-environment happy-dom
// 머리글/바닥글 — 날짜 꼴 · 쪽마다의 값 · PowerPoint 필드로 바꾸기
import { describe, expect, it } from "vitest";
import type { Deck } from "./deck";
import { putFields, putNotesHf } from "./exportPptx";
import { dateText, firstNumOf, handoutMasterXml, hfOf, notesHfOf, putFirstNum, putHandoutMaster, putNotesMasterHf, putNotesSlideHf, slideIndex, slideRefKey, slideRefs } from "./headerFooter";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";

describe("날짜 꼴", () => {
	// 2026.12.01 이 PC 의 PowerPoint 가 lang="ko-KR" 필드 datetime1 ~ 13 을 2026-12-01(화) 12:13:22 에 그린 글
	const PPT = [
		"2026-12-01", "2026년 12월 1일 화요일", "단기 4359년 12월 1일", "2026년 12월 1일", "2026/12/1", "2026년 12월", "단기 4359년 12월",
		"26년 12월 1일 12시 13분 22초", "2026년 12월 1일 오후 12시 13분", "12:13", "12:13:22", "오후 12시 13분", "오후 12시 13분 22초",
	];
	it("한국어 꼴은 PowerPoint 가 그린 글과 같다", () => {
		const d = new Date(2026, 11, 1, 12, 13, 22);
		expect(PPT.map((_, k) => dateText(k + 1, d, "ko-KR"))).toEqual(PPT);
	});
	it("오전 · 12시", () => {
		expect(dateText(12, new Date(2026, 0, 2, 0, 5), "ko-KR")).toBe("오전 12시 5분");
		expect(dateText(12, new Date(2026, 0, 2, 9, 5), "en-US")).toBe("9:05 AM");
	});
});

const deck = (over: Partial<Deck> = {}): Deck => ({
	format: "decko/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "",
	slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html" }, { id: "c", file: "c.html", hf: {} }],
	hf: { num: true, footer: "회사 이름", notTitle: true, date: { auto: true, fmt: 4, lang: "ko-KR" } },
	...over,
});

describe("쪽 파일 자리", () => {
	it("같은 파일은 앞쪽을 가리키고, 없는 파일은 -1", () => {
		const d = deck({ slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html" }, { id: "a2", file: "a.html" }] });
		expect(slideIndex(d, "b.html")).toBe(1);
		expect(slideIndex(d, "a.html")).toBe(0);
		expect(slideIndex(d, "nope.html")).toBe(-1);
		expect(slideIndex(d, "b.html")).toBe(1);
	});
	it("메모만 바뀌면 쪽 열쇠가 같고, 제목이 바뀌면 다르다", () => {
		const a = deck({ slides: [{ id: "a", file: "a.html", title: "제목\n둘", notes: "1" }] });
		const b = deck({ slides: [{ id: "a", file: "a.html", title: "제목\n둘", notes: "2" }] });
		const c = deck({ slides: [{ id: "a", file: "a.html", title: "다른", notes: "1" }] });
		expect(slideRefKey(a)).toBe(slideRefKey(b));
		expect(slideRefKey(a)).not.toBe(slideRefKey(c));
		expect(slideRefs(slideRefKey(a))).toEqual([{ id: "a", file: "a.html", title: "제목\n둘" }]);
		expect(slideRefs("")).toEqual([]);
		expect(slideRefs(slideRefKey(a))).toBe(slideRefs(slideRefKey(b)));
	});
});

describe("쪽마다의 값", () => {
	const d = new Date(2026, 11, 1);
	it("번호는 쪽 차례 · 제목 슬라이드(첫 쪽)는 뺀다 · 쪽만 다르게 둔 값이 이긴다", () => {
		expect(hfOf(deck(), 0, d)).toBeNull();
		expect(hfOf(deck(), 1, d)).toEqual({ date: "2026년 12월 1일", dateField: { fmt: 4, lang: "ko-KR" }, num: "2", footer: "회사 이름" });
		expect(hfOf(deck(), 2, d)).toBeNull();
	});
	it("고정 날짜는 필드가 아니라 글", () => {
		const v = hfOf(deck({ hf: { date: { auto: false, fmt: 1, lang: "ko-KR", text: "2026년 상반기" } } }), 0, d);
		expect(v).toEqual({ date: "2026년 상반기" });
	});
});

describe("PowerPoint 필드", () => {
	const run = (t: string) => `<a:r><a:rPr lang="en-US" sz="1050" dirty="0"><a:solidFill><a:srgbClr val="888888"/></a:solidFill></a:rPr><a:t>${t}</a:t></a:r>`;
	it("표지 글 조각을 필드로 — 서식은 그대로, 언어는 필드 꼴의 언어", () => {
		const xml = `<a:p>${run("__DECKO_FLD_0__")}</a:p><a:p>${run("회사 이름")}</a:p><a:p>${run("__DECKO_FLD_1__")}</a:p>`;
		const out = putFields(xml, [{ type: "datetime4", lang: "ko-KR", text: "2026년 12월 1일" }, { type: "slidenum", lang: "ko-KR", text: "7" }], 6);
		expect(out).toContain(`type="datetime4"><a:rPr lang="ko-KR" sz="1050" dirty="0"><a:solidFill><a:srgbClr val="888888"/></a:solidFill></a:rPr><a:t>2026년 12월 1일</a:t></a:fld>`);
		expect(out).toContain(`type="slidenum"><a:rPr lang="ko-KR"`);
		expect(out).toContain(run("회사 이름"));
		expect(out).not.toContain("__DECKO_FLD_");
		// 필드 id 는 GUID 꼴이고 겹치지 않는다
		const ids = [...out.matchAll(/<a:fld id="(\{[0-9A-F-]{36}\})"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(2);
	});
});

describe("메모 및 유인물 (인쇄)", () => {
	it("켠 칸만 · 날짜는 꼴대로 · 번호는 장 번호", () => {
		const now = new Date(2026, 11, 1, 9, 5, 0);
		expect(notesHfOf({ header: " 사업 보고 ", num: true, footer: null, date: { auto: true, fmt: 4, lang: "ko-KR" } }, 3, now))
			.toEqual({ header: "사업 보고", date: dateText(4, now, "ko-KR"), num: "3" });
		expect(notesHfOf({ date: { auto: false, fmt: 1, lang: "ko-KR", text: "대외비" }, footer: "시선아이티" }, 1, now)).toEqual({ date: "대외비", footer: "시선아이티" });
		expect(notesHfOf({}, 2, now)).toEqual({});
	});
});

describe("슬라이드 시작 번호", () => {
	const d = new Date(2026, 11, 1);
	it("번호는 시작 번호부터 센다 · 틀린 값은 1", () => {
		expect(hfOf(deck({ firstNum: 0 }), 1, d)?.num).toBe("1");
		expect(hfOf(deck({ firstNum: 10 }), 1, d)?.num).toBe("11");
		expect(firstNumOf({ firstNum: -3 })).toBe(1);
		expect(firstNumOf({ firstNum: 2.5 })).toBe(1);
		expect(firstNumOf({})).toBe(1);
	});
	it("presentation.xml firstSlideNum — 1 이면 걷는다", () => {
		const pres = `<p:presentation xmlns:p="p" saveSubsetFonts="1"><p:sldIdLst/></p:presentation>`;
		const five = putFirstNum(pres, 5);
		expect(five).toContain(`<p:presentation firstSlideNum="5" xmlns:p="p"`);
		expect(putFirstNum(five, 7).match(/firstSlideNum/g)).toHaveLength(1);
		expect(putFirstNum(five, 1)).toBe(pres);
	});
});

describe("PPTX 메모 · 유인물 마스터", () => {
	const now = new Date(2026, 11, 2, 9, 0, 0);
	const hf = { header: "사업 보고", footer: "시선 & 동료", num: false, date: { auto: true, fmt: 4, lang: "ko-KR" as const } };
	const sp = (type: string, idx = "") => `<p:sp><p:nvSpPr><p:cNvPr id="${idx || 2}" name="x"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle><a:lvl1pPr/></a:lstStyle><a:p><a:r><a:t>OLD</a:t></a:r></a:p></p:txBody></p:sp>`;
	it("메모 마스터 — 켠 칸에 글 · 필드, 끈 칸은 <p:hf> 로 감춘다", () => {
		const xml = `<p:notesMaster><p:cSld><p:spTree>${sp("hdr")}${sp("dt", "1")}${sp("body", "3")}${sp("ftr", "4")}${sp("sldNum", "5")}</p:spTree></p:cSld><p:clrMap bg1="lt1"/><p:notesStyle/></p:notesMaster>`;
		const out = putNotesMasterHf(xml, hf, now);
		expect(out).toContain("<a:t>사업 보고</a:t>");
		expect(out).toContain("<a:t>시선 &amp; 동료</a:t>");
		expect(out).toContain(`type="datetime4"><a:rPr lang="ko-KR" altLang="en-US"/><a:t>2026년 12월 2일</a:t>`);
		// 본문 · 끈 번호 칸은 그대로
		expect(out.match(/OLD/g)).toHaveLength(2);
		expect(out).toContain(`<p:clrMap bg1="lt1"/><p:hf hdr="1" ftr="1" dt="1" sldNum="0"/><p:notesStyle/>`);
		// 두 번 넣어도 <p:hf> 는 하나
		expect(putNotesMasterHf(out, hf, now).match(/<p:hf\b/g)).toHaveLength(1);
	});
	it("메모 쪽 — 켠 칸의 개체 틀을 두고 번호 칸은 걷는다", () => {
		const xml = `<p:notes><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/></p:nvGrpSpPr>${sp("sldImg", "")}${sp("body", "3")}${sp("sldNum", "10")}</p:spTree></p:cSld></p:notes>`;
		const out = putNotesSlideHf(xml, { ...hf, num: true }, 12, now);
		expect(out).toContain(`<p:ph type="hdr" sz="quarter"/>`);
		expect(out).toContain(`<p:ph type="dt" idx="1"/>`);
		expect(out).toContain(`<p:ph type="ftr" sz="quarter" idx="4"/>`);
		expect(out).toContain(`type="slidenum"><a:rPr lang="ko-KR" altLang="en-US"/><a:t>12</a:t>`);
		expect(out).not.toContain(`idx="10"`);
		const ids = [...out.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(ids.length);
		expect(putNotesSlideHf(xml, { num: false }, 1, now)).not.toContain("sldNum");
	});
	it("유인물 마스터 · presentation.xml 차례", () => {
		const hm = handoutMasterXml(hf, { cx: 6858000, cy: 9144000 }, now);
		expect(hm).toContain(`<p:ph type="ftr" sz="quarter" idx="2"/>`);
		expect(hm).toContain(`<a:off x="3884613" y="8685213"/>`);
		expect(hm).toContain(`<p:hf hdr="1" ftr="1" dt="1" sldNum="0"/></p:handoutMaster>`);
		const pres = `<p:presentation><p:sldMasterIdLst><p:sldMasterId/></p:sldMasterIdLst><p:sldIdLst/><p:notesMasterIdLst><p:notesMasterId r:id="rId9"/></p:notesMasterIdLst><p:sldSz/></p:presentation>`;
		// 스키마 차례 — pptxgenjs 자리(sldIdLst 뒤)에 두면 PowerPoint 가 메모 · 유인물 마스터를 읽지 않는다
		expect(putHandoutMaster(pres, "rId12")).toBe(`<p:presentation><p:sldMasterIdLst><p:sldMasterId/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId9"/></p:notesMasterIdLst><p:handoutMasterIdLst><p:handoutMasterId r:id="rId12"/></p:handoutMasterIdLst><p:sldIdLst/><p:sldSz/></p:presentation>`);
	});
	it("pptxgenjs 파일에 넣기 — 유인물 마스터 · 관계 · 내용 형식 · 시작 번호", async () => {
		const p = new PptxGenJS();
		p.defineLayout({ name: "D", width: 1280 / 96, height: 720 / 96 });
		p.layout = "D";
		p.addSlide().addNotes("메모");
		p.addSlide();
		const zip = await JSZip.loadAsync((await p.write({ outputType: "uint8array" })) as Uint8Array);
		await putNotesHf(zip, { ...deck(), slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html" }], firstNum: 3, hfNotes: { ...hf, num: true } });
		const pres = await zip.file("ppt/presentation.xml")!.async("string");
		expect(pres).toContain(`firstSlideNum="3"`);
		expect(pres).toContain(`<p:notesSz cx="6858000" cy="9144000"/>`);
		expect(pres.indexOf("<p:handoutMasterIdLst>")).toBe(pres.indexOf("</p:notesMasterIdLst>") + "</p:notesMasterIdLst>".length);
		expect(pres.indexOf("<p:notesMasterIdLst>")).toBeLessThan(pres.indexOf("<p:sldIdLst>"));
		// 메모 마스터는 슬라이드 마스터와 다른 테마 파일을 쓴다
		expect(await zip.file("ppt/notesMasters/_rels/notesMaster1.xml.rels")!.async("string")).not.toContain("theme1.xml");
		const rId = /<p:handoutMasterId r:id="(rId\d+)"/.exec(pres)![1];
		expect(await zip.file("ppt/_rels/presentation.xml.rels")!.async("string")).toContain(`Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/handoutMaster" Target="handoutMasters/handoutMaster1.xml"`);
		const ct = await zip.file("[Content_Types].xml")!.async("string");
		expect(ct).toContain(`/ppt/handoutMasters/handoutMaster1.xml`);
		const theme = /handoutMaster1.xml.rels/.test(Object.keys(zip.files).join(" ")) && await zip.file("ppt/handoutMasters/_rels/handoutMaster1.xml.rels")!.async("string");
		const t = /theme\/(theme\d+\.xml)/.exec(theme || "")![1];
		expect(zip.file(`ppt/theme/${t}`)).toBeTruthy();
		expect(ct).toContain(`/ppt/theme/${t}`);
		expect(await zip.file("ppt/notesSlides/notesSlide2.xml")!.async("string")).toContain("<a:t>4</a:t>");
		if (process.env.DECKO_HF_OUT) (await import("node:fs")).writeFileSync(process.env.DECKO_HF_OUT, await zip.generateAsync({ type: "uint8array" }));
	});
});
