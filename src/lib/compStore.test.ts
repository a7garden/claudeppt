// @vitest-environment happy-dom
// 컴포넌트 — 만들고, 다른 쪽에 붙인 사본이 원본을 따라오며, 반영 · 되돌리기 · 분리 · 지우기가 되돌리기 한 걸음씩이다 (npm test)
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
vi.mock("./api", () => ({
	api: new Proxy({
		readText: async (_d: string, f: string) => { if (!files.has(f)) throw new Error("none"); return files.get(f)!; },
		writeText: async (_d: string, f: string, t: string) => void files.set(f, t),
	} as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (async () => null) }),
	deckUrl: () => "",
}));

import { useDeck } from "./store";
import { compFile } from "./components";

const page = (body: string) => `<!doctype html>\n<html><head></head><body><section class="slide">${body}</section></body></html>\n`;
const CARD = `<div class="card" style="position:absolute;left:40px;top:60px;width:300px;background:#F3F4F6"><h3>첫째</h3><p>하나</p></div>`;
const st = () => useDeck.getState();
const q = (f: string, sel: string) => [...new DOMParser().parseFromString(files.get(f)!, "text/html").querySelectorAll(sel)] as HTMLElement[];

describe("컴포넌트 store", () => {
	beforeEach(() => {
		files.clear();
		files.set("s/1.html", page(CARD));
		files.set("s/2.html", page(`<p>빈 쪽</p>`));
		const deck = { format: "1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "", slides: [{ id: "a", file: "s/1.html" }, { id: "b", file: "s/2.html" }] };
		files.set("deck.json", JSON.stringify(deck));
		useDeck.setState({ dir: "D", deck: deck as never });
	});

	it("만들기 → 다른 쪽에 사본 → 원본 반영이 모든 사본을 맞추고, 되돌리기 한 번에 함께 돌아간다", async () => {
		const id = (await st().compMake("a", [0], { name: "카드", w: 300, h: 120 }))!;
		expect(id).toMatch(/^c[a-z0-9]+$/);
		expect(st().deck!.components).toEqual([{ id, name: "카드", w: 300, h: 120 }]);
		expect(files.get(compFile(id))).toContain(`data-comp="${id}"`);
		// 다른 쪽에 붙인 사본 — 글과 자리만 다르다
		const copy = q("s/1.html", ".card")[0].outerHTML.replace("첫째", "둘째").replace("left: 40px", "left: 500px").replace("left:40px", "left:500px");
		files.set("s/2.html", page(copy));
		// 1쪽 인스턴스의 바탕을 바꾸고 원본에 반영한다
		files.set("s/1.html", files.get("s/1.html")!.replace("#F3F4F6", "#222222"));
		const before2 = files.get("s/2.html");
		expect(await st().compPush("a", [0, 0])).toBe(1);
		const c2 = q("s/2.html", ".card")[0];
		expect(c2.style.background).toContain("#222222");
		expect(c2.querySelector("h3")!.textContent).toBe("둘째");
		expect(c2.style.left).toBe("500px");
		// 원본 파일과 2쪽이 한 걸음으로 돌아간다
		await st().undo();
		expect(files.get("s/2.html")).toBe(before2);
		expect(files.get(compFile(id))).not.toContain("#222222");
	});

	it("Claude 가 원본 파일만 고쳐도 맞추기가 사본을 따라오게 한다", async () => {
		const id = (await st().compMake("a", [0], {}))!;
		expect(st().deck!.components![0].name).toBe("컴포넌트 1");
		files.set(compFile(id), files.get(compFile(id))!.replace("<h3", `<h3 class="t-title"`));
		expect(await st().compSync()).toBe(1);
		expect(q("s/1.html", "h3")[0].className).toBe("t-title");
		expect(q("s/1.html", "h3")[0].textContent).toBe("첫째");
		expect(await st().compSync()).toBe(0);
	});

	it("되돌리기 · 분리 · 지우기", async () => {
		const id = (await st().compMake("a", [0], { name: "카드" }))!;
		files.set("s/1.html", files.get("s/1.html")!.replace("첫째", "바꾼 글"));
		await st().compReset("a", [0, 0]);
		expect(q("s/1.html", "h3")[0].textContent).toBe("첫째");
		await st().compDetach("a", [0]);
		expect(files.get("s/1.html")).not.toContain("data-comp");
		// 다시 만들고, 목록에서 지우면 인스턴스가 모두 보통 개체가 된다
		const id2 = (await st().compMake("a", [0], { name: "카드" }))!;
		expect(id2).not.toBe(id);
		await st().compRemove(id2);
		expect(st().deck!.components!.some((c) => c.id === id2)).toBe(false);
		expect(files.get("s/1.html")).not.toContain("data-comp");
		// 이미 인스턴스 안이면 만들지 않는다
		await st().compMake("a", [0], {});
		expect(await st().compMake("a", [0, 0], {})).toBeNull();
	});

	it("여러 개를 골라 만들면 창이 묶은 그룹이 원본이 되고, 되돌리기 한 번에 묶기 전으로 돌아간다", async () => {
		const two = page(`<div style="position:absolute;left:40px;top:60px;width:80px;height:80px;background:#ccc"></div><p style="position:absolute;left:140px;top:80px">설명</p>`);
		files.set("s/1.html", two);
		const deck0 = files.get("deck.json");
		// 창이 보내는 묶기 편집 (rt.js groupSel): 마지막 것 뒤에 그룹을 넣고 고른 것들을 지운다
		const g = `<div data-group="" style="position:absolute;left:40px;top:60px;width:140px;height:80px"><div style="position:absolute;left:0px;top:0px;width:80px;height:80px;background:#ccc"></div><p style="position:absolute;left:100px;top:20px">설명</p></div>`;
		await st().applyDirect("a", [], { t: "batch", ops: [{ path: [1], op: { t: "after", html: g } }, { path: [0], op: { t: "remove" } }, { path: [0], op: { t: "remove" } }] });
		expect(q("s/1.html", ".slide > *")).toHaveLength(1);
		const id = (await st().compMake("a", [0], { name: "묶음", join: true }))!;
		expect(files.get(compFile(id))).toContain("data-group");
		expect(q("s/1.html", "[data-comp]")[0].querySelector("p")!.getAttribute("data-slot")).toBe("t1");
		await st().undo();
		expect(files.get("s/1.html")).toBe(two);
		expect(files.get("deck.json")).toBe(deck0);
	});
});
