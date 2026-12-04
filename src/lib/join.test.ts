import { describe, expect, it } from "vitest";
import { join } from "./api";

describe("join", () => {
	it("Windows 경로는 역슬래시로 잇는다", () => {
		expect(join("C:\\Users\\a\\Decko", "덱", "deck.json")).toBe("C:\\Users\\a\\Decko\\덱\\deck.json");
		expect(join("C:/Users/a/", "/덱/")).toBe("C:\\Users\\a\\덱\\");
	});
	it("macOS · Linux 경로는 슬래시로 잇는다", () => {
		expect(join("/Users/a/Decko", "덱", "deck.json")).toBe("/Users/a/Decko/덱/deck.json");
		expect(join("/Users/a/Decko/", "", "assets")).toBe("/Users/a/Decko/assets");
	});
});
