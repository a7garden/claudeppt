// 「보기 › 슬라이드 마스터」 — 덱 전체의 모양(theme.css 의 템플릿 구획)과 슬라이드 레이아웃을 화면에서 고친다 (2026.12.01).
//
// 목차
//   왼쪽     테마 색(텍스트 · 배경 · 강조 · 보조 색 여섯) · 글꼴(제목 · 본문) · 글자 크기와 굵기(표지 제목 · 제목 · 부제목 · 본문 · 캡션) · 여백 · 모서리 · 선 두께
//   가운데   레이아웃 목록 — 레이아웃 삽입 · 복제 · 이름 바꾸기 · 삭제 (PowerPoint 「슬라이드 마스터」 탭 · 2026.12.02). deck.json layouts (layouts.ts)
//   오른쪽   고른 레이아웃 — 고친 값으로 그려 보고, 누르면 그 틀을 덱 파일(layouts/<id>.html)로 떼어 쪽 편집기(rt.js)로 고친다.
//            개체 틀 삽입(제목 · 콘텐츠 · 텍스트 · 그림) · 개체 틀 옮기기 · 크기 · 지우기 (2026.12.02)
//   템플릿으로 저장  지금 값 · 레이아웃을 앱 템플릿(설정 › 템플릿)으로 더한다 (2026.12.02)
//   마스터 보기 닫기 = theme.css 에 쓴다 (Ctrl+Z 한 걸음) · 취소 = 테마 값을 버린다. 레이아웃 손보기는 할 때마다 바로 쓴다(한 걸음씩 되돌린다)
//   useDeckLayouts   덱 레이아웃의 이름 · 틀 HTML · 개체 틀 자리 — 리본 레이아웃 갤러리도 쓴다
//
// 왜 템플릿 구획만인가: 쪽은 색 · 글꼴 · 글자 크기를 변수와 .t-* 클래스로만 쓴다(테마 규칙). 그 값을 바꾸면 모든 쪽이 따라온다 — PowerPoint 마스터의 「테마 색 · 글꼴 · 배경」과 같은 일이다.
// 레이아웃은 새 슬라이드 · 레이아웃 바꾸기의 틀이다. 틀을 고쳐도 이미 만든 쪽은 그대로다 — 「레이아웃 › 다시 설정」으로 개체 틀 자리를 새 틀에 맞춘다.
// 아직 없는 것: 마스터 · 레이아웃에 그린 도형을 모든 쪽 뒤에 까는 것(쪽에서 고를 수 없게) · PPTX slideMaster · slideLayout 도형으로 내기 (리본 이식 계획.md)
import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { api, deckUrl } from "../lib/api";
import { onAppCmd } from "../lib/appCmd";
import { rethemeCss, slideHtml, themeVars } from "../lib/deck";
import { applyOpText, type FrameEdit, type Op, opOf } from "../lib/edits";
import { fontIndex } from "../lib/fonts";
import { onFrame, SLIDE_SANDBOX, tell } from "../lib/frames";
import { type Key, tNow, useT } from "../lib/i18n";
import { duplicateLayout, insertLayout, layoutLabel, layoutList, materialize, newPlaceholder, type PhKind, type PhName, phsOf, PH_PROMPT, removeLayout, renameLayout } from "../lib/layouts";
import { LEVELS, type Level, normalizeTemplate, type Template, templateId, templateOf, useSettings } from "../lib/settings";
import { layoutSection, phPrompt, useDeck } from "../lib/store";
import { freeName } from "../lib/templates";
import { openMenu } from "./ContextMenu";

export function SlideMaster() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("slideMaster", () => setOpen(true)), []);
	return open ? <Master onClose={() => setOpen(false)} /> : null;
}

/** 틀 파일을 고칠 때마다 올린다 — 레이아웃 목록 · 리본 갤러리가 개체 틀 자리를 다시 읽는다 */
export const useLayoutRev = create<{ n: number; bump: () => void }>()((set, get) => ({ n: 0, bump: () => set({ n: get().n + 1 }) }));

export interface LayoutView { id: string; label: string; file?: string; section: string; phs: ReturnType<typeof phsOf> }
/** 덱 레이아웃 — 이름 · 틀 HTML · 개체 틀 자리 (차례대로). 파일인 틀은 읽어야 해서 한 박자 늦게 찬다 */
export function useDeckLayouts(): LayoutView[] {
	const deck = useDeck((s) => s.deck);
	const dir = useDeck((s) => s.dir);
	const lang = useSettings((s) => s.s.lang);
	const rev = useLayoutRev((s) => s.n);
	const [views, setViews] = useState<LayoutView[]>([]);
	const key = JSON.stringify(deck?.layouts ?? null) + (deck?.template ?? "") + (deck ? `${deck.size.w}x${deck.size.h}` : "");
	useEffect(() => {
		if (!deck) return;
		let on = true;
		void Promise.all(layoutList(deck).map(async (l): Promise<LayoutView> => {
			const section = (await layoutSection(dir, deck, l.id)) ?? "";
			return { id: l.id, file: l.file, label: layoutLabel(l, (x) => tNow(`lay_${x}` as Key)), section, phs: phsOf(section, deck.size) };
		})).then((v) => { if (on) setViews(v); });
		return () => { on = false; };
	}, [key, rev, dir, lang]);
	return views;
}

/** 개체 틀 자리 그림 — 레이아웃 갤러리와 같은 칠 (리본 .rb-layouts 의 .lt) */
export function LayoutThumb({ phs }: { phs: LayoutView["phs"] }) {
	return <span className="lt">{phs.map((p, k) => <i key={k} className={p.name === "title" ? "ti" : undefined} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, height: `${p.h}%` }} />)}</span>;
}

const W = 640;
const PH_KINDS: PhKind[] = ["title", "body", "text", "picture"];

function Master({ onClose }: { onClose: () => void }) {
	const t = useT();
	const id = useDeck((s) => s.id);
	const deck = useDeck((s) => s.deck);
	const [css, setCss] = useState<string | null>(null);
	const [tpl, setTpl] = useState<Template | null>(null);
	const [fonts, setFonts] = useState<string[]>([]);
	const views = useDeckLayouts();
	const [selId, setSelId] = useState<string | null>(null);
	const [naming, setNaming] = useState<string | null>(null);
	const [tplName, setTplName] = useState<string | null>(null);
	// 편집 창을 새로 읽힐 때 — 개체 틀을 넣거나 되돌리면 창 밖에서 파일이 바뀐다
	const [frameKey, setFrameKey] = useState(0);
	// 지금 덱의 값 — 템플릿 값 위에 theme.css 의 변수를 얹는다 (Claude 가 고친 색도 살린다)
	useEffect(() => {
		const { dir, deck } = useDeck.getState();
		if (!deck) return;
		void api.readText(dir, deck.theme || "theme.css").then((c) => {
			setCss(c);
			const base = templateOf(useSettings.getState().s, deck.template);
			setTpl(normalizeTemplate({ ...base, ...themeVars(c), name: base.name }));
		});
		void fontIndex().then((faces) => setFonts([...new Set(faces.map((f) => f.family.find((x) => /^[\x20-\x7e]+$/.test(x)) || f.family[0]).filter(Boolean))].sort()));
	}, []);
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !naming && tplName == null) { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, [naming, tplName]);
	const next = useMemo(() => (css && tpl ? rethemeCss(css, tpl) : null), [css, tpl]);
	if (!deck || !tpl || !next) return null;
	const set = (p: Partial<Template>) => setTpl({ ...tpl, ...p });
	const setStep = (l: Level, p: Partial<Template["scale"][Level]>) => set({ scale: { ...tpl.scale, [l]: { ...tpl.scale[l], ...p } } });
	const close = async () => {
		if (next !== css) await useDeck.getState().setThemeCss(next);
		onClose();
	};
	const color = (label: Key, v: string, put: (c: string) => void) => (
		<label className="ms-color" title={t(label)}><input type="color" value={v} onChange={(e) => put(e.target.value.toUpperCase())} /><span>{t(label)}</span></label>
	);
	const num = (v: number, put: (n: number) => void, min: number, max: number, step = 1) => (
		<input type="number" className="field" value={v} min={min} max={max} step={step} onChange={(e) => { const n = +e.target.value; if (Number.isFinite(n) && n >= min && n <= max) put(n); }} />
	);
	const sample = (n: PhName) => tNow(`ms_${n}` as Key) || tNow(PH_PROMPT[n] as Key);
	const ratio = deck.size.h / deck.size.w;

	// ── 레이아웃 손보기 ── 다음 목록과 파일을 셈해 deck.json 과 한 걸음으로 쓴다 (store.editLayouts)
	const st = () => useDeck.getState();
	const list = layoutList(deck);
	const sel = views.find((v) => v.id === selId) ?? views[0];
	const used = new Set(deck.slides.map((s) => s.layout).filter((x): x is string => !!x));
	const page = (section: string) => slideHtml(section, useSettings.getState().s.lang);
	const read = async (l: { id: string }) => (await layoutSection(st().dir, st().deck!, l.id)) ?? "";
	const write = async (edit: { layouts: typeof list; files: { file: string; text: string }[] }) => {
		await st().editLayouts(edit.layouts, edit.files);
		useLayoutRev.getState().bump();
	};
	const insert = async () => {
		const e = insertLayout(list, sel?.id ?? null, t("msNewLayout"), page, phPrompt);
		await write(e);
		setSelId(e.id);
	};
	const dup = async () => {
		if (!sel) return;
		const e = await duplicateLayout(list, sel.id, sel.label, read, page);
		await write(e);
		setSelId(e.id);
	};
	const rename = async (lid: string, name: string) => {
		setNaming(null);
		const old = list.find((l) => l.id === lid);
		if (!old || (old.name ?? "") === name.trim() || (!old.name && name.trim() === views.find((v) => v.id === lid)?.label)) return;
		await write({ layouts: renameLayout(list, lid, name), files: [] });
	};
	const remove = async () => {
		if (!sel) return;
		const out = removeLayout(list, sel.id, used);
		if (!out) return st().notify(t(used.has(sel.id) ? "msInUse" : "msLastLayout"), "err");
		const at = list.findIndex((l) => l.id === sel.id);
		await write({ layouts: out, files: [] });
		setSelId(out[Math.min(at, out.length - 1)]?.id ?? null);
	};
	/** 고른 틀을 파일로 떼어 낸다 — 처음 고칠 때. 파일 경로를 돌려준다 */
	const ensureFile = async (): Promise<string | null> => {
		if (!sel) return null;
		if (sel.file) return sel.file;
		const e = await materialize(list, sel.id, read, page);
		await write(e);
		return e.layouts.find((l) => l.id === sel.id)?.file ?? null;
	};
	const addPh = async (kind: PhKind) => {
		const file = await ensureFile();
		if (!file) return;
		const before = await api.readText(st().dir, file).catch(() => null);
		if (before == null) return;
		const after = applyOpText(before, [], { t: "append", html: newPlaceholder(before, kind, phPrompt) });
		if (after == null) return;
		await st().writeFiles([{ file, text: after }]);
		useLayoutRev.getState().bump();
		setFrameKey((k) => k + 1);
	};
	const saveTpl = async (name: string) => {
		setTplName(null);
		const d = st().deck!;
		const base = templateOf(useSettings.getState().s, d.template);
		// 덱에서 고친 틀 · 새 틀은 그 HTML 을 담는다. 목록에서 지운 틀의 HTML 은 버린다
		const layouts: Record<string, string> = Object.fromEntries(Object.entries(base.layouts ?? {}).filter(([k, v]) => v && list.some((l) => l.id === k))) as Record<string, string>;
		for (const l of list) if (l.file) { const sec = await read(l); if (sec) layouts[l.id] = sec; }
		const out = normalizeTemplate({
			...base, ...tpl, id: templateId(), name: freeName(name || d.title), from: d.title,
			layouts: Object.keys(layouts).length ? layouts : undefined,
			layoutList: d.layouts ? list.map((l) => ({ id: l.id, ...(l.name ? { name: l.name } : {}) })) : undefined,
		});
		useSettings.getState().set((x) => ({ ...x, templates: [...x.templates, out] }));
		st().notify(t("msTplSaved").replace("{name}", out.name));
	};

	return (
		<div className="master" role="dialog" aria-label={t("msTitle")}>
			<div className="ms-head">
				<b>{t("msTitle")}</b>
				<span className="dim">{t("msHint")}</span>
				{tplName == null
					? <button onClick={() => setTplName(deck.title)} title={t("msSaveTplHint")}>{t("msSaveTpl")}</button>
					: <form className="ms-tpl" onSubmit={(e) => { e.preventDefault(); void saveTpl(tplName); }}>
						<input className="field" autoFocus value={tplName} aria-label={t("msTplName")} placeholder={t("msTplName")} onChange={(e) => setTplName(e.target.value)}
							onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setTplName(null); } }} />
						<button type="submit" className="send">{t("msSave")}</button>
						<button type="button" onClick={() => setTplName(null)}>{t("cancel")}</button>
					</form>}
				{/* 템플릿 이름을 적는 동안은 저장 · 취소만 — 취소 단추가 둘 보이면 어느 것이 무엇을 버리는지 헷갈린다 */}
				{tplName == null && <button onClick={onClose}>{t("cancel")}</button>}
				{tplName == null && <button className="send" onClick={() => void close()}>{t("msClose")}</button>}
			</div>
			<div className="ms-body">
				<div className="ms-form">
					<h4>{t("msColors")}</h4>
					<div className="ms-grid">
						{color("msInk", tpl.ink, (c) => set({ ink: c }))}
						{color("msPaper", tpl.paper, (c) => set({ paper: c }))}
						{color("msAccent", tpl.accent, (c) => set({ accent: c }))}
					</div>
					<div className="ms-palette">
						{tpl.palette.map((c, i) => (
							<input key={i} type="color" value={c} title={`${t("msPalette")} ${i + 1}`} aria-label={`${t("msPalette")} ${i + 1}`}
								onChange={(e) => set({ palette: tpl.palette.map((x, k) => (k === i ? e.target.value.toUpperCase() : x)) })} />
						))}
					</div>
					<h4>{t("msFonts")}</h4>
					<datalist id="ms-fonts">{fonts.map((f) => <option key={f} value={f} />)}</datalist>
					<label className="ms-row"><span>{t("msHeadFont")}</span><input className="field" list="ms-fonts" value={tpl.headFont} placeholder={tpl.font} onChange={(e) => set({ headFont: e.target.value })} /></label>
					<label className="ms-row"><span>{t("msBodyFont")}</span><input className="field" list="ms-fonts" value={tpl.font} onChange={(e) => set({ font: e.target.value })} /></label>
					<h4>{t("msSizes")}</h4>
					{LEVELS.map((l) => (
						<div key={l} className="ms-row ms-step">
							<span>{t(`msLv_${l}` as Key)}</span>
							{num(tpl.scale[l].size, (v) => setStep(l, { size: v }), 8, 200)}
							<span className="unit">px</span>
							<select value={tpl.scale[l].weight} onChange={(e) => setStep(l, { weight: +e.target.value })} aria-label={t("msWeight")}>
								{[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
							</select>
						</div>
					))}
					<h4>{t("msShape")}</h4>
					<div className="ms-row ms-step"><span>{t("msMargin")}</span>{num(tpl.margin, (v) => set({ margin: v }), 0, 200)}<span className="unit">px</span></div>
					<div className="ms-row ms-step"><span>{t("msRadius")}</span>{num(tpl.radius, (v) => set({ radius: v }), 0, 64)}<span className="unit">px</span></div>
					<div className="ms-row ms-step"><span>{t("msStroke")}</span>{num(tpl.stroke, (v) => set({ stroke: v }), 0, 12, 0.5)}<span className="unit">px</span></div>
				</div>
				{/* 레이아웃 목록 — PowerPoint 마스터 보기의 왼쪽 축소판 목록 */}
				<div className="ms-lays">
					<div className="ms-lay-tools">
						<button onClick={() => void insert()} title={t("msInsertLayoutHint")}>{t("msInsertLayout")}</button>
						<button disabled={!sel} onClick={() => void dup()}>{t("msDupLayout")}</button>
						<button disabled={!sel} onClick={() => sel && setNaming(sel.id)}>{t("rename")}</button>
						<button disabled={!sel || used.has(sel.id) || list.length <= 1} onClick={() => void remove()} title={sel && used.has(sel.id) ? t("msInUse") : undefined}>{t("delete")}</button>
					</div>
					<ul role="listbox" aria-label={t("msLayouts")}>
						{views.map((v) => (
							<li key={v.id} role="option" aria-selected={v.id === sel?.id} onClick={() => setSelId(v.id)} onDoubleClick={() => setNaming(v.id)}
								onContextMenu={(e) => { setSelId(v.id); openMenu(e, [{ label: t("msDupLayout"), run: () => void dup() }, { label: t("rename"), run: () => setNaming(v.id) }, { label: t("delete"), disabled: used.has(v.id) || list.length <= 1, run: () => void remove() }]); }}>
								<LayoutThumb phs={v.phs} />
								{naming === v.id
									? <input className="field" autoFocus defaultValue={v.label} aria-label={t("rename")}
										onBlur={(e) => void rename(v.id, e.target.value)}
										onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { e.stopPropagation(); setNaming(null); } }} />
									: <span className="ln">{v.label}{used.has(v.id) ? <small className="dim"> · {t("msUsedBy").replace("{n}", String(deck.slides.filter((s) => s.layout === v.id).length))}</small> : null}</span>}
							</li>
						))}
					</ul>
				</div>
				{/* 고른 레이아웃 — 파일로 뗀 틀은 쪽 편집기로 바로 고치고, 아직 기본 틀이면 고친 테마 값으로 그려 본다(누르면 떼어 낸다) */}
				<div className="ms-prev">
					{sel && <>
						<div className="ms-edit-head">
							<b>{sel.label}</b>
							<button aria-haspopup="menu" onClick={(e) => openMenu(e, PH_KINDS.map((k) => ({ label: t(`msPh_${k}` as Key), run: () => void addPh(k) })))}>{t("msInsertPh")} ▾</button>
							<span className="dim">{t(sel.file ? "msEditHint" : "msBuiltInHint")}</span>
						</div>
						{sel.file
							? <LayoutFrame key={`${sel.file}:${frameKey}`} projectId={id} file={sel.file} w={deck.size.w} h={deck.size.h} scale={W / deck.size.w} reload={() => setFrameKey((k) => k + 1)} />
							: (() => {
								const sec = sel.section.replace(/(<div [^>]*data-ph="(\w+)"[^>]*>)<\/div>/g, (_, open: string, n: string) => `${open}${sample(n as PhName)}</div>`);
								const doc = `<!doctype html><html><head><meta charset="utf-8"><base href="${deckUrl(id, "")}"><style>${next}</style></head><body>${sec}</body></html>`;
								return (
									<button className="ms-frame ms-pick" style={{ width: W, height: W * ratio }} onClick={() => void ensureFile()} title={t("msBuiltInHint")}>
										{/* 스크립트 없는 쪽 그림이라 sandbox 를 비운다 */}
										<iframe sandbox="" srcDoc={doc} title={sel.label} tabIndex={-1} width={deck.size.w} height={deck.size.h}
											style={{ transform: `scale(${W / deck.size.w})`, transformOrigin: "0 0", width: deck.size.w, height: deck.size.h, border: 0, pointerEvents: "none" }} />
									</button>
								);
							})()}
					</>}
				</div>
			</div>
		</div>
	);
}

/** 틀 파일 하나를 쪽 편집기(rt.js)로 연다 — 무대와 같은 손 편집(고르기 · 옮기기 · 크기 · 글 · 지우기)을 그 파일에 되쓴다.
 *  편집은 차례대로 한 번에 하나씩 쓴다(끌기는 빨리 여러 번 온다). 되돌리기 · 다시 하기는 덱의 되돌리기로 하고 창을 다시 읽힌다 */
function LayoutFrame({ projectId, file, w, h, scale, reload }: { projectId: string; file: string; w: number; h: number; scale: number; reload: () => void }) {
	const ref = useRef<HTMLIFrameElement>(null);
	const [src] = useState(() => deckUrl(projectId, file) + "?v=" + Date.now());
	useEffect(() => {
		let chain = Promise.resolve();
		const apply = (path: number[] | null, op: Op) => {
			chain = chain.then(async () => {
				const s = useDeck.getState();
				const before = await api.readText(s.dir, file).catch(() => null);
				const after = before == null ? null : applyOpText(before, path, op);
				if (after == null) return;
				await s.writeFiles([{ file, text: after }]);
				useLayoutRev.getState().bump();
			}).catch(() => {});
		};
		return onFrame((m, from) => {
			const win = ref.current?.contentWindow;
			if (!win || from !== win) return;
			if (m.t === "ready") return void tell(win, { t: "mode", mode: "edit" });
			if (m.t === "undo" || m.t === "redo") return void chain.then(() => (m.t === "undo" ? useDeck.getState().undo() : useDeck.getState().redo())).then(reload);
			if (m.t === "batch" && Array.isArray(m.ops)) {
				const ops = (m.ops as FrameEdit[]).map(opOf);
				if (ops.length && ops.every(Boolean)) apply([], { t: "batch", ops: ops as { path: number[] | null; op: Op }[] });
				return;
			}
			const one = opOf(m as FrameEdit);
			if (one) apply(one.path, one.op);
		});
	}, [file]);
	return (
		<div className="ms-frame" style={{ width: w * scale, height: h * scale }}>
			<iframe ref={ref} sandbox={SLIDE_SANDBOX} src={src} title={file} width={w} height={h}
				style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: w, height: h, border: 0 }} />
		</div>
	);
}
