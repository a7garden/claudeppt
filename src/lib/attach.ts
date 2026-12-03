// 요청 첨부. 요청칸에 붙여 Claude 에게 함께 보내는 파일. 프레젠테이션의 .claudeppt/attach/ 에 복사해 두고 그 경로를 요청에 적는다 (Claude 의 Read 가 연다).
//
//   들어오는 길   붙여 넣기(Ctrl+V) · 범위 줄의 클립 단추(파일 고르기) · 창에 끌어 놓기(DropZone, 프레젠테이션이 열려 있으면 첨부로)
//   받는 종류     Claude 의 Read 가 읽는 것(그림 · PDF · 글 txt · md · csv · json · html · css · svg)과,
//                 글자를 뽑아 .txt 로 옮겨 두는 문서(Word · 엑셀 · PowerPoint · 한글 hwpx, extract.ts). 옛 이진 형식(.doc · .hwp …)은 받지 않는다
//   판           .claudeppt 는 판에 넣지 않는다. 첨부는 대화의 일부라 프레젠테이션 파일과 섞지 않는다
//   처음 화면     프레젠테이션 폴더가 아직 없어 바로 복사할 곳이 없다. 고른 파일을 staged 에 모아 두었다가, 프레젠테이션을 만든 뒤 flush 로 옮겨 첫 요청에 붙인다
// 2026.11.25 : 붙여 넣기 그림만 받던 것을 넓혔다. 첨부 목록을 요청칸 안 상태에서 여기로 옮겨 끌어 놓기 판도 넣을 수 있게 했다.
// 2026.11.30 : 문서 파일(글자만) · 처음 화면에 모아 두기(staged)를 더했다. 「이것저것 자료를 넣고 발표를 만들게」 해 달라는 요청.
import { create } from "zustand";
import { api, join } from "./api";
import { tNow } from "./i18n";
import { useDeck } from "./store";

export const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "bmp"];
export const TEXT_EXT = ["txt", "md", "csv", "tsv", "json", "html", "htm", "css", "svg", "xml"];
export const ATTACH_EXT = [...IMAGE_EXT, "pdf", ...TEXT_EXT];
/** 글자만 뽑아 붙이는 문서 (extract.ts) */
const OFFICE_EXT = ["docx", "xlsx", "pptx", "hwpx"];

const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase();
export const attachable = (name: string) => ATTACH_EXT.includes(extOf(name));
export const isImage = (name: string) => IMAGE_EXT.includes(extOf(name)) || extOf(name) === "svg";
/** 첨부로 받는 것 전부 — 그대로 두는 것 + 글자를 뽑는 문서. attachable 은 「그대로 Read 하는 것」으로 남긴다 (협업 올리기가 그것만 받는다) */
export const TAKE_EXT = [...ATTACH_EXT, ...OFFICE_EXT];
export const takeable = (name: string) => TAKE_EXT.includes(extOf(name));

/** 파일 이름. 첨부 폴더 안에서 겹치지 않게 앞에 때를 붙인다. Claude 가 어떤 파일인지 알아보게 원래 이름은 남긴다 */
export const relFor = (name: string) => {
	const safe = name.replace(/[\\/:*?"<>|]+/g, "_").slice(-80) || "file";
	return `.claudeppt/attach/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}-${safe}`;
};
/** 첨부 경로 → 사람이 읽는 이름 (붙인 때 앞머리를 뗀다) */
export const attachName = (rel: string) => rel.split("/").pop()!.replace(/^(m[0-9a-f]{12}-)?[a-z0-9]{6,12}-/, "");

export { isPdf, isPdfText, materialOf } from "./materials";

/** 첨부한 PDF 를 글자만으로 — 뽑아 둔 것이 있으면 그것을, 없으면 뽑아 x.pdf.txt 로 둔다. 그림으로만 된 PDF 라 글자가 없으면 null.
 *  Claude 는 PDF 를 쪽마다 그림으로도 읽어 토큰이 크게 든다. 내용만 필요하면 글자만 보낸다 (pdfText.ts) */
export async function pdfAsText(dir: string, rel: string): Promise<string | null> {
	const to = rel + ".txt";
	if (await api.exists(dir, to).catch(() => false)) return to;
	const { pdfText } = await import("./pdfText");
	const { text, pages } = await pdfText(new Uint8Array(await api.absReadBytes(join(dir, rel))));
	if (!text) return null;
	// 첫 줄에 원래 파일 이름 — Claude 가 출처를 말할 수 있게 (문서 글자 뽑기와 같다)
	await api.writeText(dir, to, `# ${attachName(rel)} (text only, extracted from a ${pages}-page PDF; images and layout are omitted)\n\n${text}\n`);
	return to;
}

/** 처음 화면에 모아 둔 자료 — 디스크 파일은 경로, 붙여 넣은 것은 File 그대로 */
interface Staged { name: string; path?: string; file?: File }

interface A {
	files: string[];
	/** 디스크의 파일들. 읽을 수 없는 종류는 빼고 알린다 */
	addPaths: (paths: string[]) => Promise<void>;
	/** 클립보드 · 끌어 놓은 브라우저 파일 */
	addBlobs: (files: File[]) => Promise<void>;
	remove: (rel: string) => void;
	/** 붙인 첨부 하나를 다른 것으로 — PDF 원본 ↔ 글자만 (자리는 그대로) */
	swap: (from: string, to: string) => void;
	/** 자료함에서 고른 것을 붙인다. 이미 붙어 있으면 그대로 */
	addRels: (rels: string[]) => void;
	clear: () => void;
	staged: Staged[];
	/** 처음 화면에 자료를 모은다. 받지 않는 종류는 빼고 알린다 · 같은 경로는 한 번만 */
	stage: (items: (string | File)[]) => void;
	unstage: (i: number) => void;
	/** 모아 둔 자료를 지금 연 프레젠테이션의 첨부 폴더로 옮기고 그 경로들을 돌려준다. 첨부 목록 · 모아 둔 것은 비운다 (첫 요청에 바로 붙는다) */
	flush: () => Promise<string[]>;
}

function refuse(names: string[]) {
	if (names.length) useDeck.getState().notify(`${tNow("attachRefused")}: ${names.join(", ")}`, "err");
}

/** 한 파일을 첨부 폴더에 둔다. 문서는 글자만 뽑아 「원래이름.txt」로 — 글자가 없으면 null (스캔본 · 그림뿐인 문서).
 *  zip 으로 풀리지 않는 문서(암호 · 문서보안이 걸린 파일 · 깨진 파일)는 jszip 의 영어 오류 대신 까닭을 적어 던진다 */
async function put(dir: string, name: string, bytes: () => Promise<Uint8Array>, copy?: (rel: string) => Promise<void>): Promise<string | null> {
	const rel = relFor(name);
	if (OFFICE_EXT.includes(extOf(name))) {
		const { officeText } = await import("./extract");
		const data = await bytes();
		const text = (await officeText(name, data).catch(() => { throw new Error(tNow("attachLocked")); })).trim();
		if (!text) return null;
		// 첫 줄에 원래 파일 이름 — Claude 가 출처를 말할 수 있게
		await api.writeText(dir, rel + ".txt", `# ${name}\n\n${text}\n`);
		return rel + ".txt";
	}
	if (copy) await copy(rel);
	// 2026.11.30 : base64 로 바꿔 보내던 것을 바이트 그대로 보낸다. 몇 MB 화면 갈무리 · PDF 가 글자열로 세 번 복사되며 창이 멈칫했다
	else await api.writeBytes(dir, rel, await bytes());
	return rel;
}

export const useAttach = create<A>()((set, get) => ({
	files: [],
	addPaths: async (paths) => {
		const dir = useDeck.getState().dir;
		if (!dir) return;
		const bad: string[] = [];
		for (const p of paths) {
			const name = p.split(/[\\/]/).pop() || p;
			if (!takeable(name)) { bad.push(name); continue; }
			try {
				const rel = await put(dir, name, async () => new Uint8Array(await api.absReadBytes(p)), (rel) => api.absCopyIn(p, dir, rel));
				if (rel) set({ files: [...get().files, rel] });
				else useDeck.getState().notify(`${name}: ${tNow("attachNoText")}`, "err");
			} catch (e) {
				useDeck.getState().notify(`${name}: ${e instanceof Error ? e.message : String(e)}`, "err");
			}
		}
		refuse(bad);
	},
	addBlobs: async (files) => {
		const dir = useDeck.getState().dir;
		if (!dir) return;
		const bad: string[] = [];
		for (const f of files) {
			// 클립보드 그림은 이름이 「image.png」 하나뿐이다. 종류에서 확장자를 얻는다
			const name = f.name && extOf(f.name) ? f.name : `image.${f.type.split("/")[1] || "png"}`;
			if (!takeable(name)) { bad.push(f.name || f.type); continue; }
			try {
				const rel = await put(dir, name, async () => new Uint8Array(await f.arrayBuffer()));
				if (rel) set({ files: [...get().files, rel] });
				else useDeck.getState().notify(`${name}: ${tNow("attachNoText")}`, "err");
			} catch (e) {
				useDeck.getState().notify(`${name}: ${e instanceof Error ? e.message : String(e)}`, "err");
			}
		}
		refuse(bad);
	},
	remove: (rel) => set({ files: get().files.filter((x) => x !== rel) }),
	swap: (from, to) => set({ files: get().files.map((x) => (x === from ? to : x)) }),
	addRels: (rels) => set({ files: [...new Set([...get().files, ...rels])] }),
	clear: () => set({ files: [] }),
	staged: [],
	stage: (items) => {
		const bad: string[] = [];
		const add: Staged[] = [];
		for (const x of items) {
			const name = typeof x === "string" ? x.split(/[\\/]/).pop() || x : x.name && extOf(x.name) ? x.name : `image.${x.type.split("/")[1] || "png"}`;
			if (!takeable(name)) { bad.push(name); continue; }
			if (typeof x === "string" && get().staged.some((s) => s.path?.toLowerCase() === x.toLowerCase())) continue;
			add.push(typeof x === "string" ? { name, path: x } : { name, file: x });
		}
		if (add.length) set({ staged: [...get().staged, ...add] });
		refuse(bad);
	},
	unstage: (i) => set({ staged: get().staged.filter((_, j) => j !== i) }),
	flush: async () => {
		const st = get().staged;
		set({ staged: [], files: [] });
		const paths = st.flatMap((x) => (x.path ? [x.path] : []));
		const blobs = st.flatMap((x) => (x.file ? [x.file] : []));
		if (paths.length) await get().addPaths(paths);
		if (blobs.length) await get().addBlobs(blobs);
		const out = get().files;
		set({ files: [] });
		return out;
	},
}));

// 다른 프레젠테이션을 열면 첨부를 비운다. 첨부 파일은 그 프레젠테이션 폴더 안에 있다. 처음 화면에 모아 둔 것(staged)은 아직 어느 프레젠테이션에도 없어 그대로 둔다
useDeck.subscribe((a, b) => { if (a.dir !== b.dir) useAttach.getState().clear(); });
