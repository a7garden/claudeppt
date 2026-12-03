// 내보내기 형식 · 처음 화면에서 내보내기 (2026.12.02).
//   형식 목록은 제목 줄 「내보내기」(DeckActions ExportPop)와 처음 화면 카드 메뉴 「내보내기 ›」가 함께 쓴다.
//   처음 화면에서는 프레젠테이션을 이 창에 열지 않고 낸다 — 잠깐 열어 deck:// id 만 받고(감시는 끈다) store 의 내보내기에 그 프레젠테이션을 넘긴다.
//   전에는 카드 메뉴에 「ClaudePPT 파일로 내보내기」 하나뿐이라, PowerPoint · PDF 로 내려면 프레젠테이션을 열어야 했다.
//   여러 프레젠테이션을 고르면 폴더를 한 번 묻고 프레젠테이션마다 「제목.확장자」로 쓴다.
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, join } from "./api";
import { readDeck, safeName } from "./deck";
import { type Key, tNow } from "./i18n";
import { useDeck } from "./store";

export type Fmt = "pptx" | "exact" | "pdf" | "html" | "cppt";
export const FMTS: { k: Fmt; ext: string; label: Key; hint: Key; still?: boolean }[] = [
	{ k: "pptx", ext: "pptx", label: "pptxEditable", hint: "pptxEditableHint", still: true },
	{ k: "exact", ext: "pptx", label: "pptxExact", hint: "pptxExactHint", still: true },
	{ k: "pdf", ext: "pdf", label: "pdf", hint: "pdfHint", still: true },
	{ k: "html", ext: "html", label: "html", hint: "htmlHint" },
	{ k: "cppt", ext: "cppt", label: "cppt", hint: "cpptHint" },
];

/** 지난번 형식 — 다음에 그 줄에 초점을 두고 「지난번」 표를 단다 */
const FMT_KEY = "cppt.exportLast";
export const lastFmt = (): Fmt | null => { try { return localStorage.getItem(FMT_KEY) as Fmt | null; } catch { return null; } };
export const rememberFmt = (k: Fmt) => { try { localStorage.setItem(FMT_KEY, k); } catch {} };

export const fileName = (base: string, f: (typeof FMTS)[number]) => base + (f.k === "exact" ? "_exact" : "") + "." + f.ext;

/** 한 프레젠테이션을 path 에 낸다. 이 창에 열린 프레젠테이션이 아니어도 된다 */
async function one(dir: string, k: Fmt, path: string, quiet: boolean, label: string): Promise<boolean> {
	const st = useDeck.getState();
	if (k === "cppt") {
		// 남은 변경을 판으로 남기고 묶는다 — 제목 줄 「내보내기 › ClaudePPT 파일」과 같다
		useDeck.setState({ busy: `${label} ${tNow("exporting")}` });
		try {
			await api.commit(dir, tNow("direct")).catch(() => {});
			await api.pack(dir, path);
			if (!quiet) st.notify(path.split(/[\\/]/).pop()!, "ok", { action: { label: tNow("showInFolder"), run: () => void api.reveal(path).catch(() => {}) }, sticky: false });
			return true;
		} catch (e) {
			st.notify(String(e), "err");
			return false;
		} finally {
			useDeck.setState({ busy: null });
		}
	}
	let deck, id;
	try {
		deck = await readDeck(dir);
		// deck:// 은 열어 둔 프로젝트만 내준다 — 열어 id 를 받고 감시는 바로 끈다 (project_close 는 id 를 남긴다 · Home DeckThumb 와 같다)
		id = await api.open(dir);
		api.close(id).catch(() => {});
	} catch (e) {
		st.notify(`${label}: ${String(e)}`, "err");
		return false;
	}
	const src = { deck, id, dir, quiet, label };
	if (k === "pptx" || k === "exact") return st.exportTo(path, k === "exact", src);
	if (k === "pdf") return st.exportPdf(path, src);
	return st.exportHtml(path, src);
}

/** 처음 화면에서 고른 프레젠테이션들을 k 형식으로 낸다. 하나면 저장 대화 상자, 여럿이면 폴더를 한 번 묻는다 */
export async function exportDecks(items: { dir: string; title: string }[], k: Fmt) {
	const f = FMTS.find((x) => x.k === k)!;
	rememberFmt(k);
	if (items.length === 1) {
		const it = items[0];
		const p = await save({ defaultPath: fileName(safeName(it.title), f), filters: [{ name: tNow(f.label), extensions: [f.ext] }] });
		if (p) await one(it.dir, k, p, false, it.title);
		return;
	}
	const to = await open({ directory: true, title: tNow("exportManyPick").replace("{n}", String(items.length)) });
	if (typeof to !== "string") return;
	// 같은 제목이 둘이면 뒤 것에 번호 — 앞 것을 덮어쓰지 않게
	const used = new Set<string>();
	let ok = 0;
	for (const [i, it] of items.entries()) {
		let base = safeName(it.title);
		for (let n = 2; used.has(base.toLowerCase()); n++) base = `${safeName(it.title)} (${n})`;
		used.add(base.toLowerCase());
		if (await one(it.dir, k, join(to, fileName(base, f)), true, `${i + 1}/${items.length} ${it.title}`)) ok++;
	}
	const msg = tNow("exportManyDone").replace("{n}", String(ok)).replace("{fmt}", tNow(f.label)) + (ok < items.length ? ` · ${tNow("exportManyFail").replace("{n}", String(items.length - ok))}` : "");
	useDeck.getState().notify(msg, ok < items.length ? "err" : "ok", { action: { label: tNow("showInFolder"), run: () => void api.reveal(to).catch(() => {}) }, sticky: false });
}
