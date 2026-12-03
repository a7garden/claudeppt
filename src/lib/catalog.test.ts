import { describe, expect, it } from "vitest";
import { childrenOf, EMPTY_CATALOG, flatTree, folderOf, forgetDirs, hideHosted, hostedOf, isStarred, moveFolder, newFolder, normCatalog, noteHosted, pathOf, place, removeFolder, renameFolder, setFolderIcon, star, within } from "./catalog";
import { merge } from "./settings";

/** 보고 ─ 2026 ─ 상반기 · 강의 */
const tree = () => {
	let c = newFolder(EMPTY_CATALOG, null, "보고", "a");
	c = newFolder(c, "a", "2026", "b");
	c = newFolder(c, "b", "상반기", "c");
	c = newFolder(c, null, "강의", "d");
	return c;
};

describe("catalog", () => {
	it("같은 자리의 같은 이름에는 번호를 붙인다", () => {
		let c = newFolder(EMPTY_CATALOG, null, "새 폴더", "x");
		c = newFolder(c, null, "새 폴더", "y");
		c = newFolder(c, "x", "새 폴더", "z");
		expect(c.folders.map((f) => f.name)).toEqual(["새 폴더", "새 폴더 2", "새 폴더"]);
		expect(renameFolder(c, "y", "새 폴더").folders.find((f) => f.id === "y")!.name).toBe("새 폴더 2");
	});

	it("나무 · 경로 · 이름 차례 (숫자는 숫자 차례)", () => {
		let c = tree();
		c = newFolder(c, null, "10. 회의", "e");
		c = newFolder(c, null, "2. 회의", "f");
		expect(childrenOf(c, null).map((f) => f.name)).toEqual(["2. 회의", "10. 회의", "강의", "보고"]);
		expect(pathOf(c, "c").map((f) => f.name)).toEqual(["보고", "2026", "상반기"]);
		expect(flatTree(c).map((x) => `${x.depth}${x.f.name}`)).toEqual(["02. 회의", "010. 회의", "0강의", "0보고", "12026", "2상반기"]);
	});

	it("폴더를 제 하위로는 옮기지 않는다", () => {
		const c = tree();
		expect(within(c, "c", "a")).toBe(true);
		expect(moveFolder(c, "a", "c")).toBe(c);
		expect(moveFolder(c, "a", "a")).toBe(c);
		expect(moveFolder(c, "c", "d").folders.find((f) => f.id === "c")!.parent).toBe("d");
		expect(moveFolder(c, "b", null).folders.find((f) => f.id === "b")!.parent).toBe(null);
	});

	it("덱 넣기 · 빼기는 경로 대소문자를 가리지 않는다", () => {
		let c = place(tree(), ["C:\\Decks\\A", "C:\\Decks\\B"], "b");
		expect(folderOf(c, "c:\\decks\\a")).toBe("b");
		c = place(c, ["c:\\decks\\a"], "d");
		expect(Object.keys(c.placed)).toHaveLength(2);
		expect(folderOf(c, "C:\\Decks\\A")).toBe("d");
		c = place(c, ["C:\\DECKS\\B"], null);
		expect(folderOf(c, "C:\\Decks\\B")).toBe(null);
	});

	it("폴더를 지우면 안의 덱 · 하위 폴더는 한 칸 위로 간다", () => {
		let c = place(tree(), ["D1"], "b");
		c = newFolder(c, "a", "상반기", "g"); // 하위 「상반기」가 올라오면 겹친다
		c = removeFolder(c, "b");
		expect(folderOf(c, "D1")).toBe("a");
		expect(childrenOf(c, "a").map((f) => f.name).sort()).toEqual(["상반기", "상반기 2"]);
		c = removeFolder(c, "a");
		expect(folderOf(c, "D1")).toBe(null);
		expect(c.folders.every((f) => f.parent === null)).toBe(true);
	});

	it("즐겨찾기 · 휴지통으로 보낸 덱 잊기", () => {
		let c = star(place(tree(), ["X"], "a"), ["X", "Y"], true);
		expect(isStarred(c, "x")).toBe(true);
		c = star(c, ["y"], false);
		expect(c.starred).toEqual(["X"]);
		c = forgetDirs(c, ["x"]);
		expect(c.starred).toEqual([]);
		expect(c.placed).toEqual({});
	});

	it("옛 설정 · 틀린 값을 걸러 낸다", () => {
		expect(merge({}).catalog).toEqual(EMPTY_CATALOG);
		const c = normCatalog({
			folders: [{ id: "a", name: "A", parent: "b" }, { id: "b", name: "B", parent: "a" }, { id: "c", name: "C", parent: "gone" }, { id: 3 }],
			placed: { D1: "a", D2: "gone", D3: 7 },
			starred: ["S", "s", 1],
			sort: "weird",
		});
		// 서로를 부모로 삼은 고리는 끊고, 없는 부모 · 없는 폴더를 가리키는 덱은 맨 위 · 미분류로
		expect(c.folders.some((f) => f.parent === null && (f.id === "a" || f.id === "b"))).toBe(true);
		expect(c.folders.find((f) => f.id === "c")!.parent).toBe(null);
		expect(c.placed).toEqual({ D1: "a" });
		expect(c.starred).toEqual(["s"]);
		expect(c.sort).toBe("opened");
		expect(c.hosted).toEqual({});
	});

	it("공유 기록: 사람은 먼저 온 차례로 겹치지 않게 모으고, 바뀐 것이 없으면 그대로 둔다", () => {
		let c = noteHosted(EMPTY_CATALOG, "C:\\Decks\\A", [], { on: 100 });
		expect(hostedOf(c, "c:\\decks\\a")).toEqual({ at: 100, people: [] });
		c = noteHosted(c, "c:\\decks\\a", ["김민수", " 이서연 ", "김민수"]);
		expect(Object.keys(c.hosted)).toEqual(["C:\\Decks\\A"]);
		expect(hostedOf(c, "C:\\Decks\\A")).toEqual({ at: 100, people: ["김민수", "이서연"] });
		expect(noteHosted(c, "C:\\Decks\\A", ["이서연", ""])).toBe(c);
		// 장부에서 채울 때의 때(at)는 기록이 없을 때만 쓴다
		expect(noteHosted(c, "C:\\Decks\\A", ["박지훈"], { at: 50 }).hosted["C:\\Decks\\A"].at).toBe(100);
		expect(hostedOf(noteHosted(c, "D:\\B", ["x"], { at: 50 }), "D:\\B")).toEqual({ at: 50, people: ["x"] });
		c = noteHosted(c, "C:\\Decks\\A", [], { on: 200 });
		expect(hostedOf(c, "C:\\Decks\\A")!.at).toBe(200);
		expect(forgetDirs(c, ["C:\\DECKS\\A"]).hosted).toEqual({});
	});

	it("공유 표시를 지우면 숨겨 두고, 장부에서 다시 채워도 숨긴 채다. 다시 공유를 켜면 보인다", () => {
		let c = hideHosted(noteHosted(EMPTY_CATALOG, "A", ["x"], { on: 1 }), ["a"]);
		expect(hostedOf(c, "A")).toBeUndefined();
		c = noteHosted(c, "A", ["y"], { at: 5 });
		expect(hostedOf(c, "A")).toBeUndefined();
		expect(c.hosted.A.people).toEqual(["x", "y"]);
		c = noteHosted(c, "A", [], { on: 9 });
		expect(hostedOf(c, "A")).toEqual({ at: 9, people: ["x", "y"] });
	});

	it("옛 설정 · 틀린 공유 기록을 걸러 낸다", () => {
		expect(normCatalog({ hosted: { A: { at: 1, people: ["x", "x", 3, " "] }, B: { people: [] }, C: 5, D: { at: 2, people: [], off: true } } }).hosted)
			.toEqual({ A: { at: 1, people: ["x"] }, D: { at: 2, people: [], off: true } });
	});

	it("폴더 아이콘은 이모지 한 개만 받는다", () => {
		let c = setFolderIcon(tree(), "a", "📊");
		expect(c.folders.find((f) => f.id === "a")!.icon).toBe("📊");
		expect(setFolderIcon(c, "a", "보고")).toBe(c);
		expect(setFolderIcon(c, "a", "📊")).toBe(c);
		c = setFolderIcon(c, "a", "🇰🇷");
		expect(c.folders.find((f) => f.id === "a")!.icon).toBe("🇰🇷");
		c = setFolderIcon(c, "a", null);
		expect("icon" in c.folders.find((f) => f.id === "a")!).toBe(false);
		const n = normCatalog({ folders: [{ id: "a", name: "A", parent: null, icon: "🌱" }, { id: "b", name: "B", parent: null, icon: "abc" }, { id: "c", name: "C", parent: null, icon: 5 }] });
		expect(n.folders.map((f) => f.icon)).toEqual(["🌱", undefined, undefined]);
	});
});
