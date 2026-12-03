// 처음 화면의 폴더 · 즐겨찾기 (2026.12.02).
//   폴더는 앱 안의 분류다 — 디스크의 덱 폴더는 옮기지 않는다. 덱 폴더는 git 저장소이고 다른 창 · 공유 · 최근 목록이 그 경로를 쥐고 있어,
//   끌 때마다 폴더를 옮기면 열린 창이 길을 잃는다. 저장 폴더 밖의 덱(최근에 연 것)도 같은 폴더에 넣을 수 있다.
//   설정(settings.json)에 담아 창끼리 맞춘다 (settings.ts 의 settings-changed). 경로는 대소문자를 가리지 않고 견준다 (Windows).
//
//   Catalog       폴더 목록 · 덱 → 폴더 · 즐겨찾기 · 정렬
//   normCatalog   옛 설정 · 틀린 값 걸러 내기 (settings merge)
//   폴더 나무      childrenOf · pathOf · within · flatTree
//   바꾸기         newFolder · renameFolder · setFolderIcon · removeFolder · moveFolder · place · star  — 모두 새 Catalog 를 돌려준다 (시험이 부른다)
//   공유 기록      hostedOf · noteHosted · hideHosted (2026.12.03)
// 2026.12.03 : 이 PC 에서 공유한 덱 · 함께 쓴 사람을 남긴다 (hosted): 처음 화면 카드의 사람 표시 · 「내가 공유함」.
//   채우는 곳은 둘이다. 공유를 켜고 사람이 들어올 때(collab.ts noteShared), 처음 화면을 열 때 덱마다 둔 초대 장부(collab.rs collab_books).
//   장부만 읽지 않는 까닭: 장부는 내보낸 기기를 지우고, 아무도 안 들어온 공유는 파일로 남지 않을 수 있다.
//   「공유 표시 지우기」는 지우지 않고 숨긴다(off): 지우면 다음에 처음 화면을 열 때 장부에서 다시 채워진다. 다시 공유를 켜면 다시 보인다
// 2026.12.03 : 폴더마다 아이콘(이모지 한 개)을 단다. 없으면 폴더 그림이다. 노션의 페이지 아이콘처럼 나무 · 타일 · 제목에서 폴더를 눈으로 가린다.

export interface Folder { id: string; name: string; parent: string | null; icon?: string }
export type Sort = "opened" | "modified" | "name";
/** 공유한 기록. at: 마지막으로 공유한 때 · people: 함께 쓴 사람 이름(먼저 온 차례) · off: 카드 메뉴로 표시를 지웠다 */
export interface Hosted { at: number; people: string[]; off?: boolean }
export interface Catalog {
	folders: Folder[];
	/** 덱 폴더 경로 → 폴더 id. 없으면 미분류 */
	placed: Record<string, string>;
	/** 즐겨찾기한 덱 폴더 경로 */
	starred: string[];
	sort: Sort;
	/** 덱 폴더 경로 → 이 PC 에서 공유한 기록 */
	hosted: Record<string, Hosted>;
}

export const EMPTY_CATALOG: Catalog = { folders: [], placed: {}, starred: [], sort: "opened", hosted: {} };
/** 사람 이름은 이만큼만 남긴다: 회의실 링크로 수십 명이 들어와도 설정 파일이 불지 않게. 카드에는 셋까지만 보인다 */
const PEOPLE_MAX = 12;
const SORTS: Sort[] = ["opened", "modified", "name"];

export const keyOf = (dir: string) => dir.toLowerCase();

export function normCatalog(v: any): Catalog {
	const folders: Folder[] = Array.isArray(v?.folders)
		? v.folders.filter((f: any) => typeof f?.id === "string" && typeof f?.name === "string").map((f: any) => ({ id: f.id, name: f.name.slice(0, 80), parent: typeof f.parent === "string" ? f.parent : null, ...(okIcon(f.icon) ? { icon: f.icon } : {}) }))
		: [];
	const ids = new Set(folders.map((f) => f.id));
	// 지워진 부모를 가리키면 맨 위로 — 고리(서로를 부모로)도 끊는다
	for (const f of folders) if (f.parent && (!ids.has(f.parent) || loops(folders, f))) f.parent = null;
	const placed: Record<string, string> = {};
	if (v?.placed && typeof v.placed === "object") for (const [d, id] of Object.entries(v.placed)) if (typeof id === "string" && ids.has(id)) placed[d] = id;
	const starred = Array.isArray(v?.starred) ? [...new Map(v.starred.filter((d: any) => typeof d === "string" && d).map((d: string) => [keyOf(d), d])).values()] as string[] : [];
	const hosted: Record<string, Hosted> = {};
	if (v?.hosted && typeof v.hosted === "object") {
		for (const [d, h] of Object.entries<any>(v.hosted)) {
			if (!d || typeof h?.at !== "number") continue;
			const people = Array.isArray(h.people) ? [...new Set<string>(h.people.filter((p: any) => typeof p === "string" && p.trim()).map((p: string) => p.trim().slice(0, 40)))].slice(0, PEOPLE_MAX) : [];
			hosted[d] = h.off === true ? { at: h.at, people, off: true } : { at: h.at, people };
		}
	}
	return { folders, placed, starred, sort: SORTS.includes(v?.sort) ? v.sort : "opened", hosted };
}

/** 아이콘은 이모지 한 개. 이어 붙인 이모지(사람 + 노트북 · 국기)도 한 개라 길이는 넉넉히 본다. 글자가 섞이면 이름과 헷갈려 받지 않는다 */
export const okIcon = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x) && !/[\p{L}\s]/u.test(x);

function loops(all: Folder[], f: Folder) {
	const seen = new Set<string>([f.id]);
	for (let p = f.parent; p; p = all.find((x) => x.id === p)?.parent ?? null) {
		if (seen.has(p)) return true;
		seen.add(p);
	}
	return false;
}

/** 이름순 — 사람이 붙인 번호(「2. 보고」 · 「10. 회의」)가 숫자 차례로 서게 */
const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name, undefined, { numeric: true });
export const childrenOf = (c: Catalog, parent: string | null) => c.folders.filter((f) => f.parent === parent).sort(byName);

/** 맨 위부터 그 폴더까지 */
export function pathOf(c: Catalog, id: string | null): Folder[] {
	const out: Folder[] = [];
	for (let f = c.folders.find((x) => x.id === id); f; f = c.folders.find((x) => x.id === f!.parent)) out.unshift(f);
	return out;
}

/** id 가 anc 이거나 그 아래에 있는가 — 폴더를 제 하위 폴더로 옮기지 못하게 */
export const within = (c: Catalog, id: string | null, anc: string) => pathOf(c, id).some((f) => f.id === anc);

/** 펼친 차례대로 (메뉴 「폴더로 이동」) — depth 는 들여쓰기 */
export function flatTree(c: Catalog, parent: string | null = null, depth = 0): { f: Folder; depth: number }[] {
	return childrenOf(c, parent).flatMap((f) => [{ f, depth }, ...flatTree(c, f.id, depth + 1)]);
}

export const folderOf = (c: Catalog, dir: string): string | null => {
	const k = keyOf(dir);
	for (const [d, id] of Object.entries(c.placed)) if (keyOf(d) === k) return id;
	return null;
};
export const isStarred = (c: Catalog, dir: string) => c.starred.some((d) => keyOf(d) === keyOf(dir));

/** 폴더 · 즐겨찾기에 든 덱 경로 — 저장 폴더 밖에 있어도 목록에 읽어 온다 */
export const knownDirs = (c: Catalog) => [...Object.keys(c.placed), ...c.starred];

/** 같은 자리에 같은 이름이 있으면 「이름 2」 */
export function freeName(c: Catalog, parent: string | null, name: string, skip?: string) {
	const taken = new Set(childrenOf(c, parent).filter((f) => f.id !== skip).map((f) => f.name.toLowerCase()));
	if (!taken.has(name.toLowerCase())) return name;
	for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`;
}

export const folderId = () => "f" + Math.random().toString(36).slice(2, 9);

export function newFolder(c: Catalog, parent: string | null, name: string, id = folderId()): Catalog {
	return { ...c, folders: [...c.folders, { id, name: freeName(c, parent, name), parent }] };
}

export function renameFolder(c: Catalog, id: string, name: string): Catalog {
	const f = c.folders.find((x) => x.id === id);
	const nm = name.trim().slice(0, 80);
	if (!f || !nm || nm === f.name) return c;
	return { ...c, folders: c.folders.map((x) => (x.id === id ? { ...x, name: freeName(c, x.parent, nm, id) } : x)) };
}

/** 아이콘을 바꾼다 (null 이면 떼어 내 폴더 그림으로) */
export function setFolderIcon(c: Catalog, id: string, icon: string | null): Catalog {
	const f = c.folders.find((x) => x.id === id);
	if (!f || (icon ?? undefined) === f.icon || (icon && !okIcon(icon))) return c;
	return { ...c, folders: c.folders.map((x) => { if (x.id !== id) return x; const { icon: _, ...rest } = x; return icon ? { ...rest, icon } : rest; }) };
}

/** 폴더를 지운다 — 안의 덱 · 하위 폴더는 지우지 않고 한 칸 위로 올린다. 폴더는 분류일 뿐이라 덱을 잃지 않게 */
export function removeFolder(c: Catalog, id: string): Catalog {
	const f = c.folders.find((x) => x.id === id);
	if (!f) return c;
	const placed = { ...c.placed };
	for (const [d, x] of Object.entries(placed)) if (x === id) { if (f.parent) placed[d] = f.parent; else delete placed[d]; }
	let folders = c.folders.filter((x) => x.id !== id).map((x) => (x.parent === id ? { ...x, parent: f.parent } : x));
	// 올라간 하위 폴더 이름이 위에 있던 것과 겹치면 번호를 붙인다
	const mid: Catalog = { ...c, folders };
	folders = folders.map((x) => (x.parent === f.parent && c.folders.find((y) => y.id === x.id)?.parent === id ? { ...x, name: freeName(mid, f.parent, x.name, x.id) } : x));
	return { ...c, folders, placed };
}

/** 폴더를 다른 폴더 아래로 (null 이면 맨 위). 제 자신 · 제 하위로는 옮기지 않는다 */
export function moveFolder(c: Catalog, id: string, parent: string | null): Catalog {
	const f = c.folders.find((x) => x.id === id);
	if (!f || f.parent === parent || (parent && within(c, parent, id))) return c;
	return { ...c, folders: c.folders.map((x) => (x.id === id ? { ...x, parent, name: freeName(c, parent, x.name, id) } : x)) };
}

/** 덱들을 폴더에 넣는다 (null 이면 미분류로) */
export function place(c: Catalog, dirs: string[], folder: string | null): Catalog {
	const ks = new Set(dirs.map(keyOf));
	const placed = Object.fromEntries(Object.entries(c.placed).filter(([d]) => !ks.has(keyOf(d))));
	if (folder) for (const d of dirs) placed[d] = folder;
	return { ...c, placed };
}

export function star(c: Catalog, dirs: string[], on: boolean): Catalog {
	const ks = new Set(dirs.map(keyOf));
	const rest = c.starred.filter((d) => !ks.has(keyOf(d)));
	return { ...c, starred: on ? [...dirs, ...rest] : rest };
}

const hostedKey = (c: Catalog, dir: string) => Object.keys(c.hosted).find((d) => keyOf(d) === keyOf(dir));

/** 이 PC 에서 공유한 기록: 없거나 표시를 지웠으면 undefined */
export const hostedOf = (c: Catalog, dir: string): Hosted | undefined => {
	const k = hostedKey(c, dir);
	const h = k ? c.hosted[k] : undefined;
	return h && !h.off ? h : undefined;
};

/** 함께 쓴 사람을 더한다(people) · 공유를 새로 켰으면 그때(on). on 이 있으면 지운 표시도 되살린다.
 *  기록이 없으면 at 으로 새로 만든다(장부에서 채울 때는 장부의 때 · 접속 소식이면 지금).
 *  바뀐 것이 없으면 같은 Catalog 를 돌려준다: 접속 소식 · 처음 화면 열기마다 설정 파일을 다시 쓰지 않게 */
export function noteHosted(c: Catalog, dir: string, people: string[], opt: { on?: number; at?: number } = {}): Catalog {
	const key = hostedKey(c, dir) ?? dir;
	const cur = c.hosted[key];
	const add = [...new Set(people.map((p) => p.trim().slice(0, 40)))].filter((p) => p && !cur?.people.includes(p));
	const all = [...(cur?.people ?? []), ...add].slice(0, PEOPLE_MAX);
	if (cur && opt.on === undefined && (!add.length || all.length === cur.people.length)) return c;
	const next: Hosted = { at: opt.on ?? cur?.at ?? opt.at ?? Date.now(), people: all };
	if (cur?.off && opt.on === undefined) next.off = true;
	return { ...c, hosted: { ...c.hosted, [key]: next } };
}

/** 카드 메뉴 「공유 표시 지우기」: 기록은 숨겨 두어 장부에서 다시 채워지지 않게 한다 */
export function hideHosted(c: Catalog, dirs: string[]): Catalog {
	const hosted = { ...c.hosted };
	for (const d of dirs) { const k = hostedKey(c, d); if (k && !hosted[k].off) hosted[k] = { ...hosted[k], off: true }; }
	return { ...c, hosted };
}

/** 공유 기록을 지운다 (휴지통) */
function unhost(c: Catalog, dirs: string[]): Catalog {
	const ks = new Set(dirs.map(keyOf));
	if (!Object.keys(c.hosted).some((d) => ks.has(keyOf(d)))) return c;
	return { ...c, hosted: Object.fromEntries(Object.entries(c.hosted).filter(([d]) => !ks.has(keyOf(d)))) };
}

/** 휴지통으로 보낸 덱: 폴더 · 즐겨찾기 · 공유 기록에서 뺀다. 남겨 두면 다음 실행에 없는 폴더를 읽으려 한다 */
export const forgetDirs = (c: Catalog, dirs: string[]): Catalog => unhost(star(place(c, dirs, null), dirs, false), dirs);
