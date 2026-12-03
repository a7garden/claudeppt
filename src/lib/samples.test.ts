// 샘플 덱이 덱 폴더 꼴을 갖췄는지 — deck.json 이 가리키는 쪽 · 서식 · 라이브 문서 · 그림이 모두 묶여 있어야 깐 덱이 깨지지 않는다
import { describe, expect, it } from "vitest";
import { SAMPLES, sampleFiles } from "./samples";

describe("샘플 덱", () => {
	for (const id of SAMPLES) {
		it(id, async () => {
			const { text, bin } = sampleFiles(id);
			const rels = new Set([...text, ...bin].map((f) => f.rel));
			const deck = JSON.parse(await text.find((f) => f.rel === "deck.json")!.load());
			expect(deck.format).toBe("decko/1");
			expect(deck.title).toBeTruthy();
			expect(rels.has(deck.theme)).toBe(true);
			for (const s of deck.slides) {
				expect(rels.has(s.file)).toBe(true);
				const html = await text.find((f) => f.rel === s.file)!.load();
				// 쪽이 부르는 라이브 문서 · 그림도 함께 묶여 있어야 한다
				for (const [, ref] of html.matchAll(/src="\.\.\/((?:live|assets)\/[^"]+)"/g)) expect(rels.has(ref)).toBe(true);
			}
		});
	}
});
