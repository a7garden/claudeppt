// 「삽입 › 아이콘」 목록 (icons.ts) — 늘린 아이콘이 이름 · 묶음 · 그림 꼴을 지키는지
import { describe, expect, it } from "vitest";
import { findIcons, ICONS, iconSvg } from "./icons";

describe("아이콘 목록", () => {
	it("600개가 넘고 이름이 겹치지 않는다", () => {
		expect(ICONS.length).toBeGreaterThan(600);
		expect(new Set(ICONS.map((r) => r[1])).size).toBe(ICONS.length);
	});
	it("묶음은 정한 열한 가지이고 한 묶음은 한 자리에 모여 있다", () => {
		const order = ICONS.map((r) => r[0]).filter((g, i, a) => i === 0 || a[i - 1] !== g);
		expect(order).toEqual(["사람 · 조직", "문서 · 사무", "데이터 · 차트", "소통", "돈 · 거래", "시간 · 장소", "자연 · 환경", "기술 · 보안", "의료 · 안전", "표시 · 상태", "화살표"]);
	});
	it("그림은 Lucide 의 기본 도형만 쓰고 한국어 낱말이 있다", () => {
		for (const [, name, ko, en, inner] of ICONS) {
			expect(ko.trim(), name).not.toBe("");
			expect(en.trim(), name).not.toBe("");
			const tags = [...inner.matchAll(/<(\w+)/g)].map((m) => m[1]);
			expect(tags.length, name).toBeGreaterThan(0);
			for (const t of tags) expect(["path", "circle", "rect", "line", "polyline", "polygon", "ellipse"], `${name} ${t}`).toContain(t);
			// 닫는 꼴 — 쪽 HTML 에 그대로 들어가므로 열린 채 남으면 뒤 요소를 삼킨다
			expect(inner.match(/<\w+/g)!.length, name).toBe(inner.match(/\/>/g)!.length);
		}
	});
	it("한국어 · 영어로 찾는다", () => {
		expect(findIcons("산불").map((r) => r[1])).toContain("flame-kindling");
		expect(findIcons("재활용").map((r) => r[1])).toContain("recycle");
		expect(findIcons("drone").map((r) => r[1])).toContain("drone");
	});
	it("쪽에 넣는 svg 는 currentColor 선 그림", () => {
		const s = iconSvg("x", "<path d=\"M0 0\"/>");
		expect(s).toContain(`data-icon="x"`);
		expect(s).toContain(`stroke="currentColor"`);
	});
});
