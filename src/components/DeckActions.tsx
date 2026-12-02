// 제목 줄의 프레젠테이션 일 — 오른쪽(DeckActions)은 내보내기(점검 상자도 그 아래 뜬다), 프레젠테이션 이름 옆(DeckMenu)은 이름 바꾸기 · 페이지 설정 · 폴더 열기. 누른 단추 아래에 작은 띄움 상자로 편다.
// 2026.11.18 : 내보내기의 「비교」는 무대 도구 띠 오른쪽으로 옮겼다 — 내보내는 일이 아니라 무대에서 보는 일이다.
// 2026.11.26 : 「점검」(처음 이름은 감사)을 더했다 — 서식 · 배치 · 표현 규칙에 걸린 곳을 쪽마다 짚고, 고르면 Claude 에게 고치게 한다 (audit.ts).
//              「쪽 설정」을 더했다 — 프레젠테이션의 쪽 여백을 네 변으로 정한다.
// 2026.11.27 : 점검에 「Claude 검토」 갈래를 더했다 — 규칙 점검이 잰 것과 쪽 그림을 함께 넘겨, 규칙이 못 보는 것을 짚고 규칙 결과 가운데 의도한 것을 가린다 (review.ts).
// 2026.12.02 : 내보내기 상자에서 버전 만들기를 걷어 변경 기록으로 옮겼다 (아래 ExportPop 머리말).
// 2026.11.30 : 제목 줄 오른쪽의 단추(페이지 설정 · 점검 · 내보내기 · 버전 만들기)가 같은 무게로 서 있었다.
//              「버전 만들기」는 이름을 붙여 PPTX 를 내는 일이라 내보내기 상자 맨 위로 합치고, 프레젠테이션마다 한 번 정하는 페이지 설정 · 폴더 열기는 프레젠테이션 이름 옆 메뉴로 옮겼다
// 2026.12.01 : 제목 줄의 「점검」 단추를 걷었다. 제목 줄 오른쪽은 Office · Figma 처럼 프레젠테이션을 밖으로 내는 일(공유 · 내보내기)만 둔다.
//              점검은 PowerPoint 의 접근성 검사처럼 리본 「검토 › 점검」에서, 대화칸에서는 /check 로 연다. 열린 상자는 전처럼 여기(내보내기 아래)에 뜬다
import { save } from "@tauri-apps/plugin-dialog";
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { api, join } from "../lib/api";
import { appCmd, onAppCmd } from "../lib/appCmd";
import { type Margins, repageCss, safeName } from "../lib/deck";
import { AUDIT_KINDS, type AuditKind, type AuditReport, type Finding } from "../lib/audit";
import { findingKey, focus, hideCheck, runCheck, toggleSkip, useCheck, useGuides } from "../lib/checkView";
import { parseRange, rangeText } from "../lib/range";
import { type Key, useT } from "../lib/i18n";
import { deckTemplate, pageMargins } from "../lib/prompt";
import { useSettings } from "../lib/settings";
import { me, useDeck, verOf } from "../lib/store";
import { type NameSuggestion, stopSuggest, suggestVersion } from "../lib/suggest";
import { useCollab, useRole } from "../lib/collab";
import { remote } from "../lib/transport";
import { tell } from "../lib/frames";
import { type WebOnly, webOnlyOf } from "../lib/exportHtml";
import { useFind } from "./Find";

/** 띄움 상자 하나를 열고 닫는다 — 바깥을 누르거나 Esc 면 닫는다 */
function usePop<K extends string>() {
	const [open, setOpen] = useState<K | "">("");
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		if (!open) return;
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(""); };
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(""); };
		addEventListener("mousedown", k);
		addEventListener("keydown", esc);
		return () => { removeEventListener("mousedown", k); removeEventListener("keydown", esc); };
	}, [open]);
	return { open, setOpen, ref, flip: (k: K) => setOpen(open === k ? "" : k) };
}

export default function DeckActions() {
	const t = useT();
	const { open, setOpen, ref, flip } = usePop<"audit" | "export">();
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.ctrlKey && e.key.toLowerCase() === "e") { e.preventDefault(); setOpen("export"); } };
		addEventListener("keydown", k);
		// 리본 「검토 › 점검」도 이 상자를 연다
		const un = onAppCmd("audit", () => setOpen("audit"));
		// 변경 기록의 「버전 저장」도 이 상자를 연다 — 버전을 남기면 이어서 파일 형식을 제안한다
		const un2 = onAppCmd("versionSave", () => setOpen("export"));
		return () => { removeEventListener("keydown", k); un(); un2(); };
	}, []);
	const busy = useDeck((s) => !!s.busy || !!s.running);
	// 왜 막혔는지 — 2026.11.27 : 팀원 요청이 돌 때도 이유 없이 회색이었다
	const why = useDeck((s) => (!s.busy && s.running ? t("busyClaude") : undefined));
	return (
		<span ref={ref} className="deck-acts">
			{/* 작업을 끝내는 곳 — 제목 줄에서 이것 하나만 테를 둘러, 끝낼 때 찾는 자리를 정한다 */}
			<button className={"tb-btn out" + (open === "export" ? " on" : "")} onClick={() => flip("export")} disabled={busy} title={why ?? `${t("export")} (Ctrl+E)`}>{t("export")}</button>
			{open === "audit" && <AuditPop onDone={() => setOpen("")} />}
			{open === "export" && <ExportPop onDone={() => setOpen("")} />}
		</span>
	);
}

/** 프레젠테이션 이름 옆 메뉴 — 프레젠테이션마다 한 번 정하는 것. 이름은 제목 칸에서 바로 고치므로 메뉴는 그 칸으로 보낸다 */
export function DeckMenu({ titleRef }: { titleRef: RefObject<HTMLInputElement | null> }) {
	const t = useT();
	const { open, setOpen, ref, flip } = usePop<"menu" | "page">();
	const dir = useDeck((s) => s.dir);
	const busy = useDeck((s) => !!s.busy || !!s.running);
	const deck = useDeck((s) => s.deck);
	const setTarget = async (v: "web" | undefined) => {
		const st = useDeck.getState();
		if (!st.deck || st.deck.target === v) return;
		const { target: _, ...rest } = st.deck;
		try { await st.saveDeck(v ? { ...rest, target: v } : rest); }
		catch (e) { return st.notify(String(e), "err"); }
		// 방향은 다음 요청부터의 규칙일 뿐 지금 슬라이드는 그대로다 (2026.12.02) — 바꿀지는 사람이 정한다.
		// 누르면 그 방향의 변환 요청을 범위 「프레젠테이션 전체」로 보낸다. 대화에 그대로 남아 무엇을 시켰는지 보이고, 변경 하나로 되돌린다
		const ask = t(v ? "targetConvertWeb" : "targetConvertPptx");
		st.notify(t(v ? "targetWebDone" : "targetPptxDone"), "ok", st.deck.slides.length ? { action: { label: t("targetConvert"), run: () => void useDeck.getState().send(ask) } } : {});
	};
	// 리본 「디자인 › 페이지 설정」
	useEffect(() => onAppCmd("pageSetup", () => setOpen("page")), []);
	return (
		<span ref={ref} className="deck-menu">
			<button className={"tb-btn icon" + (open ? " on" : "")} onClick={() => (open ? setOpen("") : flip("menu"))} aria-haspopup="menu" aria-expanded={!!open} aria-label={t("deckMenu")} title={t("deckMenu")}>
				<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
			</button>
			{open === "menu" && (
				<div className="pop deck-menu-pop" role="menu">
					<button role="menuitem" onClick={() => { setOpen(""); titleRef.current?.focus(); titleRef.current?.select(); }}>{t("rename")}</button>
					<button role="menuitem" disabled={busy} onClick={() => setOpen("page")}>{t("pageSetup")}…</button>
					<i />
					{/* 만들 방향 (2026.12.02) — Claude 가 라이브 요소 · 움직임을 얼마나 먼저 고르는가. 매 턴 프롬프트에 실린다 (prompt.ts targetRules) */}
					<span className="menu-lbl">{t("targetHead")}</span>
					{([[undefined, "targetPptx", "targetPptxHint"], ["web", "targetWeb", "targetWebHint"]] as const).map(([v, label, hint]) => (
						<button key={label} role="menuitemradio" aria-checked={deck?.target === v} disabled={busy} title={t(hint)}
							onClick={() => { setOpen(""); void setTarget(v); }}>{t(label)}<span>{deck?.target === v ? "✓" : ""}</span></button>
					))}
					<i />
					<button role="menuitem" onClick={() => { setOpen(""); api.reveal(join(dir, "deck.json")); }}>{t("openFolder")}<span>↗</span></button>
				</div>
			)}
			{open === "page" && <PagePop onDone={() => setOpen("")} />}
		</span>
	);
}

/** 내보내기 — 버전을 남기고, 이어서 어느 파일로 낼지 한 번 제안한다. 아무것도 고르지 않으면 버전만 남는다.
 *  2026.12.02 : 맨 위의 「버전으로 남기기」(이름 · 설명 → PPTX 를 만들고 버전 목록에 남긴다)를 걷었다. 버전은 버전이고 내보내기는 내보내기다 —
 *    버전은 변경 기록(제목 줄 #n ▾)에서 이름을 붙여 남기고(History.tsx), 여기서는 파일만 낸다.
 *    줄마다 확장자를 붙이고, 지난번에 고른 형식을 표시 · 첫 초점으로 둔다(대개 같은 형식으로 거듭 낸다).
 *    파일 이름 꼬리는 지금이 버전이면 v<k>, 아니면 변경 번호 #n.
 *  2026.12.02 : 리본 「파일」을 걷으며 인쇄를 이리로 옮겼다. 파일이 아니라 프린터로 가므로 목록과 줄을 갈라 둔다
 *  2026.12.02 : 다시 한 흐름으로 묶었다(사용자 요청). 밖으로 내는 것은 늘 「이름 붙은 버전」이어야 나중에 어느 판을 보냈는지 찾는다.
 *    단계 1 버전 — 이름 · 설명 모두 고르지 않아도 된다. 한 줄(이름)과 접힌 한 줄(설명)만 두고 Enter 로 저장한다.
 *              마지막 버전 뒤로 바뀐 것이 없거나, 버전을 남길 수 없는 사람(담당 쪽만 · 의견 · 보기)이면 건너뛴다.
 *    단계 2 파일 — 「파일로도 내보낼까요?」 지난번 형식에 초점이 있어 Enter 한 번이면 같은 형식으로 낸다. Esc · 바깥 누르기 · 「내보내지 않음」은 버전만 남긴다.
 *    PowerPoint · PDF 로 낼 때 멈춘 그림이 되는 것(라이브 요소 · 움직임)은 상자 위 안내 칸이 아니라 그 형식 줄 밑에 흐린 글로 붙인다 — 칸으로 두니 단추로 읽혔다.
 *    공유 프레젠테이션 창 · 협업 브라우저도 같다. 버전은 소유자 PC 에 남고(collab.ts release 의도), 파일은 이 화면이 굽고 내려받는다(store writeOut) */
type Fmt = "pptx" | "exact" | "pdf" | "html" | "cppt";
const FMT_KEY = "cppt.exportLast";
const FMTS: { k: Fmt; ext: string; label: Key; hint: Key; still?: boolean }[] = [
	{ k: "pptx", ext: "pptx", label: "pptxEditable", hint: "pptxEditableHint", still: true },
	{ k: "exact", ext: "pptx", label: "pptxExact", hint: "pptxExactHint", still: true },
	{ k: "pdf", ext: "pdf", label: "pdf", hint: "pdfHint", still: true },
	{ k: "html", ext: "html", label: "html", hint: "htmlHint" },
	{ k: "cppt", ext: "cppt", label: "cppt", hint: "cpptHint" },
];

/** 버전 이름표 — 이름을 비워 저장하면 이름이 곧 v<k> 라 「v2 · v2」로 겹치지 않게 */
const relLabel = (r: { tag: string; name: string }) => (r.name && r.name !== verOf(r.tag) ? `${verOf(r.tag)} · ${r.name}` : verOf(r.tag));

/** 마지막 버전 뒤에 변경(#n)을 남긴 요청들 — 설명의 처음 글 · 제안의 재료 */
const sinceOf = (s: ReturnType<typeof useDeck.getState>) => {
	const last = s.releases[s.releases.length - 1];
	return s.turns.filter((x) => x.version && x.request && (!last || x.version.n > last.n));
};

/** 지금이 버전인가 — 버전을 남기면 releases.json 을 담은 변경이 하나 더 붙는다(makeRelease). 그래서 그 바로 다음까지 같은 버전이다 */
export function useCurrentRelease() {
	const head = useDeck((s) => s.versions[0]);
	const last = useDeck((s) => s.releases[s.releases.length - 1]);
	return head && last && head.n - last.n <= 1 ? last : null;
}

/** 이 화면에서 버전을 남길 수 있나 — 가지에서는 못 남긴다(버전은 메인의 이름). 팀원은 편집 · 담당 권한이고 담당 쪽만 보는 사람이 아닐 때 */
export function useCanVersion() {
	const sian = useDeck((s) => !!s.line?.sian);
	const role = useRole();
	const limited = useCollab((c) => !!c.members.find((m) => m.conn === c.conn)?.limit);
	return !sian && (!remote || ((role === "edit" || role === "assigned") && !limited));
}

function ExportPop({ onDone }: { onDone: () => void }) {
	const t = useT();
	const deck = useDeck((s) => s.deck)!;
	const dir = useDeck((s) => s.dir);
	const head = useDeck((s) => s.versions[0]);
	const cur = useCurrentRelease();
	const can = useCanVersion();
	// 처음 열 때 한 번 정한다 — 저장한 뒤에도 「저장됨」 머리를 보이려고
	const [step, setStep] = useState<"ver" | "file">(() => (can && head && !cur ? "ver" : "file"));
	const [saved, setSaved] = useState<string | null>(null);
	// 라이브 요소 · CSS 움직임이 든 슬라이드 (2026.12.02)
	const [still, setStill] = useState<WebOnly[]>([]);
	useEffect(() => {
		let on = true;
		void webOnlyOf(deck, (f) => api.readText(dir, f)).then((r) => { if (on) setStill(r); }, () => {});
		return () => { on = false; };
	}, [deck, dir]);
	const tail = cur ? verOf(cur.tag) : `#${head?.n ?? 0}`;
	const base = `${safeName(deck.title)}_${tail}`;
	const last = (() => { try { return localStorage.getItem(FMT_KEY) as Fmt | null; } catch { return null; } })();
	// 공유 프레젠테이션 창 · 브라우저에서는 ClaudePPT 파일(프레젠테이션 폴더를 묶는다)을 만들 수 없다
	const list = FMTS.filter((f) => !(remote && f.k === "cppt"));
	const first = last && list.some((x) => x.k === last) ? last : "pptx";
	const go = async (f: (typeof FMTS)[number]) => {
		onDone();
		try { localStorage.setItem(FMT_KEY, f.k); } catch {}
		const { exportTo, exportPdf, exportHtml, notify } = useDeck.getState();
		const name = base + (f.k === "exact" ? "_exact" : "") + "." + f.ext;
		// 공유 프레젠테이션 창에는 저장 대화 상자가 없다 — 그 이름으로 내려받는다
		const p = remote ? name : await save({ defaultPath: name, filters: [{ name: t(f.label), extensions: [f.ext] }] });
		if (!p) return;
		if (f.k === "pptx" || f.k === "exact") exportTo(p, f.k === "exact");
		else if (f.k === "pdf") await exportPdf(p);
		else if (f.k === "html") await exportHtml(p);
		else { await api.commit(dir, t("direct"), me()).catch(() => {}); await api.pack(dir, p).then(() => notify(p.split(/[\\/]/).pop()!), (e) => notify(String(e), "err")); }
	};
	// 멈춘 그림이 되는 슬라이드 번호 — 그 형식 줄 밑에 한 줄
	const stillNos = still.map((x) => x.no).join(" · ");
	const stillLine = still.length ? t("stillRow").replace("{s}", stillNos) : "";
	const stillTip = still.length ? [t("stillHead"), ...still.map((x) => `${t("stillSlides").replace("{s}", String(x.no))}: ${[x.live ? t("stillLiveN").replace("{n}", String(x.live)) : "", x.motion ? t("stillMotionShort") : ""].filter(Boolean).join(" · ")}`), t("stillTail")].join("\n") : "";
	// ↑ ↓ 로 형식 줄을 오간다 (Enter 는 단추가 받는다)
	const arrows = (e: React.KeyboardEvent<HTMLDivElement>) => {
		if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
		const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];
		const i = items.indexOf(document.activeElement as HTMLButtonElement);
		e.preventDefault();
		items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
	};

	if (step === "ver") return <VersionStep onSaved={(label) => { setSaved(label); setStep("file"); }} />;
	return (
		<div className="pop export" role="menu" aria-label={t("export")} onKeyDown={arrows}>
			<div className="ex-head">
				{saved
					? <b className="saved"><i aria-hidden>✓</i>{saved}</b>
					: <b>{t("export")}</b>}
				{!saved && <span title={cur?.name}>{cur ? relLabel(cur) : tail}</span>}
			</div>
			{saved && <p className="ex-ask">{t("exportAsk")}</p>}
			<div className="list">
				{list.map((f) => (
					<button key={f.k} role="menuitem" autoFocus={f.k === first} onClick={() => void go(f)}>
						<b>{t(f.label)}<i className="ext">.{f.ext}</i>{f.still && stillLine && <i className="still-dot" title={stillTip} aria-hidden />}{f.k === last && <i className="last">{t("exportLast")}</i>}</b>
						<span>{t(f.hint)}</span>
						{f.still && stillLine && <span className="still" title={stillTip}>{stillLine}</span>}
					</button>
				))}
			</div>
			<div className="list paper">
				<button role="menuitem" onClick={() => { onDone(); appCmd("print"); }}>{t("printTitle")}…<kbd>Ctrl+P</kbd><span>{t("printPick")}</span></button>
			</div>
			{/* 버전만 남기고 닫기 — Esc · 바깥 누르기와 같다. 방금 버전을 남긴 때만 둔다(그냥 열었으면 닫으면 그만이다) */}
			{saved && <div className="ex-foot"><button className="ghost" onClick={onDone}>{t("exportSkip")}<kbd>Esc</kbd></button></div>}
		</div>
	);
}

/** 단계 1 — 버전 저장. 이름은 한 줄, 설명은 그동안의 요청으로 채운 접힌 한 줄(누르면 편다). 이름을 비우면 제안 · v<k> 가 이름이 된다.
 *  소유자 앱이면 연결된 엔진에 이름 · 설명을 묻는다 (suggest.ts). 제안 이름은 칸의 흐린 글로 보이고 Tab 으로 받는다 */
function VersionStep({ onSaved }: { onSaved: (label: string) => void }) {
	const t = useT();
	const releases = useDeck((s) => s.releases);
	const head = useDeck((s) => s.versions[0]);
	const since = useMemo(() => sinceOf(useDeck.getState()), []);
	const [name, setName] = useState("");
	const [notes, setNotes] = useState(() => since.map((x) => "- " + x.request.replace(/\s+/g, " ").slice(0, 80)).join("\n"));
	const [openNotes, setOpenNotes] = useState(false);
	const touched = useRef(false);
	const [sug, setSug] = useState<NameSuggestion | null>(null);
	const [asking, setAsking] = useState(false);
	const [saving, setSaving] = useState(false);
	useEffect(() => {
		// 공유 프레젠테이션 창은 이 PC 의 엔진을 부르지 못한다
		const s = useDeck.getState();
		if (remote || !s.deck) return;
		setAsking(true);
		suggestVersion({ title: s.deck.title, slides: s.deck.slides.map((x) => x.title || "").filter(Boolean), requests: since.map((x) => x.request), prev: s.releases.map((r) => r.name) })
			.then((x) => { setSug(x); if (!touched.current && x.notes) setNotes(x.notes); }, () => {})
			.finally(() => setAsking(false));
		return stopSuggest;
	}, []);
	const next = `v${releases.length + 1}`;
	const save = async () => {
		if (saving) return;
		stopSuggest();
		setSaving(true);
		const rel = await useDeck.getState().release(name.trim() || sug?.name || "", notes);
		setSaving(false);
		if (rel) onSaved(relLabel(rel));
	};
	// 접힌 설명 — 첫 줄과 남은 줄 수
	const lines = notes.split("\n").map((x) => x.replace(/^-\s*/, "").trim()).filter(Boolean);
	const peek = lines.length ? lines[0] + (lines.length > 1 ? ` ${t("versionMore").replace("{n}", String(lines.length - 1))}` : "") : t("versionNoteAdd");
	return (
		<form className="pop export ver" onSubmit={(e) => { e.preventDefault(); void save(); }} aria-label={t("versionSave")}>
			<div className="ex-head">
				<b>{t("versionFirst")}</b>
				<span>#{head?.n ?? 0}{since.length ? ` · ${t("versionSince").replace("{n}", String(since.length))}` : ""}</span>
			</div>
			<label className="ver-name">
				<i className="v mono">{next}</i>
				<input autoFocus value={name} aria-label={t("name")} spellCheck={false} disabled={saving}
					placeholder={sug?.name || (asking ? t("suggestBusy") : t("versionNamePh"))}
					onChange={(e) => setName(e.target.value)}
					onKeyDown={(e) => { if (e.key === "Tab" && !e.shiftKey && !name && sug) { e.preventDefault(); setName(sug.name); } }} />
				{sug && !name && <kbd title={t("suggestTakeHint")}>Tab</kbd>}
			</label>
			{openNotes
				? <textarea className="ver-notes" rows={Math.min(5, Math.max(2, lines.length))} autoFocus value={notes} aria-label={t("versionNote")} placeholder={t("versionNote")}
					onChange={(e) => { touched.current = true; setNotes(e.target.value); }}
					onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); void save(); } }} />
				: <button type="button" className={"ver-peek" + (lines.length ? "" : " empty")} onClick={() => setOpenNotes(true)} title={notes || undefined}>
					<span className="lbl">{t("versionNote")}</span><span className="txt">{peek}</span>
				</button>}
			<div className="ex-foot">
				<span className="dim">{t("versionThenFile")}</span>
				<button className="send" disabled={saving}>{saving ? t("versionSaving") : t("versionSaveAs").replace("{v}", next)}<kbd>↵</kbd></button>
			</div>
		</form>
	);
}

/** 점검 갈래 — 이름과 무엇을 보는지 한 줄 */
const KINDS: { k: AuditKind; label: Key; hint: Key }[] = [
	{ k: "template", label: "auditKindTemplate", hint: "auditKindTemplateHint" },
	{ k: "layout", label: "auditKindLayout", hint: "auditKindLayoutHint" },
	{ k: "slop", label: "auditKindSlop", hint: "auditKindSlopHint" },
	{ k: "review", label: "auditKindReview", hint: "auditKindReviewHint" },
];
/** 고를 수 있는 갈래 — 공유 프레젠테이션 창(브라우저)에서는 이 PC 의 Claude 를 띄울 수 없어 Claude 검토를 뺀다 */
const PICKABLE = KINDS.filter((x) => !remote || x.k !== "review");
const kindLabel = (k: AuditKind): Key => KINDS.find((x) => x.k === k)!.label;
/** 고른 갈래 — 이 PC 에 기억한다 */
const KINDS_KEY = "cppt.checkKinds";
const savedKinds = (): AuditKind[] => {
	try { const v = JSON.parse(localStorage.getItem(KINDS_KEY) || "null"); if (Array.isArray(v)) { const ok = v.filter((k) => PICKABLE.some((x) => x.k === k)); if (ok.length) return ok; } } catch {}
	// 처음에는 규칙 갈래만 — Claude 검토는 몇 분 걸리고 사용량을 쓴다
	return AUDIT_KINDS;
};

/** 점검 — 누르면 먼저 무엇을 볼지(범위 · 갈래 · 추가 지시)를 정하고 「점검 시작」. 결과의 항목을 누르면 그 쪽으로 가서 걸린 요소를 무대에 표시한다.
 *  2026.11.26 : 누르자마자 돌던 것을 시작 화면으로 바꿨다. 규칙 점검은 자동이고, 사람이 적은 지시는 「Claude 에게 고치기」에 함께 실린다
 *  2026.11.30 : 범위를 더했다 — 전체 · 지금 슬라이드 · 지정(3-8, 11). 긴 프레젠테이션에서 고친 몇 장만 다시 보거나, 몇 분 걸리는 Claude 검토를 몇 장에만 돌린다 */
function AuditPop({ onDone }: { onDone: () => void }) {
	const t = useT();
	const dir = useDeck((s) => s.dir);
	const report = useCheck((s) => s.report);
	const slides = useDeck((s) => s.deck?.slides ?? []);
	const current = useDeck((s) => s.current);
	const pages = slides.length;
	const [setup, setSetup] = useState(!report);
	const [kinds, setKinds] = useState<AuditKind[]>(savedKinds);
	// 범위 — 지난번 점검이 범위를 정했으면 그 범위로 연다
	const lastNos = report?.scope ? slides.map((s, i) => (report.scope!.includes(s.id) ? i + 1 : 0)).filter(Boolean) : [];
	const [scope, setScope] = useState<"all" | "cur" | "pick">(lastNos.length ? "pick" : "all");
	const [range, setRange] = useState(lastNos.length ? rangeText(lastNos) : "");
	const picked = scope === "pick" ? parseRange(range, pages) : null;
	const only: string[] | null = scope === "all" ? null : scope === "cur" ? [slides[current]?.id].filter(Boolean) : (picked ?? []).map((n) => slides[n - 1].id);
	const count = only ? only.length : pages;
	// 추가 지시 — 프레젠테이션 안 파일에 둔다. 읽기 전에는 null
	const [note, setNote] = useState<string | null>(null);
	const loaded = useRef("");
	useEffect(() => { import("../lib/audit").then((a) => a.readAuditNote(dir)).then((n) => { loaded.current = n; setNote(n); }); }, [dir]);
	const [step, setStep] = useState<[number, number, string?] | null>(null);
	const [kind, setKind] = useState<AuditKind | "all">("all");
	/** ks · sel 을 주지 않으면 지난번 갈래 · 범위로 (결과의 「다시 점검」) */
	const run = async (ks?: AuditKind[], sel?: string[] | null) => {
		const { deck, notify } = useDeck.getState();
		if (!deck) return;
		try { localStorage.setItem(KINDS_KEY, JSON.stringify(kinds)); } catch {}
		setStep([0, sel?.length ?? deck.slides.length]);
		try {
			if (note !== null && note.trim() !== loaded.current) {
				const { writeAuditNote } = await import("../lib/audit");
				await writeAuditNote(dir, note);
				loaded.current = note.trim();
			}
			await runCheck((i, n, msg) => setStep([i, n, msg]), ks, sel);
			setKind("all");
			setSetup(false);
		} catch (e) { notify(String(e), "err"); }
		finally { setStep(null); }
	};
	const toggle = (k: AuditKind) => setKinds((v) => (v.includes(k) ? v.filter((x) => x !== k) : KINDS.map((x) => x.k).filter((x) => x === k || v.includes(x))));

	if (step) {
		// 둘째 단계(Claude 검토)는 쪽 수로 잴 수 없어 막대 대신 지금 보는 쪽을 한 줄로 보이고, 멈출 수 있게 한다
		const claude = step[2] !== undefined;
		return (
			<div className="pop audit">
				<div className="audit-verdict">
					<p className="big title">{claude ? t("reviewRunning") : t("auditRunning")}</p>
					{!claude && <span className="tools mono">{step[0]}/{step[1]}</span>}
					{claude && <span className="meta">{step[2]}</span>}
					<div className={"audit-bar" + (claude ? " wait" : "")}><i style={{ width: claude ? "100%" : `${step[1] ? (step[0] / step[1]) * 100 : 0}%` }} /></div>
				</div>
				{claude && (
					<div className="audit-foot">
						<span className="left">{t("reviewStopHint")}</span>
						<button className="ghost" onClick={() => import("../lib/review").then((r) => r.stopReview())}>{t("reviewStop")}</button>
					</div>
				)}
			</div>
		);
	}

	if (setup || !report) {
		const bad = scope === "pick" && range.trim() !== "" && !picked;
		return (
			<div className="pop audit">
				<div className="audit-verdict">
					<p className="big title">{t("audit")}</p>
					<span className="meta wrap">{t("auditIntro")}</span>
				</div>
				{/* 범위 — 세 갈래를 바로 보이게. 「지정」은 칸에 적기 시작하면 저절로 골라진다 */}
				<div className="audit-scope" role="radiogroup" aria-label={t("auditScope")}>
					<span className="lbl">{t("auditScope")}</span>
					<button role="radio" aria-checked={scope === "all"} onClick={() => setScope("all")}>{t("auditScopeAll").replace("{n}", String(pages))}</button>
					<button role="radio" aria-checked={scope === "cur"} onClick={() => setScope("cur")}>{t("auditScopeCur")}<span className="mono">{current + 1}</span></button>
					<label className={"pick" + (scope === "pick" ? " on" : "") + (bad ? " bad" : "")}>
						<input type="radio" name="audit-scope" checked={scope === "pick"} onChange={() => setScope("pick")} aria-label={t("auditScopePick")} />
						<span>{t("auditScopePick")}</span>
						<input className="mono" value={range} placeholder={t("auditScopePh")} onFocus={() => setScope("pick")} onChange={(e) => { setRange(e.target.value); setScope("pick"); }}
							aria-invalid={bad} aria-label={t("auditScopePh")} />
					</label>
					{bad && <span className="err">{t("auditScopeBad").replace("{n}", String(pages))}</span>}
				</div>
				<div className="audit-pick" role="group" aria-label={t("auditWhat")}>
					{PICKABLE.map((x) => (
						<label key={x.k} className={kinds.includes(x.k) ? "on" : undefined}>
							<input type="checkbox" className={"tick k-" + x.k} checked={kinds.includes(x.k)} onChange={() => toggle(x.k)} />
							<span><b>{t(x.label)}</b><span>{t(x.hint)}</span></span>
						</label>
					))}
				</div>
				<label className="audit-note">
					<span className="lbl">{t("auditNote")}</span>
					<textarea className="field" rows={3} value={note ?? ""} disabled={note === null} onChange={(e) => setNote(e.target.value)} placeholder={t("auditNotePh")} />
					<span className="dim">{t("auditNoteHint")}</span>
				</label>
				<div className="audit-foot">
					{report ? <button className="ghost" onClick={() => setSetup(false)}>{t("auditBack")}</button> : <button className="ghost" onClick={onDone}>{t("cancel")}</button>}
					<button className="send" disabled={!kinds.length || note === null || !count} onClick={() => run(kinds, only)}>{t("auditStart").replace("{n}", String(count))}</button>
				</div>
			</div>
		);
	}

	return <AuditResult report={report} kind={kind} setKind={setKind} onSetup={() => setSetup(true)} onAgain={() => run()} onDone={onDone} />;
}

/** 문제 — 묶음 머리의 이름과 왜 문제인지. 차례가 곧 목록 순서다:
 *  Claude 검토 → 보는 사람이 못 읽는 것(잘림 · 흐린 글 · 여백) → 일관성(제목 자리 · 서식) → 표현 */
const RULES: [string, Key, Key][] = [
	["review", "auditRuleReview", "auditRuleReviewWhy"],
	["overflow", "auditRuleOverflow", "auditRuleOverflowWhy"],
	["spill", "auditRuleSpill", "auditRuleSpillWhy"],
	["alt", "auditRuleAlt", "auditRuleAltWhy"],
	["contrast", "auditRuleContrast", "auditRuleContrastWhy"],
	["margin", "auditRuleMargin", "auditRuleMarginWhy"],
	["titlePos", "auditRuleTitlePos", "auditRuleTitlePosWhy"],
	["font", "auditRuleFont", "auditRuleFontWhy"],
	["color", "auditRuleColor", "auditRuleColorWhy"],
	["size", "auditRuleSize", "auditRuleSizeWhy"],
	["levels", "auditRuleLevels", "auditRuleLevelsWhy"],
	["radius", "auditRuleRadius", "auditRuleRadiusWhy"],
	["shadow", "auditRuleShadow", "auditRuleShadowWhy"],
	["dash", "auditRuleDash", "auditRuleDashWhy"],
	["emoji", "auditRuleEmoji", "auditRuleEmojiWhy"],
	["gradient", "auditRuleGradient", "auditRuleGradientWhy"],
	["glow", "auditRuleGlow", "auditRuleGlowWhy"],
];
const groupOf = (rule: string) => (rule.startsWith("review:") ? "review" : rule);
/** 템플릿 회색이 흐린 것 — 쪽이 아니라 템플릿 탓이라 Claude 에게 보내지 않는다 (audit.ts auditFixPrompt) */
const MANUAL = "contrastTpl";
/** 목록 묶기 — 이 PC 에 기억한다 */
const VIEW_KEY = "cppt.checkGroup";

type Item = { f: Finding; i: number; key: string; s: { id: string; no: number; title?: string } };

/** 점검 결과 — 머리(보낼 건수) · 프레젠테이션 띠(어디에 몰렸나) · 목록(무엇이 걸렸나) · 바닥(수정 요청).
 *  2026.11.30 : 목록을 문제별로 묶었다. 슬라이드 차례대로 쏟아 놓으면 같은 문제가 여러 슬라이드에 흩어져 읽혔고,
 *               넣고 빼는 판단도 대개 문제 단위다(「그라데이션은 일부러, 흐린 글은 모두 고쳐」). 묶음 머리에 이름 · 왜 문제인지 · 묶음 체크를 두고,
 *               아래에 걸린 슬라이드를 한 줄씩(번호 · 제목 · 값). 슬라이드별 보기는 전환으로 남긴다.
 *               템플릿 탓이라 Claude 가 고칠 수 없는 것은 「직접 고칠 것」으로 떼어 맨 아래에 둔다 */
function AuditResult({ report, kind, setKind, onSetup, onAgain, onDone }: {
	report: AuditReport; kind: AuditKind | "all"; setKind: (k: AuditKind | "all") => void;
	onSetup: () => void; onAgain: () => void; onDone: () => void;
}) {
	const t = useT();
	const skip = useCheck((s) => s.skip);
	const revs = useCheck((s) => s.revs);
	const rev = useDeck((s) => s.rev);
	const cur = useDeck((s) => s.deck?.slides[s.current]?.id);
	const [view, setView] = useState<"issue" | "slide">(() => { try { return localStorage.getItem(VIEW_KEY) === "slide" ? "slide" : "issue"; } catch { return "issue"; } });
	const pickView = (v: "issue" | "slide") => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch {} };
	const off = new Set(skip);
	const stale = (id: string) => (rev[id] || 0) !== (revs[id] || 0);
	// 2026.12.01 : 항목(Item · findingKey 글)을 건수 · 갈래 단추마다, 그릴 때마다(체크 하나 누를 때마다) 새로 만들었다 — 한 번 그리는 데 열 번 남짓.
	//              보고서가 바뀔 때 한 번만 만들고 갈래는 거르기만 한다. 슬라이드마다 전체 목록을 다시 거르던 프레젠테이션 띠 · 슬라이드별 보기도 한 번 나눠 둔다
	const base = useMemo(() => report.slides.flatMap((s) => s.findings.map((f, i): Item => ({ f, i, key: findingKey(s.id, i), s }))), [report]);
	const items = (k: AuditKind | "all"): Item[] => (k === "all" ? base : base.filter((x) => x.f.kind === k));
	// 건수 · 프레젠테이션 띠 · 수정 요청은 넣은 것만 센다 — Claude 가 의도한 것으로 본 것(ok) · 체크를 푼 것(skip) · 직접 고칠 것(템플릿)은 뺀다
	const sendable = (x: Item) => !x.f.ok && x.f.rule !== MANUAL;
	const todo = (x: Item) => sendable(x) && !off.has(x.key);
	const count = (k: AuditKind | "all") => items(k).filter(todo).length;
	const found = (k: AuditKind | "all") => items(k).filter((x) => !x.f.ok).length;
	const all = items(kind);
	const total = count("all");
	const sending = count(kind);
	const left = all.filter((x) => sendable(x) && off.has(x.key)).length;
	const slidesHit = new Set(all.filter(todo).map((x) => x.s.id)).size;
	const bySlide = new Map<string, Item[]>(), listOf = new Map<string, Item[]>();
	const put = (m: Map<string, Item[]>, k: string, x: Item) => { const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); };
	for (const x of all) {
		if (todo(x)) put(bySlide, x.s.id, x);
		if (x.f.rule !== MANUAL) put(listOf, x.s.id, x);
	}
	const strip = (id: string) => bySlide.get(id) ?? [];
	const most = Math.max(1, ...report.slides.map((s) => strip(s.id).length));
	const go = (slide: string, i: number) => { focus(slide, i); onDone(); };
	/** 바로 고치기 (2026.12.01) — 자동 맞춤은 그 상자들에 한 번에(되돌리기 한 칸), 대체 텍스트는 그 쪽으로 가서 요소를 고르고 창을 연다 */
	const act = async (x: Item) => {
		const a = x.f.act!;
		if (a.kind === "fit") {
			await useDeck.getState().applyDirect(x.s.id, [], { t: "batch", ops: a.paths.map((path) => ({ path, op: { t: "attr", attrs: { "data-fit": "shrink" } } })) });
			return;
		}
		go(x.s.id, x.i);
		// 쪽을 넘기면 무대 창이 새로 뜬다 — 뜬 뒤에 고른다 (편집 모드 창만 받는다)
		setTimeout(() => { for (const w of useDeck.getState().frames) tell(w, { t: "selectPath", path: a.paths[0] }); useFind.getState().show("alt"); }, 700);
	};
	const fix = async () => {
		const { auditFixPrompt } = await import("../lib/audit");
		const text = auditFixPrompt(report, kind === "all" ? undefined : [kind], (id, i) => off.has(findingKey(id, i)));
		if (!text) return;
		onDone();
		hideCheck();
		useDeck.getState().send(text);
	};
	const canFix = sending > 0 || !!report.note;
	const dense = report.slides.length > 24;
	const scopeNos = report.scope ? report.slides.map((s) => s.no) : null;

	// 문제별 묶음 — RULES 차례, 모르는 규칙은 뒤에
	const manual = all.filter((x) => x.f.rule === MANUAL);
	const byRule = new Map<string, Item[]>();
	for (const x of all) if (x.f.rule !== MANUAL) put(byRule, groupOf(x.f.rule), x);
	const order = (g: string) => { const k = RULES.findIndex((r) => r[0] === g); return k < 0 ? RULES.length : k; };
	const groups = [...byRule.entries()].sort((a, b) => order(a[0]) - order(b[0]));
	// Claude 검토는 무거운 것부터
	const SEV = { high: 0, medium: 1, low: 2 };
	const rows = (g: string, xs: Item[]) => (g === "review" ? [...xs].sort((a, b) => SEV[a.f.sev ?? "medium"] - SEV[b.f.sev ?? "medium"]) : xs);

	/** 묶음 · 슬라이드 머리 체크 — 안의 보낼 항목을 한꺼번에. 일부만 넣었으면 가로줄 */
	const groupTick = (xs: Item[], cls: string, label: string) => {
		const keys = xs.filter(sendable).map((x) => x.key);
		if (!keys.length) return <span />;
		const on = keys.filter((k) => !off.has(k)).length;
		return <input type="checkbox" className={cls} checked={on > 0} ref={(el) => { if (el) el.indeterminate = on > 0 && on < keys.length; }}
			onChange={() => toggleSkip(keys)} aria-label={label} title={label} />;
	};
	/** 항목 한 줄 — lead 는 줄 머리(문제별: 슬라이드 번호 · 제목, 슬라이드별: 문제 이름), body 는 그 뒤 */
	const line = (x: Item, lead: ReactNode, body: ReactNode, tail?: ReactNode) => x.f.ok ? (
		// Claude 검토가 의도한 것으로 본 규칙 결과 — 체크 자리에 점선 고리, 까닭을 흐리게. 수정 요청에는 실리지 않는다
		<li key={x.key} className="ok">
			<i className={"tick-ph k-" + x.f.kind} aria-hidden />
			<div className="fi">{lead}<span className="msg"><s>{body}</s><span className="why">{t("reviewIntended")} · {x.f.ok}</span></span></div>
		</li>
	) : (
		<li key={x.key} className={off.has(x.key) ? "off" : undefined}>
			<input type="checkbox" className={"tick k-" + x.f.kind} checked={!off.has(x.key)} onChange={() => toggleSkip([x.key])} aria-label={t("auditInclude")} title={t("auditInclude")} />
			<button className="fi" onClick={() => go(x.s.id, x.i)} title={t("auditShow")}>
				{lead}
				<span className="msg">{x.f.sev === "high" && <em className="sev">{t("reviewHigh")}</em>}{body}</span>
				{tail}
			</button>
			{x.f.act && <button className="fix-act" onClick={() => void act(x)}>{t(x.f.act.kind === "fit" ? "auditFitOn" : "auditAltWrite")}</button>}
		</li>
	);
	const slideLead = (x: Item) => <span className="sno mono">{String(x.s.no).padStart(2, "0")}</span>;
	const ruleName = (f: Finding) => { const r = RULES.find((x) => x[0] === groupOf(f.rule)); return r ? t(r[1]) : f.msg; };

	return (
		<div className="pop audit">
			{/* 머리 — 판정 숫자가 가장 먼저 읽히게. 다시 돌리는 일(설정 · 다시 점검)은 여기에, 바닥에는 결정(수정 요청) 하나만 둔다 */}
			<div className="audit-verdict">
				{found("all") ? (
					<p className="big"><b className="mono">{sending}</b><span>{t("auditSummaryTail").replace("{s}", String(slidesHit))}</span></p>
				) : (
					<p className="big clean"><i aria-hidden>✓</i><span>{t("auditClean")}</span></p>
				)}
				<span className="tools">
					<button onClick={onSetup}>{t("auditSetup")}</button>
					<button onClick={onAgain}>{t("auditAgain")}</button>
				</span>
				<span className="meta">{[scopeNos && t("auditScopeOf").replace("{v}", rangeText(scopeNos)), report.template ? t("auditOf").replace("{v}", report.template) : t("auditNoTemplate")].filter(Boolean).join(" · ")}</span>
				{report.note && <span className="audit-noted" title={report.note}><b>{t("auditNote")}</b>{report.note.replace(/\s+/g, " ")}</span>}
				{report.reviewError && <span className="audit-err" title={report.reviewError}>{t("reviewFailed")}: {report.reviewError}</span>}
			</div>
			{found("all") > 0 && (
				<div className="audit-deck">
					<div className="audit-strip" role="group" aria-label={t("auditStrip")}>
						{report.slides.map((s) => {
							const fs = strip(s.id);
							const tip = `${s.no}. ${s.title || t("untitled")} · ${fs.length ? t("auditCount").replace("{n}", String(fs.length)) : t("auditNone")}`;
							return (
								<button key={s.id} className={(s.id === cur ? "on" : "") + (stale(s.id) ? " stale" : "")} disabled={!fs.length} title={tip} aria-label={tip}
									onClick={() => go(s.id, fs[0].i)}>
									<span className="col"><span className="bar" style={{ height: `${(fs.length / most) * 100}%` }}>
										{KINDS.map((x) => { const n = fs.filter((y) => y.f.kind === x.k).length; return n ? <i key={x.k} className={"k-" + x.k} style={{ flexGrow: n }} /> : null; })}
									</span></span>
									<span className="no mono">{!dense || fs.length || s.id === cur ? s.no : ""}</span>
								</button>
							);
						})}
					</div>
					<div className="audit-deck-row">
						{/* 갈래 — 띠의 범례이자 거르기 */}
						{report.kinds.length > 1 ? (
							<div className="audit-kinds" role="group" aria-label={t("auditFilter")}>
								<button aria-pressed={kind === "all"} onClick={() => setKind("all")}>{t("auditAll")}<span className="mono">{total}</span></button>
								{KINDS.filter((x) => report.kinds.includes(x.k)).map((x) => (
									<button key={x.k} aria-pressed={kind === x.k} disabled={!found(x.k)} onClick={() => setKind(kind === x.k ? "all" : x.k)}>
										<i className={"dot k-" + x.k} aria-hidden />{t(x.label)}<span className="mono">{count(x.k)}</span>
									</button>
								))}
							</div>
						) : <span />}
						<div className="audit-view" role="radiogroup" aria-label={t("auditView")}>
							<button role="radio" aria-checked={view === "issue"} onClick={() => pickView("issue")}>{t("auditByIssue")}</button>
							<button role="radio" aria-checked={view === "slide"} onClick={() => pickView("slide")}>{t("auditBySlide")}</button>
						</div>
					</div>
				</div>
			)}
			{all.length > 0 && (
				<div className="audit-list">
					{view === "issue" ? groups.map(([g, xs]) => {
						const r = RULES.find((x) => x[0] === g);
						const n = xs.filter(todo).length;
						return (
							<section key={g} className="grp">
								<div className="slide-row grp-head">
									{groupTick(xs, "tick k-" + xs[0].f.kind, t("auditIncludeGroup"))}
									<div className="gt">
										<b>{r ? t(r[1]) : g}</b>
										{r && <span className="why">{t(r[2])}</span>}
									</div>
									{n > 0 && <span className="n mono">{n}</span>}
								</div>
								<ul>
									{/* 규칙 묶음은 슬라이드 번호 · 제목 · 값(글꼴 · 색 · 곳 수), Claude 검토는 짚은 말 그대로 */}
									{rows(g, xs).map((x) => g === "review"
										? line(x, slideLead(x), x.f.msg)
										: line(x, slideLead(x), <>{x.s.title || t("untitled")}{stale(x.s.id) && <span className="tag">{t("auditEdited")}</span>}</>, x.f.detail ? <span className="kn">{x.f.detail}</span> : undefined))}
								</ul>
							</section>
						);
					}) : report.slides.map((s) => {
						const xs = listOf.get(s.id) ?? [];
						if (!xs.length) return null;
						const n = xs.filter(todo).length;
						return (
							<section key={s.id} className={s.id === cur ? "cur" : undefined}>
								<div className="slide-row">
									{groupTick(xs, "tick", t("auditIncludeSlide"))}
									<button onClick={() => go(s.id, (xs.find(todo) ?? xs[0]).i)} title={s.title}>
										<span className="no mono">{String(s.no).padStart(2, "0")}</span><span className="t">{s.title || t("untitled")}</span>
										{stale(s.id) && <span className="tag">{t("auditEdited")}</span>}
									</button>
									{n > 0 && <span className="n mono">{n}</span>}
								</div>
								<ul>
									{xs.map((x) => line(x, null, x.f.kind === "review" ? x.f.msg : <>{ruleName(x.f)}{x.f.detail && <span className="dv"> {x.f.detail}</span>}</>, kind === "all" ? <span className="kn">{t(kindLabel(x.f.kind))}</span> : undefined))}
								</ul>
							</section>
						);
					})}
					{manual.length > 0 && (
						// 직접 고칠 것 — 템플릿 회색처럼 쪽이 아니라 템플릿을 고쳐야 풀리는 것. 체크가 없다(Claude 에게 보내지 않는다)
						<section className="grp manual">
							<div className="slide-row grp-head">
								<i className="tick-ph" aria-hidden />
								<div className="gt"><b>{t("auditManual")}</b><span className="why">{t("auditManualHint")}</span></div>
							</div>
							<ul>
								{manual.map((x) => (
									<li key={x.key}>
										<span />
										<button className="fi" onClick={() => go(x.s.id, x.i)} title={t("auditShow")}>{slideLead(x)}<span className="msg">{x.f.msg}</span></button>
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			)}
			{(canFix || left > 0) && (
				<div className="audit-foot">
					{left > 0 && <span className="left">{t("auditLeft").replace("{n}", String(left))}<button onClick={() => toggleSkip(all.filter((x) => off.has(x.key)).map((x) => x.key))} title={t("auditRestore")}>{t("auditRestoreShort")}</button></span>}
					{canFix && <button className="send" onClick={fix}>{sending ? t("auditFix").replace("{n}", String(sending)) : t("auditFixNote")}</button>}
				</div>
			)}
		</div>
	);
}

/** 쪽 설정 — 워드의 쪽 설정처럼 이 프레젠테이션의 여백을 네 변으로 정한다. theme.css 의 --margin-t · -r · -b · -l 과 deck.json 에 남고,
 *  Claude 에게도 매 턴 그 값이 실린다(prompt.ts pageRules). 이미 있는 쪽은 숫자를 직접 쓴 곳이 있어 저절로 따라오지 않으므로, 맞추기를 함께 맡길 수 있다 */
function PagePop({ onDone }: { onDone: () => void }) {
	const t = useT();
	const deck = useDeck((s) => s.deck)!;
	const dir = useDeck((s) => s.dir);
	const tpl = deckTemplate(useSettings.getState().s, deck);
	const base = tpl?.margin ?? 72;
	const cur = pageMargins(deck, tpl) ?? { t: base, r: base, b: base, l: base };
	const [m, setM] = useState<Margins>(cur);
	const [linked, setLinked] = useState(cur.t === cur.r && cur.r === cur.b && cur.b === cur.l);
	const [refit, setRefit] = useState(true);
	const guides = useGuides();
	const SIDES: { k: keyof Margins; label: Key }[] = [{ k: "t", label: "pageTop" }, { k: "b", label: "pageBottom" }, { k: "l", label: "pageLeft" }, { k: "r", label: "pageRight" }];
	const clamp = (v: number, k: keyof Margins) => Math.max(0, Math.min(Math.round(v) || 0, Math.floor((k === "t" || k === "b" ? deck.size.h : deck.size.w) / 2) - 20));
	const put = (k: keyof Margins, v: number) => setM((x) => (linked ? { t: clamp(v, "t"), r: clamp(v, "r"), b: clamp(v, "b"), l: clamp(v, "l") } : { ...x, [k]: clamp(v, k) }));
	const preset = (v: number) => setM({ t: v, r: v, b: v, l: v });
	const same = (a: Margins, b: Margins) => a.t === b.t && a.r === b.r && a.b === b.b && a.l === b.l;
	const apply = async (next: Margins | null) => {
		const st = useDeck.getState();
		onDone();
		try {
			await api.writeText(dir, "theme.css", repageCss(await api.readText(dir, "theme.css"), next));
			const { page: _, ...rest } = deck;
			await st.saveDeck(next ? { ...rest, page: { margin: next } } : rest);
			st.notify(next ? t("pageDone").replace("{v}", `${next.t} · ${next.r} · ${next.b} · ${next.l}`) : t("pageReset"), "ok");
			const eff = next ?? { t: base, r: base, b: base, l: base };
			if (refit && !same(eff, cur)) {
				st.send(`Page setup changed: margins are now top ${eff.t}px, right ${eff.r}px, bottom ${eff.b}px, left ${eff.l}px${next ? " (var(--margin-t), var(--margin-r), var(--margin-b), var(--margin-l))" : " (var(--margin))"}. Update every slide so its text and content sit inside the new margins, using the variables instead of fixed numbers. Do not change the content or the design otherwise.`);
			}
		} catch (e) { st.notify(String(e), "err"); }
	};
	return (
		<div className="pop page-set">
			<div className="head"><b>{t("pageSetup")}</b><span>{t("pageSize").replace("{w}", String(deck.size.w)).replace("{h}", String(deck.size.h))}</span></div>
			<div className="page-body">
				{/* 쪽 미리보기 — 여백 안쪽이 글이 놓일 자리 */}
				<div className="page-mini" style={{ aspectRatio: `${deck.size.w} / ${deck.size.h}` }} aria-hidden>
					<i style={{ left: `${(m.l / deck.size.w) * 100}%`, right: `${(m.r / deck.size.w) * 100}%`, top: `${(m.t / deck.size.h) * 100}%`, bottom: `${(m.b / deck.size.h) * 100}%` }} />
				</div>
				<div className="page-fields">
					{SIDES.map((x) => (
						<label key={x.k}>
							<span>{t(x.label)}</span>
							<input className="field mono" type="number" min={0} step={4} value={m[x.k]} onChange={(e) => put(x.k, +e.target.value)} />
							<span className="dim">px</span>
						</label>
					))}
				</div>
			</div>
			<label className="check"><input type="checkbox" checked={linked} onChange={() => { setLinked(!linked); if (!linked) preset(m.t); }} /><span>{t("pageLinked")}</span></label>
			<div className="seg" role="group" aria-label={t("pagePresets")}>
				<button onClick={() => preset(40)}>{t("pageNarrow")} 40</button>
				<button onClick={() => preset(base)}>{t("pageNormal")} {base}</button>
				<button onClick={() => preset(Math.round(base * 1.5))}>{t("pageWide")} {Math.round(base * 1.5)}</button>
			</div>
			<label className="check"><input type="checkbox" checked={guides.on} onChange={() => guides.set(!guides.on)} /><span>{t("pageGuides")}</span></label>
			<label className="check"><input type="checkbox" checked={refit} onChange={() => setRefit(!refit)} /><span>{t("pageRefit")}</span></label>
			<div className="acts">
				{deck.page && <button className="ghost" onClick={() => apply(null)} title={t("pageFollowHint")}>{t("pageFollow")}</button>}
				<button className="ghost" onClick={onDone}>{t("cancel")}</button>
				<button className="send" disabled={!!deck.page && same(m, cur)} onClick={() => apply(m)}>{t("pageApply")}</button>
			</div>
		</div>
	);
}
