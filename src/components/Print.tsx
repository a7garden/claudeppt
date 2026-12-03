// 인쇄 창 — PowerPoint 「파일 › 인쇄」와 같은 창. 제목 줄 「내보내기 › 인쇄」 · Ctrl+P 로 연다. 왼쪽에 설정, 오른쪽에 장 미리 보기 (2026.12.01)
//   설정    슬라이드(모든 · 현재 · 범위) · 인쇄 모양(전체 페이지 슬라이드 · 슬라이드 노트 · 유인물 1~9) · 방향 · 슬라이드 테두리 · 숨겨진 슬라이드 인쇄
//   인쇄    A4 PDF 를 만들어(print.ts) 이 PC 의 PDF 프로그램으로 연다 — 거기서 프린터 · 매수 · 양면을 고른다 (project.rs open_pdf 주석)
//   PDF로 저장  같은 PDF 를 고른 곳에 쓴다
// 설정은 이 PC 에 기억한다. 쪽 그림은 창이 열린 동안 한 번만 굽는다
import { save } from "@tauri-apps/plugin-dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, join } from "../lib/api";
import { onAppCmd } from "../lib/appCmd";
import { safeName } from "../lib/deck";
import { type Key, tNow, useT } from "../lib/i18n";
import { notesHfOf } from "../lib/headerFooter";
import { HANDOUT_PER, layout, pageCount, pickSlides, type PrintOpts, printPdf, renderPage, slideImage, today } from "../lib/print";
import { parseRange } from "../lib/range";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";

const OPTS_KEY = "claudeppt.print";
const DEFAULT: PrintOpts = { kind: "full", per: 3, landscape: false, frame: true, hidden: false, range: null };
type Which = "all" | "current" | "custom";

/** 「내보내기 › 인쇄」 · Ctrl+P 로 연다. 공유 프레젠테이션 창(남의 PC)에서는 열지 않는다 — 파일을 쓰고 여는 일이 호스트 PC 의 일이다 */
export function PrintHost() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("print", () => { if (!remote) setOpen(true); }), []);
	return open ? <PrintDialog onClose={() => setOpen(false)} /> : null;
}

export function PrintDialog({ onClose }: { onClose: () => void }) {
	const t = useT();
	const deck = useDeck((s) => s.deck)!;
	const id = useDeck((s) => s.id);
	const current = useDeck((s) => s.current);
	const rev = useDeck((s) => s.rev);
	const [o, setO] = useState<Omit<PrintOpts, "range">>(() => { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(OPTS_KEY) || "{}") }; } catch { return DEFAULT; } });
	const [which, setWhich] = useState<Which>("all");
	const [text, setText] = useState("");
	const [page, setPage] = useState(0);
	const [busy, setBusy] = useState("");
	const cache = useRef(new Map<string, HTMLImageElement>()).current;
	const canvas = useRef<HTMLCanvasElement>(null);
	const n = deck.slides.length;
	// 범위 — 현재 슬라이드는 그 번호 하나, 사용자 지정은 「1-3, 5」 꼴. 못 읽으면 null(잘못) 이라 인쇄를 막는다
	const range = which === "all" ? null : which === "current" ? [current + 1] : parseRange(text, n);
	const bad = which === "custom" && !range;
	// 지정한 쪽이 숨긴 슬라이드면 그대로 인쇄한다 — 고른 것을 말없이 빼지 않는다 (현재 슬라이드도 같다)
	const opts: PrintOpts = { ...o, range: bad ? [] : range, hidden: o.hidden || which !== "all" };
	const aspect = deck.size.w / deck.size.h;
	const list = useMemo(() => pickSlides(deck.slides, opts), [deck, which, text, o.hidden, current]);
	const pages = list.length ? pageCount(opts, list.length, aspect) : 0;
	const per = layout(opts, aspect).cells.length;
	useEffect(() => { try { localStorage.setItem(OPTS_KEY, JSON.stringify(o)); } catch {} }, [o]);
	useEffect(() => { if (page >= pages) setPage(Math.max(0, pages - 1)); }, [pages]);
	// 미리 보기 — 이 장의 쪽만 굽는다
	useEffect(() => {
		let on = true;
		const c = canvas.current;
		if (!c) return;
		const part = list.slice(page * per, page * per + per);
		renderPage(c, opts, aspect, [], [], { title: deck.title, date: today(), no: page + 1, hf: deck.hfNotes ? notesHfOf(deck.hfNotes, page + 1) : undefined });
		(async () => {
			const imgs: HTMLImageElement[] = [];
			for (const s of part) { imgs.push(await slideImage(deck, id, s, cache, rev[s.id] || 0)); if (!on) return; }
			renderPage(c, opts, aspect, imgs, part.map((s) => s.notes || ""), { title: deck.title, date: today(), no: page + 1, hf: deck.hfNotes ? notesHfOf(deck.hfNotes, page + 1) : undefined });
		})().catch(() => {});
		return () => { on = false; };
	}, [list, page, o.kind, o.per, o.landscape, o.frame]);
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	const make = () => printPdf(deck, id, opts, (i, m) => setBusy(`${t("printMaking")} ${i}/${m}`), cache, (sid) => rev[sid] || 0);
	const run = async (to: "print" | "pdf") => {
		if (bad || !list.length) return;
		const { dir, notify } = useDeck.getState();
		try {
			if (to === "pdf") {
				const p = await save({ defaultPath: `${safeName(deck.title)}_${t("printTitle")}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }] });
				if (!p) return;
				await api.absWriteBytes(p, await make());
				notify(p.split(/[\\/]/).pop()!, "ok", { action: { label: tNow("showInFolder"), run: () => void api.reveal(p).catch(() => {}) }, sticky: false });
			} else {
				// 앱 상태 자리에 두고 연다 — 판(git)에 들지 않고 다음 인쇄가 덮어쓴다
				await api.writeBytes(dir, ".claudeppt/run/print.pdf", await make());
				await api.openPdf(join(dir, ".claudeppt", "run", "print.pdf"));
			}
			onClose();
		} catch (e) {
			// PDF 프로그램이 앞서 연 print.pdf 를 잡고 있으면 쓰기가 막힌다(os error 32) — 닫고 다시 하라고 알린다
			notify(/os error 3[23]\b/.test(String(e)) ? t("printLocked") : String(e), "err");
		} finally { setBusy(""); }
	};
	const shapes: [string, Key][] = [["full", "printFull"], ["notes", "printNotes"], ...HANDOUT_PER.map((k) => [`h${k}`, `printH${k}` as Key] as [string, Key])];
	const shape = o.kind === "handout" ? `h${o.per}` : o.kind;
	return (
		<div className="print-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
			<div className="print-dlg" role="dialog" aria-label={t("printTitle")}>
				<div className="pd-set">
					<h3>{t("printTitle")}</h3>
					<div className="pd-acts">
						<button className="send" disabled={!!busy || bad || !list.length} onClick={() => void run("print")} title={t("printHint")}>{t("printGo")}</button>
						<button disabled={!!busy || bad || !list.length} onClick={() => void run("pdf")}>{t("printPdf")}</button>
					</div>
					<label className="pd-row">
						<span>{t("printSlides")}</span>
						<select value={which} onChange={(e) => setWhich(e.target.value as Which)}>
							<option value="all">{t("printAll")}</option>
							<option value="current">{t("printCurrent")}</option>
							<option value="custom">{t("printCustom")}</option>
						</select>
					</label>
					{which === "custom" && (
						<label className="pd-row">
							<span>{t("printRange")}</span>
							<input className={"field" + (bad && text ? " bad" : "")} autoFocus placeholder="1-3, 5" value={text} onChange={(e) => setText(e.target.value)} />
						</label>
					)}
					<label className="pd-row">
						<span>{t("printLayout")}</span>
						<select value={shape} onChange={(e) => { const v = e.target.value; setO(v.startsWith("h") ? { ...o, kind: "handout", per: +v.slice(1) as PrintOpts["per"] } : { ...o, kind: v as PrintOpts["kind"] }); setPage(0); }}>
							{shapes.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
						</select>
					</label>
					<label className="pd-row">
						<span>{t("printOrient")}</span>
						<select value={o.landscape ? "l" : "p"} disabled={o.kind === "full"} title={o.kind === "full" ? t("printOrientFull") : undefined} onChange={(e) => setO({ ...o, landscape: e.target.value === "l" })}>
							<option value="p">{t("printPortrait")}</option>
							<option value="l">{t("printLandscape")}</option>
						</select>
					</label>
					<label className="rb-check"><input type="checkbox" checked={o.frame} onChange={(e) => setO({ ...o, frame: e.target.checked })} />{t("printFrame")}</label>
					<label className="rb-check"><input type="checkbox" checked={o.hidden} disabled={which !== "all"} onChange={(e) => setO({ ...o, hidden: e.target.checked })} />{t("printHidden")}</label>
					<p className="pd-sum">{busy || (bad ? t("printBadRange") : t("printSum").replace("{s}", String(list.length)).replace("{p}", String(pages)))}</p>
					<button className="pd-close" onClick={onClose} disabled={!!busy}>{t("close")}</button>
				</div>
				<div className="pd-view">
					<canvas ref={canvas} className="pd-page" aria-label={t("printPreview")} />
					<div className="pd-nav">
						<button disabled={page <= 0} onClick={() => setPage(page - 1)} aria-label={t("pvPrev")}>‹</button>
						<span className="mono">{pages ? page + 1 : 0} / {pages}</span>
						<button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label={t("pvNextBtn")}>›</button>
					</div>
				</div>
			</div>
		</div>
	);
}
