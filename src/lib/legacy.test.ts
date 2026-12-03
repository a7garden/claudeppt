import { describe, expect, it } from "vitest";
import { asNew, exportedHtml, link, moveStorage, toolName, withOld } from "./legacy";

describe("옛 이름에서 옮기기", () => {
	it("화면 저장소의 옛 칸을 decko.* 로 옮긴다 · 새 칸이 있으면 새 것을 둔다", () => {
		const m = new Map<string, string>([["claudeppt.ribbonTab", "home"], ["cppt.pageGuides", "1"], ["claudeppt.grid", "old"], ["decko.grid", "new"], ["other", "x"], ["claudeppt.remote.settings", '{"url":"claudeppt://abc/j/t"}']]);
		const store = { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } as Storage;
		moveStorage(store);
		expect(Object.fromEntries(m)).toEqual({ "decko.ribbonTab": "home", "decko.pageGuides": "1", "decko.grid": "new", other: "x", "decko.remote.settings": '{"url":"decko://abc/j/t"}' });
	});

	it("옛 확장자를 새 것처럼 가린다", () => {
		expect(asNew("C:/a/분기 보고.cppt")).toBe("C:/a/분기 보고.decko");
		expect(asNew("t.CTPL")).toBe("t.deckot");
		expect(asNew("x.cppx")).toBe("x.deckox");
		expect(asNew("a.cpptb")).toBe("a.cpptb");
		expect(withOld(["decko", "pdf"])).toEqual(["decko", "pdf", "cppt"]);
	});

	it("옛 초대 링크 · 도구 이름", () => {
		expect(link(" claudeppt://abc/j/tok")).toBe(" decko://abc/j/tok");
		expect(link("https://x/j/t")).toBe("https://x/j/t");
		expect(toolName("mcp__cppt__look")).toBe("mcp__decko__look");
		expect(toolName("Read")).toBe("Read");
	});

	it("옛 앱이 내보낸 HTML 을 새 꼴로 읽는다", () => {
		const old = '<meta name="generator" content="ClaudePPT"><script type="application/json" id="cppt-res">["a"]</script><script type="application/json" id="cppt-slides">[{"html":"<img src=__CPPTR0__><script>window.cpptReady=p</script>"}]</script>';
		expect(exportedHtml(old)).toBe('<meta name="generator" content="Decko"><script type="application/json" id="decko-res">["a"]</script><script type="application/json" id="decko-slides">[{"html":"<img src=__DECKOR0__><script>window.deckoReady=p</script>"}]</script>');
		expect(exportedHtml("<p>cppt-res</p>")).toBe("<p>cppt-res</p>");
	});
});
