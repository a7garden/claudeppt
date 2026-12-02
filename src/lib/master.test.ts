// 슬라이드 마스터 — theme.css 를 읽어 값을 고치고 다시 쓰면, 고친 값만 바뀌고 나머지 서식 · Claude 가 더한 규칙은 남는다 (SlideMaster.tsx)
import { describe, expect, it } from "vitest";
import { rethemeCss, themeCss, themeVars } from "./deck";
import { normalizeTemplate, templateOf } from "./settings";

describe("마스터 읽기 · 쓰기", () => {
	it("고친 값만 바뀐다", () => {
		const base = normalizeTemplate(templateOf({ templates: [] } as any, undefined));
		const css = themeCss(base) + "\n.card { border-radius: var(--radius); }\n";
		const tpl = normalizeTemplate({ ...base, ...themeVars(css), name: base.name });
		const out = rethemeCss(css, { ...tpl, accent: "#0B6E4F", scale: { ...tpl.scale, title: { size: 52, weight: 800 } } });
		const v = themeVars(out);
		expect(v.accent).toBe("#0B6E4F");
		expect(v.scale?.title).toEqual({ size: 52, weight: 800 });
		expect(v.ink).toBe(tpl.ink);
		expect(v.scale?.body).toEqual(tpl.scale.body);
		expect(out).toContain(".card { border-radius: var(--radius); }");
		// 템플릿 구획은 하나만
		expect(out.match(/@template start/g)?.length).toBe(1);
	});
});

describe("템플릿으로 저장 — 레이아웃 목록", () => {
	it("차례 · 이름만 남기고 틀린 칸은 버린다 · 빈 목록은 없앤다", () => {
		const t = normalizeTemplate({ name: "회사", layoutList: [{ id: "title", name: "표지" }, { id: "Labc" }, { id: "../x" }, { name: "이름만" }], layouts: { Labc: "<section class=\"slide\" data-layout=\"Labc\"></section>" } });
		expect(t.layoutList).toEqual([{ id: "title", name: "표지" }, { id: "Labc" }]);
		expect(t.layouts?.Labc).toContain("Labc");
		expect("layoutList" in normalizeTemplate({ name: "빈", layoutList: [] })).toBe(false);
	});
});
