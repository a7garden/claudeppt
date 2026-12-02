// @vitest-environment happy-dom
// 그림 픽셀 효과 (picEffects.ts) — 배경 제거 · 꾸밈 효과 · 쪽 HTML 값 · 되쓰기 (npm test)
import { describe, expect, it } from "vitest";
import { applyOpText } from "./edits";
import { ARTISTIC, artistic, backgroundMask, bgParse, bgText, type Px, picFileName, removeBackground } from "./picEffects";

/** w×h 그림 — 바탕 색 위에 가운데 네모 */
function card(w: number, h: number, bg: number[], fg: number[], box = [0.3, 0.3, 0.7, 0.7]) {
	const d = new Uint8ClampedArray(w * h * 4);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const inside = x >= box[0] * w && x < box[2] * w && y >= box[1] * h && y < box[3] * h;
		d.set([...(inside ? fg : bg), 255], (y * w + x) * 4);
	}
	return { data: d, width: w, height: h } as Px;
}
const alpha = (p: Px, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

describe("배경 제거", () => {
	it("가장자리와 이어진 바탕을 지우고 가운데 물체는 남긴다", () => {
		const p = card(60, 40, [250, 250, 250], [200, 30, 30]);
		const out = removeBackground(p, { tol: 25, marks: [] });
		expect(alpha(out, 0, 0)).toBe(0);
		expect(alpha(out, 59, 39)).toBe(0);
		expect(alpha(out, 30, 20)).toBe(255);
		// 원본은 그대로
		expect(alpha(p, 0, 0)).toBe(255);
	});
	it("허용 오차 안의 비슷한 색(바탕의 얼룩)도 함께 지우고, 밖의 색은 남긴다", () => {
		const p = card(40, 40, [250, 250, 250], [235, 235, 235]);
		expect(alpha(removeBackground(p, { tol: 25, marks: [] }), 20, 20)).toBe(0);
		expect(alpha(removeBackground(p, { tol: 0, marks: [] }), 20, 20)).toBe(255);
	});
	it("보관할 영역 붓은 지우지 않고 넘어가지도 않는다", () => {
		const p = card(40, 40, [250, 250, 250], [245, 245, 245]);
		const keep = removeBackground(p, { tol: 25, marks: [{ keep: true, r: 0.05, pts: [0.5, 0.5] }] });
		expect(alpha(keep, 20, 20)).toBeGreaterThan(0);
		expect(alpha(keep, 0, 0)).toBe(0);
	});
	it("제거할 영역 붓은 가장자리와 떨어진 섬도 지운다", () => {
		// 빨간 바탕 · 흰 테두리 없이 가운데 파란 섬: 섬은 가장자리와 이어지지 않는다
		const p = card(40, 40, [200, 30, 30], [30, 30, 200]);
		expect(alpha(removeBackground(p, { tol: 25, marks: [] }), 20, 20)).toBe(255);
		const out = removeBackground(p, { tol: 25, marks: [{ keep: false, r: 0.02, pts: [0.5, 0.5] }] });
		expect(alpha(out, 20, 20)).toBe(0);
		expect(alpha(out, 13, 13)).toBe(0);
	});
	it("가장자리의 주된 색이 아닌 테두리 조각(가장자리에 닿은 피사체)은 씨앗이 되지 않는다", () => {
		// 왼쪽 위 구석에 닿은 빨간 물체 — 가장자리의 5% 아래
		const p = card(100, 100, [250, 250, 250], [200, 30, 30], [0, 0, 0.04, 0.04]);
		const m = backgroundMask(p, { tol: 25, marks: [] });
		expect(m[0]).toBe(0);
		expect(m[99 * 100 + 99]).toBe(1);
	});
});

describe("꾸밈 효과", () => {
	const p = card(48, 32, [40, 120, 200], [240, 200, 60]);
	for (const k of ARTISTIC) it(`${k} — 크기 · 투명도는 그대로, 픽셀은 바뀌고 같은 값이면 같은 결과`, () => {
		const a = artistic(p, k), b = artistic(p, k);
		expect(a.width).toBe(48);
		expect(a.data.length).toBe(p.data.length);
		expect(a.data).toEqual(b.data);
		expect(a.data.some((v, i) => v !== p.data[i])).toBe(true);
		for (let i = 3; i < a.data.length; i += 4) expect(a.data[i]).toBe(255);
	});
	it("연필 회색조는 흑백", () => {
		const a = artistic(p, "pencilGrayscale");
		for (let i = 0; i < a.data.length; i += 4) expect(a.data[i]).toBe(a.data[i + 2]);
	});
	it("선 그리기는 단색 면을 희게, 경계를 어둡게", () => {
		const a = artistic(card(60, 60, [255, 255, 255], [0, 0, 0]), "lineDrawing");
		expect(a.data[(5 * 60 + 5) * 4]).toBe(255);
		expect(a.data[(30 * 60 + 18) * 4]).toBeLessThan(128);
	});
});

describe("쪽 HTML 값", () => {
	it("배경 제거 값은 1/1000 정수로 적고 되읽는다", () => {
		const t = bgText({ tol: 30, marks: [{ keep: true, r: 0.02, pts: [0.1234, 0.5, 0.2, 0.6] }] });
		expect(t).toBe(`{"tol":30,"marks":[[1,20,123,500,200,600]]}`);
		expect(bgParse(t)).toEqual({ tol: 30, marks: [{ keep: true, r: 0.02, pts: [0.123, 0.5, 0.2, 0.6] }] });
		expect(bgParse("x")).toBeNull();
		expect(bgParse(null)).toBeNull();
	});
	it("결과 파일 이름은 원본 이름 + 효과 + 값 해시", () => {
		const a = picFileName("../assets/사진%201.jpg", "glass", null);
		expect(a).toMatch(/^assets\/사진_1-glass-[0-9a-z]+\.png$/);
		expect(picFileName("../assets/사진%201.jpg", "glass", null)).toBe(a);
		expect(picFileName("../assets/사진%201.jpg", "cement", null)).not.toBe(a);
		expect(picFileName("../assets/a.png", null, `{"tol":25,"marks":[]}`)).toMatch(/^assets\/a-nobg-/);
	});
});

describe("만든 그림으로 바꾸기 되쓰기 (edits.ts attr)", () => {
	const SRC = `<!doctype html><html><body><section class="slide"><img src="../assets/a.jpg" style="position:absolute"></section></body></html>`;
	it("src · 원본 · 값을 쓰고, 원본으로 돌아가면 걷는다", () => {
		const on = applyOpText(SRC, [0], { t: "attr", attrs: { src: "../assets/a-glass-x1.png", "data-pic-orig": "../assets/a.jpg", "data-pic-bg": null, "data-pic-fx": "glass" } })!;
		expect(on).toContain(`src="../assets/a-glass-x1.png"`);
		expect(on).toContain(`data-pic-fx="glass"`);
		const off = applyOpText(on, [0], { t: "attr", attrs: { src: "../assets/a.jpg", "data-pic-orig": null, "data-pic-bg": null, "data-pic-fx": null } })!;
		expect(off).toContain(`src="../assets/a.jpg"`);
		expect(off).not.toContain("data-pic");
	});
	it("프레젠테이션 assets/ 밖 주소 · 스크립트 주소는 그림 주소 · 원본으로 받지 않는다", () => {
		for (const bad of ["https://x.example/t.png", "javascript:alert(1)", "//x.example/a.png", "data:text/html,<b>", "../assets/../../x.png"])
			for (const k of ["src", "data-pic-orig"]) expect(applyOpText(SRC, [0], { t: "attr", attrs: { [k]: bad } }), `${k} ${bad}`).toBeNull();
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { src: "../assets/%EC%82%AC%EC%A7%84-glass-x1.png", "data-pic-orig": "../assets/a.jpg" } })).not.toBeNull();
		// 원본을 함께 적지 않는 src 바꾸기(그림 서식 밖)는 받지 않는다 — 확대/축소 그림만 따로 허락한다
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { src: "../assets/b.png" } })).toBeNull();
	});
});
