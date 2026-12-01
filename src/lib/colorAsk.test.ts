import { describe, expect, it } from "vitest";
import { parsePick } from "./colorAsk";

describe("Claude 답 읽기", () => {
	it("앞뒤 글이 붙어도 JSON 만 읽는다", () => {
		expect(parsePick('좋습니다.\n{"seed":"#1d4ed8","harmony":"mono","why":"신뢰감"}')).toEqual({ seed: "#1D4ED8", harmony: "mono", why: "신뢰감" });
	});
	it("모르는 배색은 균형으로 둔다", () => {
		expect(parsePick('{"seed":"#0F766E","harmony":"triadic"}').harmony).toBe("balanced");
	});
	it("색이 없거나 꼴이 틀리면 버린다", () => {
		expect(() => parsePick('{"seed":"blue"}')).toThrow();
		expect(() => parsePick("모르겠습니다")).toThrow();
	});
});
