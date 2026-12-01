// @vitest-environment happy-dom
// 구역 — 슬라이드를 옮기고 지워도 구역이 이어지는지 · PPTX 구역 XML (내보내기 · 가져오기)
import { describe, expect, it } from "vitest";
import type { SlideRef } from "./deck";
import { addSection, moveIds, moveSection, normalize, putSections, ranges, readSections, removeIds, removeSection, sectionXml } from "./sections";

const S = (...ids: string[]): SlideRef[] => ids.map((id) => ({ id, file: `slides/${id}.html` }));
const ids = (s: SlideRef[]) => s.map((x) => x.id).join("");
const view = (slides: SlideRef[], secs: { name: string; start: string }[] | undefined) => ranges(slides, secs).map((r) => `${r.name}:${slides.slice(r.from, r.to).map((x) => x.id).join("")}`).join(" ");

describe("구역 범위", () => {
	const slides = S("a", "b", "c", "d", "e");
	const secs = [{ name: "가", start: "a" }, { name: "나", start: "c" }];
	it("다음 구역 앞까지가 한 구역", () => expect(view(slides, secs)).toBe("가:ab 나:cde"));
	it("없는 슬라이드 · 겹친 시작은 걷고 첫 구역은 첫 슬라이드부터", () => {
		expect(normalize(slides, [{ name: "가", start: "b" }, { name: "나", start: "zz" }, { name: "다", start: "b" }])).toEqual([{ name: "가", start: "a" }]);
		expect(normalize(slides, [])).toBeUndefined();
	});
	it("처음 만드는 구역이 첫 슬라이드가 아니면 앞을 기본 구역으로", () => {
		expect(view(slides, addSection(slides, undefined, 2, "새", "기본"))).toBe("기본:ab 새:cde");
		expect(view(slides, addSection(slides, undefined, 0, "새", "기본"))).toBe("새:abcde");
	});
});

describe("슬라이드 옮기기 · 지우기", () => {
	const slides = S("a", "b", "c", "d", "e");
	const secs = [{ name: "가", start: "a" }, { name: "나", start: "c" }];
	it("옮긴 슬라이드는 놓인 자리의 구역에 든다", () => {
		const r = moveIds(slides, secs, ["e"], 1);
		expect(ids(r.slides)).toBe("aebcd");
		expect(view(r.slides, r.sections)).toBe("가:aeb 나:cd");
	});
	it("구역 시작을 옮기면 그 구역의 다음 슬라이드가 시작이 된다", () => {
		const r = moveIds(slides, secs, ["c"], 0);
		expect(view(r.slides, r.sections)).toBe("가:cab 나:de");
	});
	it("여러 개를 원래 차례대로", () => {
		const r = moveIds(slides, secs, ["d", "a"], 5);
		expect(ids(r.slides)).toBe("bcead");
		expect(view(r.slides, r.sections)).toBe("가:b 나:cead");
	});
	it("구역의 슬라이드를 모두 지우면 구역도 없어진다", () => {
		const r = removeIds(slides, secs, ["a", "b"]);
		expect(view(r.slides, r.sections)).toBe("나:cde");
		expect(view(removeIds(slides, secs, ["c"]).slides, removeIds(slides, secs, ["c"]).sections)).toBe("가:ab 나:de");
	});
});

describe("구역 옮기기 · 없애기", () => {
	const slides = S("a", "b", "c", "d", "e");
	const secs = [{ name: "가", start: "a" }, { name: "나", start: "c" }, { name: "다", start: "e" }];
	it("구역째 옮긴다", () => {
		const r = moveSection(slides, secs, "c", -1);
		expect(ids(r.slides)).toBe("cdabe");
		expect(view(r.slides, r.sections)).toBe("나:cd 가:ab 다:e");
	});
	it("없앤 구역의 슬라이드는 앞 구역에 (첫 구역이면 다음 구역에)", () => {
		expect(view(slides, removeSection(slides, secs, "c"))).toBe("가:abcd 다:e");
		expect(view(slides, removeSection(slides, secs, "a"))).toBe("나:abcd 다:e");
	});
});

describe("PPTX 구역", () => {
	it("sldId 를 구역마다 묶고 extLst 끝에 넣는다", () => {
		const slides = S("a", "b", "c");
		const x = sectionXml(ranges(slides, [{ name: "가 & 나", start: "a" }, { name: "다", start: "c" }]), ["256", "257", "258"]);
		expect(x).toContain(`<p14:section name="가 &amp; 나" id="{`);
		expect(x).toContain(`<p14:sldIdLst><p14:sldId id="256"/><p14:sldId id="257"/></p14:sldIdLst>`);
		const pres = `<p:presentation><p:sldIdLst/></p:presentation>`;
		const once = putSections(pres, x);
		expect(once).toBe(`<p:presentation><p:sldIdLst/><p:extLst>${x}</p:extLst></p:presentation>`);
		// 다시 넣으면 바꾼다 (둘이 되지 않는다)
		expect(putSections(once, x).match(/p14:sectionLst /g)?.length).toBe(1);
		// GUID 꼴 (PowerPoint 가 id 를 GUID 로 읽는다)
		expect(/id="\{[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\}"/.test(x)).toBe(true);
	});
});

describe("PPTX 구역 가져오기", () => {
	it("내보낸 구역을 다시 읽는다 (이름 · sldId)", () => {
		const slides = S("a", "b", "c");
		const x = sectionXml(ranges(slides, [{ name: "가 & 나", start: "a" }, { name: "다", start: "c" }]), ["256", "257", "258"]);
		const pres = putSections(`<p:presentation xmlns:p="urn:p"><p:sldIdLst/></p:presentation>`, x);
		const doc = new DOMParser().parseFromString(pres, "application/xml");
		expect(readSections(doc)).toEqual([{ name: "가 & 나", ids: ["256", "257"] }, { name: "다", ids: ["258"] }]);
	});
});
