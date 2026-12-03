// 옛 이름에서 옮기기 (2026.12.03). ClaudePPT(줄여 cppt)를 Decko 로 바꾸며 옛 이름으로 남은 것을 읽는다. 데이터 폴더 · 덱은 Rust 쪽 legacy.rs 가 옮긴다.
//   화면 저장소   localStorage 의 claudeppt.* · cppt.* 칸을 decko.* 로 옮긴다. main.tsx 가 다른 모듈보다 먼저 들인다(모듈을 읽을 때 저장소를 보는 곳이 있다)
//   옛 파일       .cppt(덱) · .ctpl(템플릿) · .cppx(추가 기능)을 새 확장자와 같게 받는다 · 옛 앱이 내보낸 HTML 한 파일을 가져온다
//   옛 이름       claudeppt://… 초대 링크 · Claude 세션 기록의 옛 도구 이름(mcp__cppt__*)
// 옛 이름은 이 파일과 legacy.rs 에만 둔다. 모두 옮겨 간 뒤 두 파일과 부르는 곳을 지운다.

const OLD_KEYS = ["claudeppt.", "cppt."];

/** 옛 칸을 새 칸으로. 새 칸이 이미 있으면 새 것을 둔다 */
export function moveStorage(store: Storage) {
	const keys: string[] = [];
	for (let i = 0; i < store.length; i++) keys.push(store.key(i)!);
	for (const k of keys) {
		const old = OLD_KEYS.find((p) => k.startsWith(p));
		if (!old) continue;
		const v = store.getItem(k);
		const to = "decko." + k.slice(old.length);
		if (v != null && store.getItem(to) == null) store.setItem(to, v.replace(/claudeppt:\/\//gi, "decko://"));
		store.removeItem(k);
	}
}
try { moveStorage(localStorage); } catch {}

/** 옛 확장자 → 새 확장자 */
const OLD_EXT: Record<string, string> = { cppt: "decko", ctpl: "deckot", cppx: "deckox" };

/** 꼴을 가릴 때 쓰는 경로. 옛 확장자를 새 것으로 바꿔 읽는다 (파일 이름은 그대로 쓴다) */
export const asNew = (path: string) => path.replace(/\.(cppt|ctpl|cppx)$/i, (_, e: string) => "." + OLD_EXT[e.toLowerCase()]);

/** 파일 고르기 거르개에 옛 확장자를 더한다. 이름표에는 새 확장자만 보인다 */
export const withOld = (exts: readonly string[]) => [...exts, ...Object.keys(OLD_EXT).filter((o) => exts.includes(OLD_EXT[o]))];

/** 옛 초대 링크(claudeppt://…)를 새 꼴로 */
export const link = (s: string) => s.replace(/^(\s*)claudeppt:/i, "$1decko:");

/** Claude 세션 기록의 옛 턴 도구 이름 (mcp__cppt__look → mcp__decko__look) */
export const toolName = (name: string) => (name.startsWith("mcp__cppt__") ? "mcp__decko__" + name.slice("mcp__cppt__".length) : name);

/** 옛 앱이 내보낸 HTML 한 파일. 표시와 자리표 이름만 다르다 (exportHtml.ts viewerHtml) */
export const exportedHtml = (text: string) =>
	/<meta name="generator" content="ClaudePPT">/i.test(text)
		? text
			.replace(/<meta name="generator" content="ClaudePPT">/i, '<meta name="generator" content="Decko">')
			.replace(/id="cppt-(res|slides)"/g, 'id="decko-$1"')
			.replace(/__CPPTR(\d+)__/g, "__DECKOR$1__")
			.replace(/cpptReady/g, "deckoReady")
			.replace(/cpptPoster/g, "deckoPoster")
			.replace(/__cpptLive/g, "__deckoLive")
			.replace(/data-cppt-/g, "data-decko-")
		: text;
