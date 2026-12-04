import { describe, expect, it } from "vitest";
import { fitK, fitsSize, fitTemplate, NEW_SIZES, sameRatio, scaleTemplate, sizeIdOf, sizeOf, SIZES } from "./formats";
import { presets } from "./presets";
import { BASIC } from "./settings";
import { contentSize, enoughChange, parseTitle } from "./suggest";

describe("슬라이드 크기 (formats.ts)", () => {
	it("새 덱 크기는 모두 목록에 있고 id 가 겹치지 않는다", () => {
		expect(new Set(SIZES.map((s) => s.id)).size).toBe(SIZES.length);
		for (const id of NEW_SIZES) expect(sizeOf(id).id).toBe(id);
		expect(sizeOf("없는 크기").id).toBe("wide");
	});
	it("크기 → id 는 같은 크기를 먼저, 없으면 같은 비율", () => {
		expect(sizeIdOf({ w: 1080, h: 1080 })).toBe("square");
		expect(sizeIdOf({ w: 500, h: 500 })).toBe("square");
		expect(sizeIdOf({ w: 1920, h: 1080 })).toBe("wide");
		expect(sizeIdOf({ w: 1000, h: 300 })).toBeNull();
		expect(sameRatio({ w: 720, h: 1018 }, { w: 210, h: 297 })).toBe(true);
	});
	it("크기를 정한 템플릿은 같은 비율에서만, 원본 PPTX 는 와이드스크린에서만, 나머지는 어디서나", () => {
		const card = { size: { w: 1080, h: 1080 } };
		expect(fitsSize(card, { w: 1080, h: 1080 })).toBe(true);
		expect(fitsSize(card, { w: 1280, h: 720 })).toBe(false);
		expect(fitsSize({ original: "templates/a/source/original.pptx" }, { w: 1280, h: 720 })).toBe(true);
		expect(fitsSize({ original: "templates/a/source/original.pptx" }, { w: 1080, h: 1350 })).toBe(false);
		expect(fitsSize({}, { w: 720, h: 1280 })).toBe(true);
		const starter = [{ title: "표지", html: "<section></section>" }];
		expect(fitsSize({ starter }, { w: 1280, h: 720 })).toBe(true);
		expect(fitsSize({ starter }, { w: 794, h: 1123 })).toBe(false);
	});
	it("템플릿 글자 크기 · 여백을 짧은 변 비율만큼 맞춘다", () => {
		expect(fitTemplate(BASIC, { w: 1280, h: 720 })).toBe(BASIC);
		// 세로 9:16 은 짧은 변이 같아 그대로
		expect(fitTemplate(BASIC, { w: 720, h: 1280 })).toBe(BASIC);
		const sq = fitTemplate(BASIC, { w: 1080, h: 1080 });
		expect(sq.scale.body.size).toBeCloseTo(BASIC.scale.body.size * 1.5, 1);
		expect(sq.scale.display.weight).toBe(BASIC.scale.display.weight);
		expect(sq.margin).toBe(Math.round(BASIC.margin * 1.5));
		// 크기를 정한 템플릿은 그 크기 기준: 같은 크기면 그대로
		const card = presets("ko").find((p) => p.id === "rec-card-square")!;
		expect(fitTemplate(card, { w: 1080, h: 1080 })).toBe(card);
	});
	it("「슬라이드 크기」로 바꾼 덱은 theme.css 를 줄인 배율을 그대로 쓴다", () => {
		// 16:9 → 정사각 맞춤은 0.84배인데, 짧은 변 비율(1.5배)로 다시 재면 theme.css 와 어긋났다
		expect(fitK(BASIC, { w: 1080, h: 1080 })).toBeCloseTo(1.5, 3);
		const k = 1080 / 1280;
		expect(Math.abs(scaleTemplate(BASIC, k).scale.body.size - BASIC.scale.body.size * k)).toBeLessThanOrEqual(0.05 + 1e-9);
		expect(scaleTemplate(BASIC, 1)).toBe(BASIC);
	});
});

describe("크기별 샘플 템플릿 (2026.12.04)", () => {
	it("카드뉴스 · 세로 샘플은 크기를 정해 두고 그 크기에서만 고른다", () => {
		const ps = presets("ko");
		for (const [id, size] of [["rec-card-square", "square"], ["rec-card-45", "card45"], ["rec-story-916", "portrait"]] as const) {
			const p = ps.find((x) => x.id === id)!;
			expect(p.size, id).toEqual({ w: sizeOf(size).w, h: sizeOf(size).h });
			expect(fitsSize(p, sizeOf(size)), id).toBe(true);
			expect(fitsSize(p, sizeOf("wide")), id).toBe(false);
		}
	});
	it("시작 쪽이 그 크기 안에 놓인다", async () => {
		const { starterSlides } = await import("./starters");
		for (const id of ["rec-card-square", "rec-card-45", "rec-story-916"]) {
			const size = presets("ko").find((x) => x.id === id)!.size!;
			const list = starterSlides(id, "ko")!;
			expect(list.length, id).toBeGreaterThanOrEqual(4);
			for (const p of list) for (const m of p.html.matchAll(/left:(\d+)px;top:(\d+)px;width:(\d+)px;height:(\d+)px/g)) {
				const [x, y, w, h] = m.slice(1).map(Number);
				expect(x + w, `${id} ${p.title}`).toBeLessThanOrEqual(size.w);
				expect(y + h, `${id} ${p.title}`).toBeLessThanOrEqual(size.h);
			}
		}
	});
});

describe("새 덱 제목 제안 (suggest.ts)", () => {
	it("JSON 만 읽고 따옴표 · 끝 문장 부호를 걷는다", () => {
		expect(parseTitle('네.\n{"title":"「겨울철 산불 예방 수칙」."}')).toBe("겨울철 산불 예방 수칙");
		expect(parseTitle('{"title":"  2027   상반기 전략 "}')).toBe("2027 상반기 전략");
		expect(() => parseTitle('{"title":""}')).toThrow();
		expect(() => parseTitle("모르겠습니다")).toThrow();
	});
	it("글자 하나 고칠 때마다 다시 묻지 않는다", () => {
		const a = "겨울철 산불 예방 수칙을 카드뉴스로 만들어 줘";
		expect(enoughChange("", a)).toBe(true);
		expect(enoughChange(a, a)).toBe(false);
		expect(enoughChange(a, a + ".")).toBe(false);
		expect(enoughChange(a, a.slice(0, -1))).toBe(false);
		expect(enoughChange(a, a + " 대상은 등산객과 산 근처 주민이고 실제 사례를 넣어 줘")).toBe(true);
		expect(enoughChange(a, "여름철 " + a)).toBe(true);
	});
	it("내용이 길어지면 글자가 부드럽게 작아지고 15px 에서 멈춘다", () => {
		expect(contentSize("짧은 글").size).toBe(26);
		const mid = contentSize("가".repeat(320)), long = contentSize("가".repeat(5000));
		expect(mid.size).toBeLessThan(26);
		expect(mid.size).toBeGreaterThan(15);
		expect(long.size).toBe(15);
		expect(long.line).toBeGreaterThan(contentSize("").line);
		// 줄바꿈도 길이로 센다: 짧은 줄을 많이 쓴 글
		expect(contentSize("가\n".repeat(20)).size).toBeLessThan(26);
	});
});
