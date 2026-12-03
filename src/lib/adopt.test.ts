// @vitest-environment happy-dom
// 붙인 사진을 assets 로 들이기 (adopt.ts) — 쪽 글에서 첨부 경로 찾기 · 들일 이름 짓기 · 경로 바꾸기, 요청문의 안내 (prompt.ts)
import { describe, expect, it } from "vitest";
import { assetNames, attachedRefs, rewriteRefs } from "./adopt";
import { PICTURE_NOTE, turnPrompt } from "./prompt";

const A = ".claudeppt/attach/mx6w5bii8c3-13_표지.png";
const B = ".claudeppt/attach/mx6w5bij0k1-05_대장.jpg";

describe("첨부 경로 찾기", () => {
	it("src · CSS url · 앞의 ../ 가 빠진 것을 모두 찾고, 같은 경로는 한 번만", () => {
		const html = `<img src="../${A}"><div style="background:url(../${B})"></div><img src="${A}">`;
		expect(attachedRefs(html)).toEqual([A, B]);
	});
	it("사진이 아닌 첨부(글 · PDF)와 assets 경로는 뺀다", () => {
		const html = `<a href="../.claudeppt/attach/abc123def-구성안.md"></a><img src="../assets/x.png"><img src="../.claudeppt/attach/abc123def-a.pdf">`;
		expect(attachedRefs(html)).toEqual([]);
	});
});

describe("들일 이름", () => {
	it("붙인 때 앞머리를 떼고 원래 이름으로", () => {
		expect([...assetNames([A, B], () => false).values()]).toEqual(["13_표지.png", "05_대장.jpg"]);
	});
	it("assets 에 이미 있거나 이번에 겹치면 번호를 붙인다 (덮지 않는다)", () => {
		const twin = ".claudeppt/attach/mzzzzzzzzzz-13_표지.png";
		const names = assetNames([A, twin], (n) => n === "13_표지.png");
		expect(names.get(A)).toBe("13_표지-2.png");
		expect(names.get(twin)).toBe("13_표지-3.png");
	});
});

describe("경로 바꾸기", () => {
	it("들인 것만 ../assets/ 로 바꾸고 나머지 글은 그대로", () => {
		const html = `<img src="../${A}" alt="표지">\n<img src="../.claudeppt/attach/qqqqqqqqqq-없는것.png">`;
		const out = rewriteRefs(html, new Map([[A, "13_표지.png"]]));
		expect(out).toBe(`<img src="../assets/${encodeURI("13_표지.png")}" alt="표지">\n<img src="../.claudeppt/attach/qqqqqqqqqq-없는것.png">`);
	});
	it("CSS url 안도 바꾼다", () => {
		expect(rewriteRefs(`background:url(../${B})`, new Map([[B, "05_대장.jpg"]]))).toBe(`background:url(../assets/${encodeURI("05_대장.jpg")})`);
	});
});

describe("요청문 안내", () => {
	it("사람이 붙인 사진이 있으면 쓰는 법을 붙인다", () => {
		expect(turnPrompt("표지에 넣어 줘", [], null, [A])).toContain(PICTURE_NOTE);
	});
	it("글 첨부 · 앱이 만든 표시 그림 · 스케치만 있으면 붙이지 않는다", () => {
		const p = turnPrompt("고쳐 줘", [], null, [".claudeppt/attach/abc123def-구성안.md", ".claudeppt/attach/marks-s1-x.png", ".claudeppt/attach/sketch-s1-x.png"]);
		expect(p).not.toContain(PICTURE_NOTE);
	});
});
