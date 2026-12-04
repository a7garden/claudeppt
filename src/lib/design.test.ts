// @vitest-environment happy-dom
// 디자인 — 슬라이드 크기 맞춤 · 변형 구획 (design.ts)
import { describe, expect, it } from "vitest";
import { colorVariants, fitPlan, fitSlideHtml, resizeThemeCss, scaleStyle, variantOf, variantPart, withoutVariants } from "./design";

describe("슬라이드 크기", () => {
	it("맞춤은 작은 쪽, 최대화는 큰 쪽 배율 · 가운데로", () => {
		expect(fitPlan({ w: 1280, h: 720 }, { w: 960, h: 720 }, "fit")).toEqual({ k: 0.75, dx: 0, dy: 90 });
		expect(fitPlan({ w: 1280, h: 720 }, { w: 960, h: 720 }, "max")).toEqual({ k: 1, dx: -160, dy: 0 });
		expect(fitPlan({ w: 960, h: 720 }, { w: 1280, h: 720 }, "fit")).toEqual({ k: 1, dx: 160, dy: 0 });
	});
	it("style 길이만 배율대로 · 맨 위 상자는 옮긴다 · 괄호 안 ; 는 나누지 않는다", () => {
		expect(scaleStyle("position:absolute;left:100px;top:40px;width:400px;font-size:20px;color:#333;opacity:.5", 0.5, { dx: 10, dy: 90 }))
			.toBe("position:absolute;left:60px;top:110px;width:200px;font-size:10px;color:#333;opacity:.5");
		const bg = "background:url(data:image/png;base64,AAA) 0 0/10px;padding:8px 12px";
		expect(scaleStyle(bg, 0.5)).toBe("background:url(data:image/png;base64,AAA) 0 0/10px;padding:4px 6px");
		expect(scaleStyle("left:6%;width:88%", 0.5, { dx: 10, dy: 0 })).toBe("left:6%;width:88%");
	});
	it("쪽 HTML — 안쪽 요소는 배율만, .slide 밑 절대 위치만 옮긴다", () => {
		const src = `<!doctype html>\n<html><head></head><body><section class="slide"><div style="position:absolute;left:100px;top:100px"><p style="margin-top:20px">a</p></div></section></body></html>`;
		const out = fitSlideHtml(src, 0.75, 0, 90);
		expect(out).toContain(`style="position:absolute;left:75px;top:165px"`);
		expect(out).toContain(`style="margin-top:15px"`);
		expect(fitSlideHtml(src, 1, 0, 0)).toBe(src);
	});
	it("쪽 안 <style> 규칙도 — 맨 위 요소만 가리키는 절대 위치 규칙은 옮기고, 안쪽 규칙은 배율만", () => {
		const src = `<!doctype html>\n<html><head><style>.card{position:absolute;left:80px;top:200px;width:400px} .card p{margin:0 0 8px} .slide{width:1280px}</style></head><body><section class="slide"><div class="card"><p>a</p></div></section></body></html>`;
		const out = fitSlideHtml(src, 0.75, 0, 90);
		expect(out).toContain(".card{position:absolute;left:60px;top:240px;width:300px}");
		expect(out).toContain(".card p{margin:0 0 6px}");
		expect(out).toContain(".slide{width:1280px}");
	});
	it("theme.css — .slide 크기 · 글자 크기 · 여백 변수", () => {
		const css = `:root { --fs-title: 40px; --margin: 64px; --radius: 12px; }\n.slide {\n\tposition: relative;\n\twidth: 1280px;\n\theight: 720px;\n\tfont-size: 24px;\n}`;
		const out = resizeThemeCss(css, { w: 960, h: 720 }, 0.75);
		expect(out).toContain("width: 960px;");
		expect(out).toContain("--fs-title: 30px;");
		expect(out).toContain("--margin: 48px;");
		expect(out).toContain("--radius: 9px;");
		expect(out).toContain("font-size: 18px;");
		expect(resizeThemeCss(css, { w: 960, h: 720 })).toContain("--fs-title: 40px;");
	});
});

describe("변형", () => {
	it("구획을 끝에 넣고 · 바꾸고 · 걷는다", () => {
		const css = `:root { --ink: #111111; }`;
		const a = variantPart(css, "color", ":root { --accent: #FF0000; }");
		expect(variantOf(a, "color")).toBe(":root { --accent: #FF0000; }");
		const b = variantPart(a, "color", ":root { --accent: #00FF00; }");
		expect(b.match(/@variant-color start/g)).toHaveLength(1);
		expect(variantOf(b, "color")).toContain("#00FF00");
		expect(variantPart(b, "color", null).trim()).toBe(css);
		expect(withoutVariants(variantPart(b, "bg", ".slide { background: red; }")).trim()).toBe(css);
	});
	it("색 변형 넷 — 원래는 구획 없음, 어두운 바탕은 바탕 · 글 색을 맞바꾼다", () => {
		const v = colorVariants({ ink: "#111111", paper: "#FFFFFF", accent: "#E5482D", palette: ["#2B6CB0", "#2F855A"] });
		expect(v.map((x) => x.id)).toEqual(["orig", "accent", "dark", "soft"]);
		expect(v[0].body).toBeNull();
		expect(v[1].body).toContain("--accent: #2B6CB0;");
		expect(v[1].body).toContain("--c2: #E5482D;");
		expect(v[2].body).toContain("--paper: #111111;");
		expect(v[2].body).toContain("--ink: #FFFFFF;");
	});
});
