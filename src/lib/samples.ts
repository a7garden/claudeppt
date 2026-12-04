// 샘플 덱 — 처음 설치하면 저장 폴더에 덱 세 벌을 깔아 둔다 (2026.12.03).
// 사용자: 「앱을 처음 설치하면 샘플로 몇 개의 피피티가 있게 하자. 아니면 이 덱코를 설명하는 덱이 기본으로 하나 있어도 되고」.
//   덱 파일은 src/samples/<id>/ 에 덱 폴더 꼴 그대로 두고 빌드에 묶는다. 글꼴(2MB)은 묶지 않고 깔 때 덱마다 넣는다(embedFont).
//   한 번만 깐다 : settings.samples 를 켠 뒤로는 다시 깔지 않는다. 그러지 않으면 사용자가 지운 샘플이 다음에 켤 때 되살아난다.
//   덱이 이미 있는 저장 폴더(업데이트한 사용자)에는 깔지 않고 표시만 켠다. 샘플 글이 한국어뿐이라 한국어 화면에서만 깐다.
//
//   SAMPLES       까는 차례 — 마지막에 쓴 덱이 처음 화면 맨 앞에 서므로 둘러보기를 끝에 둔다
//   sampleFiles   샘플 하나의 파일들 (덱 폴더 안 경로 → 읽는 함수)
//   seedSamples   저장 폴더에 깐다. 같은 이름의 덱 폴더가 있으면 그 샘플은 건너뛴다
//   maybeSeed     처음 화면이 덱 목록을 읽을 때 부른다 — 깔았으면 true
import { api, join } from "./api";
import { embedFont, safeName } from "./deck";
import { useSettings } from "./settings";

type Load = () => Promise<string>;
const TEXT = import.meta.glob("../samples/*/**/*.{json,css,html}", { query: "?raw", import: "default" }) as Record<string, Load>;
const BIN = import.meta.glob("../samples/*/**/*.png", { query: "?url", import: "default" }) as Record<string, Load>;

export const SAMPLES = ["sales-review", "city-forest", "decko-tour"] as const;

export function sampleFiles(id: string) {
	const pre = `../samples/${id}/`;
	const pick = (m: Record<string, Load>) => Object.entries(m).filter(([k]) => k.startsWith(pre)).map(([k, load]) => ({ rel: k.slice(pre.length), load }));
	return { text: pick(TEXT), bin: pick(BIN) };
}

export async function seedSamples(library: string): Promise<string[]> {
	const made: string[] = [];
	for (const id of SAMPLES) {
		const { text, bin } = sampleFiles(id);
		const deckFile = text.find((f) => f.rel === "deck.json");
		if (!deckFile) continue;
		const deck = await deckFile.load();
		const dir = join(library, safeName(JSON.parse(deck).title));
		if (await api.exists(dir, "deck.json").catch(() => false)) continue;
		await api.vcsInit(dir);
		for (const f of text) if (f !== deckFile) await api.writeText(dir, f.rel, await f.load());
		for (const f of bin) await api.writeBytes(dir, f.rel, new Uint8Array(await (await fetch(await f.load())).arrayBuffer()));
		await embedFont(dir);
		// deck.json 을 마지막에 쓴다 : 처음 화면은 deck.json 이 있는 폴더만 덱으로 읽어, 쓰다 만 샘플이 덱으로 보이지 않는다
		await api.writeText(dir, "deck.json", deck);
		await api.commit(dir, "샘플");
		made.push(dir);
	}
	return made;
}

/** 처음 한 번만 — 덱이 하나도 없는 저장 폴더에 샘플을 깐다. 표시는 깔기 전에 켜서, 창이 여럿 떠도 한 창만 깐다 */
export async function maybeSeed(libCount: number): Promise<boolean> {
	const st = useSettings.getState();
	try {
		if (!st.loaded || st.s.samples || !st.s.library) return false;
		st.set((s) => ({ ...s, samples: true }));
		if (libCount || st.s.lang !== "ko") return false;
		return (await seedSamples(st.s.library).catch(() => [])).length > 0;
	} finally {
		seedDone();
	}
}

/** 이 창에서 처음 maybeSeed 가 끝났다(깔았든 건너뛰었든) (2026.12.04).
 *  둘러보기 덱은 마지막에 깔린다. 처음 설정의 「둘러보기로 시작」을 바로 누르면 아직 없어, 덱 대신 처음 화면 따라 하기가 떴다 */
let seedDone = () => {};
export const seeded = new Promise<void>((r) => { seedDone = r; });
