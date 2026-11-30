// 제목 줄의 프레젠테이션 일 — 오른쪽(DeckActions)은 점검 · 내보내기, 덱 이름 옆(DeckMenu)은 이름 바꾸기 · 페이지 설정 · 폴더 열기. 누른 단추 아래에 작은 띄움 상자로 편다.
// 2026.11.18 : 내보내기의 「비교」는 무대 도구 띠 오른쪽으로 옮겼다 — 내보내는 일이 아니라 무대에서 보는 일이다.
// 2026.11.26 : 「점검」(처음 이름은 감사)을 더했다 — 서식 · 배치 · 표현 규칙에 걸린 곳을 쪽마다 짚고, 고르면 Claude 에게 고치게 한다 (audit.ts).
//              「쪽 설정」을 더했다 — 덱의 쪽 여백을 네 변으로 정한다.
// 2026.11.27 : 점검에 「Claude 검토」 갈래를 더했다 — 규칙 점검이 잰 것과 쪽 그림을 함께 넘겨, 규칙이 못 보는 것을 짚고 규칙 결과 가운데 의도한 것을 가린다 (review.ts).
// 2026.11.30 : 제목 줄 오른쪽의 단추(페이지 설정 · 점검 · 내보내기 · 버전 만들기)가 같은 무게로 서 있었다.
//              「버전 만들기」는 이름을 붙여 PPTX 를 내는 일이라 내보내기 상자 맨 위로 합치고, 덱마다 한 번 정하는 페이지 설정 · 폴더 열기는 덱 이름 옆 메뉴로 옮겼다
import { save } from "@tauri-apps/plugin-dialog";
import { type RefObject, useEffect, useRef, useState } from "react";
import { api, join } from "../lib/api";
import { type Margins, repageCss, safeName } from "../lib/deck";
import { AUDIT_KINDS, type AuditKind, type AuditReport } from "../lib/audit";
import { findingKey, focus, hideCheck, runCheck, toggleSkip, useCheck, useGuides } from "../lib/checkView";
import { type Key, useT } from "../lib/i18n";
import { deckTemplate, pageMargins } from "../lib/prompt";
import { useSettings } from "../lib/settings";
import { me, useDeck, verOf } from "../lib/store";
import { remote } from "../lib/transport";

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
		return () => removeEventListener("keydown", k);
	}, []);
	const busy = useDeck((s) => !!s.busy || !!s.running);
	// 왜 막혔는지 — 2026.11.27 : 팀원 요청이 돌 때도 이유 없이 회색이었다
	const why = useDeck((s) => (!s.busy && s.running ? t("busyClaude") : undefined));
	return (
		<span ref={ref} className="deck-acts">
			<button className={"tb-btn" + (open === "audit" ? " on" : "")} onClick={() => flip("audit")} disabled={busy}>{t("audit")}</button>
			{/* 작업을 끝내는 곳 — 제목 줄에서 이것 하나만 테를 둘러, 끝낼 때 찾는 자리를 정한다 */}
			<button className={"tb-btn out" + (open === "export" ? " on" : "")} onClick={() => flip("export")} disabled={busy} title={why ?? `${t("export")} (Ctrl+E)`}>{t("export")}</button>
			{open === "audit" && <AuditPop onDone={() => setOpen("")} />}
			{open === "export" && <ExportPop onDone={() => setOpen("")} />}
		</span>
	);
}

/** 덱 이름 옆 메뉴 — 덱마다 한 번 정하는 것. 이름은 제목 칸에서 바로 고치므로 메뉴는 그 칸으로 보낸다 */
export function DeckMenu({ titleRef }: { titleRef: RefObject<HTMLInputElement | null> }) {
	const t = useT();
	const { open, setOpen, ref, flip } = usePop<"menu" | "page">();
	const dir = useDeck((s) => s.dir);
	const busy = useDeck((s) => !!s.busy || !!s.running);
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
					<button role="menuitem" onClick={() => { setOpen(""); api.reveal(join(dir, "deck.json")); }}>{t("openFolder")}<span>↗</span></button>
				</div>
			)}
			{open === "page" && <PagePop onDone={() => setOpen("")} />}
		</span>
	);
}

/** 내보내기 — 위는 버전으로 남기기(이름 · 설명을 붙여 PPTX 를 만들고 아래 목록에 남는다), 가운데는 파일만 내보내기.
 *  두 PPTX 는 「무엇이 되는가」 한 줄로 가른다. 이름 뒤 작은 꼬리표만으로는 둘의 차이를 몰랐다.
 *  설명에는 지난 버전 뒤 보낸 요청을 미리 채운다 — 무엇이 묶여 나가는지 보이게. 사용자가 고쳐 쓴다 */
function ExportPop({ onDone }: { onDone: () => void }) {
	const t = useT();
	const { deck, dir, exportTo, notify } = useDeck.getState();
	const releases = useDeck((s) => s.releases);
	const versions = useDeck((s) => s.versions);
	const turns = useDeck((s) => s.turns);
	const release = useDeck((s) => s.release);
	const last = releases[releases.length - 1];
	const since = turns.filter((x) => x.version && x.request && (!last || x.version.n > last.n));
	const [name, setName] = useState("");
	const [notes, setNotes] = useState(() => since.map((x) => "- " + x.request.replace(/\s+/g, " ").slice(0, 80)).join("\n"));
	const next = `v${releases.length + 1}`;
	const n = versions[0]?.n ?? 0;
	const make = () => { onDone(); release(name, notes); };
	// 꼬리는 화면의 변경 번호와 같은 #n — 2026.11.30 : _v{n} 이었는데 v 는 이제 버전(v1 · v2)을 뜻한다
	const base = `${safeName(deck!.title)}_#${n}`;
	const pptx = async (exact: boolean) => {
		onDone();
		const p = await save({ defaultPath: base + (exact ? "_exact" : "") + ".pptx", filters: [{ name: "PowerPoint", extensions: ["pptx"] }] });
		if (p) exportTo(p, exact);
	};
	return (
		<div className="pop export">
			<section className="keep">
				<div className="head">
					<b>{t("exportKeep")}</b>
					<span>{t("releaseOf").replace("{v}", `#${n}`)}{last ? ` · ${t("releaseSince").replace("{r}", verOf(last.tag)).replace("{n}", String(since.length))}` : ""}</span>
				</div>
				<input className="field" autoFocus placeholder={t("releaseName")} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") make(); }} />
				<textarea className="field" rows={3} placeholder={t("versionNote")} value={notes} onChange={(e) => setNotes(e.target.value)} />
				<div className="acts"><button className="send" onClick={make}>{t("releaseMake").replace("{r}", next)}</button></div>
			</section>
			<div className="list">
				<span className="lbl">{t("exportFileOnly")}</span>
				<button onClick={() => pptx(false)}>{t("pptxEditable")}<span>{t("pptxEditableHint")}</span></button>
				<button onClick={() => pptx(true)}>{t("pptxExact")}<span>{t("pptxExactHint")}</span></button>
				<button onClick={async () => {
					onDone();
					const p = await save({ defaultPath: base + ".cppt", filters: [{ name: "ClaudePPT", extensions: ["cppt"] }] });
					if (p) { await api.commit(dir, t("direct"), me()).catch(() => {}); await api.pack(dir, p).then(() => notify(p.split(/[\\/]/).pop()!), (e) => notify(String(e), "err")); }
				}}>
					{t("cppt")}<span>{t("cpptHint")}</span>
				</button>
			</div>
			{releases.length > 0 && (
				<div className="rels">
					{/* 변경 기록과 같은 꼬리표 · 변경 알약. 알약은 대화에서처럼 그 시점을 보고, ↗ 는 만든 PPTX 가 있는 폴더를 연다 */}
					{[...releases].reverse().map((r) => {
						const c = versions.find((v) => v.n === r.n);
						return (
							<div key={r.tag}>
								<i className="rtag">{verOf(r.tag)}</i>
								<span>{r.name}</span>
								<button className={"node" + (c && c === versions[0] ? " head" : "")} disabled={!c} onClick={() => { if (c) { onDone(); useDeck.getState().setPreview(c); } }} title={c?.subject}>#{r.n}</button>
								<button className="open" title={r.file} aria-label={r.file} onClick={() => api.reveal(join(dir, r.file))}>↗</button>
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
}

/** 점검 갈래 — 이름과 무엇을 보는지 한 줄 */
const KINDS: { k: AuditKind; label: Key; hint: Key }[] = [
	{ k: "template", label: "auditKindTemplate", hint: "auditKindTemplateHint" },
	{ k: "layout", label: "auditKindLayout", hint: "auditKindLayoutHint" },
	{ k: "slop", label: "auditKindSlop", hint: "auditKindSlopHint" },
	{ k: "review", label: "auditKindReview", hint: "auditKindReviewHint" },
];
/** 고를 수 있는 갈래 — 공유 덱 창(브라우저)에서는 이 PC 의 Claude 를 띄울 수 없어 Claude 검토를 뺀다 */
const PICKABLE = KINDS.filter((x) => !remote || x.k !== "review");
const kindLabel = (k: AuditKind): Key => KINDS.find((x) => x.k === k)!.label;
/** 고른 갈래 — 이 PC 에 기억한다 */
const KINDS_KEY = "cppt.checkKinds";
const savedKinds = (): AuditKind[] => {
	try { const v = JSON.parse(localStorage.getItem(KINDS_KEY) || "null"); if (Array.isArray(v)) { const ok = v.filter((k) => PICKABLE.some((x) => x.k === k)); if (ok.length) return ok; } } catch {}
	// 처음에는 규칙 갈래만 — Claude 검토는 몇 분 걸리고 사용량을 쓴다
	return AUDIT_KINDS;
};

/** 점검 — 누르면 먼저 무엇을 볼지(갈래 · 추가 지시)를 정하고 「점검 시작」. 결과의 항목을 누르면 그 쪽으로 가서 걸린 요소를 무대에 표시한다.
 *  2026.11.26 : 누르자마자 돌던 것을 시작 화면으로 바꿨다. 규칙 점검은 자동이고, 사람이 적은 지시는 「Claude 에게 고치기」에 함께 실린다 */
function AuditPop({ onDone }: { onDone: () => void }) {
	const t = useT();
	const dir = useDeck((s) => s.dir);
	const report = useCheck((s) => s.report);
	const pages = useDeck((s) => s.deck?.slides.length ?? 0);
	const [setup, setSetup] = useState(!report);
	const [kinds, setKinds] = useState<AuditKind[]>(savedKinds);
	// 추가 지시 — 덱 안 파일에 둔다. 읽기 전에는 null
	const [note, setNote] = useState<string | null>(null);
	const loaded = useRef("");
	useEffect(() => { import("../lib/audit").then((a) => a.readAuditNote(dir)).then((n) => { loaded.current = n; setNote(n); }); }, [dir]);
	const [step, setStep] = useState<[number, number, string?] | null>(null);
	const [kind, setKind] = useState<AuditKind | "all">("all");
	const run = async (ks?: AuditKind[]) => {
		const { deck, notify } = useDeck.getState();
		if (!deck) return;
		try { localStorage.setItem(KINDS_KEY, JSON.stringify(kinds)); } catch {}
		setStep([0, deck.slides.length]);
		try {
			if (note !== null && note.trim() !== loaded.current) {
				const { writeAuditNote } = await import("../lib/audit");
				await writeAuditNote(dir, note);
				loaded.current = note.trim();
			}
			await runCheck((i, n, msg) => setStep([i, n, msg]), ks);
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
		// 2026.11.30 : 결과 화면과 같은 판 — 머리 · 갈래 띠 · 추가 지시 · 바닥 결정. 넣기 체크도 결과처럼 줄 끝에 둔다
		return (
			<div className="pop audit">
				<div className="audit-verdict">
					<p className="big title">{t("audit")}</p>
					<span className="meta wrap">{t("auditIntro")}</span>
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
					<button className="send" disabled={!kinds.length || note === null} onClick={() => run(kinds)}>{t("auditStart").replace("{n}", String(pages))}</button>
				</div>
			</div>
		);
	}

	return <AuditResult report={report} kind={kind} setKind={setKind} onSetup={() => setSetup(true)} onAgain={() => run()} onDone={onDone} />;
}

/** 점검 결과 — 위는 덱 띠(쪽마다 걸린 건수를 갈래 색으로 쌓은 칸), 아래는 쪽별 항목.
 *  2026.11.30 : 쪽 목록만으로는 어느 쪽에 몰렸는지 끝까지 내려야 알았다. 덱 차례대로 칸을 세워 몰린 곳이 먼저 보이게 하고,
 *               항목마다 체크를 두어 일부러 그렇게 둔 것은 고치기에서 뺀다 (단추에 보낼 건수가 붙는다). 갈래를 하나만 고르면 줄마다 갈래 이름을 떼고,
 *               점검 뒤 고친 쪽은 「점검 뒤 고침」으로 알린다 — 이미 고쳤을 수 있는 항목이다
 *  2026.11.30 : 판정표처럼 다시 짰다 — 머리는 큰 숫자(고른 갈래의 건수), 띠 아래 쪽 번호, 갈래 탭은 띠의 범례로 합쳤다.
 *               메시지가 줄 머리에 오고 갈래 이름은 줄 끝으로. 설정 · 다시 점검은 머리로 올려 바닥에는 수정 요청 하나만 둔다.
 *               기본 체크박스와 갈래 색 점을 「갈래 색 체크」(.tick) 하나로 합쳤다 — 줄 앞에 점 · 체크 두 개가 서서 내용보다 먼저 읽혔다.
 *               숫자 · 띠 · 갈래 건수는 넣은 것(보낼 것)만 센다. 머리 숫자와 단추 건수가 달라 보이던 것을 맞췄다 */
function AuditResult({ report, kind, setKind, onSetup, onAgain, onDone }: {
	report: AuditReport; kind: AuditKind | "all"; setKind: (k: AuditKind | "all") => void;
	onSetup: () => void; onAgain: () => void; onDone: () => void;
}) {
	const t = useT();
	const skip = useCheck((s) => s.skip);
	const revs = useCheck((s) => s.revs);
	const rev = useDeck((s) => s.rev);
	const cur = useDeck((s) => s.deck?.slides[s.current]?.id);
	const off = new Set(skip);
	const stale = (id: string) => (rev[id] || 0) !== (revs[id] || 0);
	const keep = (k: AuditKind | "all") => (f: { kind: AuditKind }) => k === "all" || f.kind === k;
	const pick = (k: AuditKind | "all") => report.slides.map((s) => ({ ...s, findings: s.findings.map((f, i) => ({ f, i, key: findingKey(s.id, i) })).filter((x) => keep(k)(x.f)) })).filter((s) => s.findings.length);
	const shown = pick(kind);
	// 건수 · 덱 띠 · 수정 요청은 넣은 것만 센다 — Claude 검토가 의도한 것으로 본 것(ok) · 체크를 푼 것(skip)은 뺀다 (목록에는 제자리에 흐리게 남는다)
	const todo = (x: { f: { ok?: string }; key: string }) => !x.f.ok && !off.has(x.key);
	const count = (k: AuditKind | "all") => pick(k).reduce((n, s) => n + s.findings.filter(todo).length, 0);
	const found = (k: AuditKind | "all") => pick(k).reduce((n, s) => n + s.findings.filter((x) => !x.f.ok).length, 0);
	const live = (k: AuditKind | "all") => pick(k).filter((s) => s.findings.some(todo));
	const total = count("all");
	const sending = count(kind);
	const left = found(kind) - sending;
	const strip = (s: AuditReport["slides"][number]) => s.findings.map((f, i) => ({ f, i, key: findingKey(s.id, i) })).filter((x) => keep(kind)(x.f) && todo(x));
	// 덱 띠의 칸 높이 — 가장 많이 남은 슬라이드를 꽉 차게
	const most = Math.max(1, ...report.slides.map((s) => strip(s).length));
	const go = (slide: string, i: number) => { focus(slide, i); onDone(); };
	const fix = async () => {
		const { auditFixPrompt } = await import("../lib/audit");
		const text = auditFixPrompt(report, kind === "all" ? undefined : [kind], (id, i) => off.has(findingKey(id, i)));
		if (!text) return;
		onDone();
		hideCheck();
		useDeck.getState().send(text);
	};
	const canFix = sending > 0 || !!report.note;
	const slidesHit = live(kind).length;
	// 띠 아래 번호 — 칸이 좁아 번호가 겹치는 긴 덱에서는 걸린 쪽 · 지금 쪽만 단다
	const dense = report.slides.length > 24;
	return (
		<div className="pop audit">
			{/* 머리 — 판정 숫자가 가장 먼저 읽히게. 다시 돌리는 일(설정 · 다시 점검)은 여기에, 바닥에는 결정(수정 요청) 하나만 둔다 */}
			<div className="audit-verdict">
				{found("all") ? (
					<p className="big"><b className="mono">{count(kind)}</b><span>{t("auditSummaryTail").replace("{s}", String(slidesHit))}</span></p>
				) : (
					<p className="big clean"><i aria-hidden>✓</i><span>{t("auditClean")}</span></p>
				)}
				<span className="tools">
					<button onClick={onSetup}>{t("auditSetup")}</button>
					<button onClick={onAgain}>{t("auditAgain")}</button>
				</span>
				<span className="meta">{report.template ? t("auditOf").replace("{v}", report.template) : t("auditNoTemplate")}</span>
				{report.note && <span className="audit-noted" title={report.note}><b>{t("auditNote")}</b>{report.note.replace(/\s+/g, " ")}</span>}
				{report.reviewError && <span className="audit-err" title={report.reviewError}>{t("reviewFailed")}: {report.reviewError}</span>}
			</div>
			{found("all") > 0 && (
				<div className="audit-deck">
					<div className="audit-strip" role="group" aria-label={t("auditStrip")}>
						{report.slides.map((s) => {
							const fs = strip(s);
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
					{/* 갈래 — 띠의 범례이자 거르기. 2026.11.30 : 띠 · 갈래 탭 · 머리 한 줄이 같은 갈래를 세 번 말해, 범례 하나로 합쳤다 */}
					{report.kinds.length > 1 && (
						<div className="audit-kinds" role="group" aria-label={t("auditFilter")}>
							<button aria-pressed={kind === "all"} onClick={() => setKind("all")}>{t("auditAll")}<span className="mono">{total}</span></button>
							{KINDS.filter((x) => report.kinds.includes(x.k)).map((x) => (
								<button key={x.k} aria-pressed={kind === x.k} disabled={!found(x.k)} onClick={() => setKind(kind === x.k ? "all" : x.k)}>
									<i className={"dot k-" + x.k} aria-hidden />{t(x.label)}<span className="mono">{count(x.k)}</span>
								</button>
							))}
						</div>
					)}
				</div>
			)}
			{shown.length > 0 && (
				<div className="audit-list">
					{shown.map((s) => {
						const keys = s.findings.filter((x) => !x.f.ok).map((x) => x.key);
						const on = keys.filter((k) => !off.has(k)).length;
						const first = s.findings.find(todo) ?? s.findings[0];
						return (
							<section key={s.id} className={s.id === cur ? "cur" : undefined}>
								<div className="slide-row">
									{/* 슬라이드 체크 — 같은 원을 중립색으로. 일부만 뺐으면 가로줄 */}
									{keys.length ? <input type="checkbox" className="tick" checked={on > 0} ref={(el) => { if (el) el.indeterminate = on > 0 && on < keys.length; }}
										onChange={() => toggleSkip(keys)} aria-label={t("auditIncludeSlide")} title={t("auditIncludeSlide")} /> : <span />}
									<button onClick={() => go(s.id, first.i)} title={s.title}>
										<span className="no mono">{String(s.no).padStart(2, "0")}</span><span className="t">{s.title || t("untitled")}</span>
										{stale(s.id) && <span className="tag">{t("auditEdited")}</span>}
									</button>
									{on > 0 && <span className="n mono">{on}</span>}
								</div>
								<ul>
									{s.findings.map(({ f, i, key }) => f.ok ? (
										// Claude 검토가 의도한 것으로 본 규칙 결과 — 체크 자리에 점선 고리, 왜 그렇게 봤는지 흐리게. 수정 요청에는 실리지 않는다
										<li key={i} className="ok">
											<i className={"tick-ph k-" + f.kind} aria-hidden />
											<div className="fi">
												<span className="msg"><s>{f.msg}</s><span className="why">{t("reviewIntended")} · {f.ok}</span></span>
												{kind === "all" && <span className="kn">{t(kindLabel(f.kind))}</span>}
											</div>
										</li>
									) : (
										<li key={i} className={off.has(key) ? "off" : undefined}>
											{/* 갈래 색 체크 — 갈래 표시와 넣기 체크를 한 원으로. 넣으면 갈래 색으로 차고, 빼면 빈 고리 */}
											<input type="checkbox" className={"tick k-" + f.kind} checked={!off.has(key)} onChange={() => toggleSkip([key])} aria-label={t("auditInclude")} title={t("auditInclude")} />
											<button className="fi" onClick={() => go(s.id, i)} title={t("auditShow")}>
												<span className="msg">{f.sev === "high" && <em className="sev">{t("reviewHigh")}</em>}{f.msg}</span>
												{kind === "all" && <span className="kn">{t(kindLabel(f.kind))}</span>}
											</button>
										</li>
									))}
								</ul>
							</section>
						);
					})}
				</div>
			)}
			{(canFix || left > 0) && (
				<div className="audit-foot">
					{left > 0 && <span className="left">{t("auditLeft").replace("{n}", String(left))}<button onClick={() => toggleSkip(shown.flatMap((s) => s.findings.map((x) => x.key)).filter((k) => off.has(k)))} title={t("auditRestore")}>{t("auditRestoreShort")}</button></span>}
					{canFix && <button className="send" onClick={fix}>{sending ? t("auditFix").replace("{n}", String(sending)) : t("auditFixNote")}</button>}
				</div>
			)}
		</div>
	);
}

/** 쪽 설정 — 워드의 쪽 설정처럼 이 덱의 여백을 네 변으로 정한다. theme.css 의 --margin-t · -r · -b · -l 과 deck.json 에 남고,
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
