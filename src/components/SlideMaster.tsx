// 「보기 › 슬라이드 마스터」 — 덱 전체의 모양(theme.css 의 템플릿 구획)과 슬라이드 레이아웃을 화면에서 고친다 (2026.12.01).
//
// 목차
//   왼쪽     테마 색(텍스트 · 배경 · 강조 · 보조 색 여섯) · 글꼴(제목 · 본문) · 글자 크기와 굵기(표지 제목 · 제목 · 부제목 · 본문 · 캡션) · 여백 · 모서리 · 선 두께
//   가운데   레이아웃 목록 — 레이아웃 삽입 · 복제 · 이름 바꾸기 · 삭제 (PowerPoint 「슬라이드 마스터」 탭 · 2026.12.02). deck.json layouts (layouts.ts)
//   오른쪽   고른 레이아웃 — 고친 값으로 그려 보고, 누르면 그 틀을 덱 파일(layouts/<id>.html)로 떼어 쪽 편집기(rt.js)로 고친다.
//            개체 틀 삽입(제목 · 콘텐츠 · 텍스트 · 그림) · 개체 틀 옮기기 · 크기 · 지우기 (2026.12.02)
//   슬라이드 마스터  목록 맨 위 — 마스터 파일(layouts/master.html)에 그린 것은 모든 쪽 뒤에, 레이아웃에 그린 것은 그 레이아웃 쪽 뒤에 깔린다 (layer.ts · 2026.12.02)
//   그리기 도구      텍스트 상자 · 도형(사각형 · 둥근 사각형 · 타원 · 선 · 화살표) · 그림 · 채우기 · 글꼴 색 · 윤곽선 — 고른 틀 파일 창에 쪽 편집기 명령으로 보낸다
//   템플릿으로 저장  지금 값 · 마스터 · 레이아웃을 앱 템플릿(설정 › 템플릿)으로 더한다 (2026.12.02)
//   템플릿에 저장    템플릿 편집용 덱(deck.tplEdit · flows.ts editTemplateLayouts)이면 새로 더하지 않고 그 템플릿을 덮어쓴다. 그 덱은 열자마자 마스터 보기다 (2026.12.03)
//   마스터 보기 닫기 = theme.css 에 쓴다 (Ctrl+Z 한 걸음) · 취소 = 테마 값을 버린다. 레이아웃 손보기는 할 때마다 바로 쓴다(한 걸음씩 되돌린다)
//   되돌리기        마스터 보기 안의 Ctrl+Z · Ctrl+Y 는 이 보기에서 한 일만 차례대로 — 테마 값(색 · 글꼴 · 크기)은 보기 안의 기록으로, 레이아웃 손보기 · 그리기는 덱 되돌리기로 하고
//                   편집 창을 다시 읽힌다 (2026.12.03 : 덱 되돌리기만 불러 파일은 돌아가도 창은 그대로였고, 테마 값은 되돌릴 길이 없었다 · 사용자)
//   useDeckLayouts   덱 레이아웃의 이름 · 틀 HTML · 개체 틀 자리 — 리본 레이아웃 갤러리도 쓴다
//
// 왜 템플릿 구획만인가: 쪽은 색 · 글꼴 · 글자 크기를 변수와 .t-* 클래스로만 쓴다(테마 규칙). 그 값을 바꾸면 모든 쪽이 따라온다 — PowerPoint 마스터의 「테마 색 · 글꼴 · 배경」과 같은 일이다.
// 레이아웃은 새 슬라이드 · 레이아웃 바꾸기의 틀이다. 틀을 고쳐도 이미 만든 쪽은 그대로다 — 「레이아웃 › 다시 설정」으로 개체 틀 자리를 새 틀에 맞춘다.
// 마스터 · 레이아웃에 그린 것은 쪽 HTML 에 복사하지 않는다 — 쪽 창이 층으로 깔고(rt.js #deck-layer) PPTX 에는 slideMaster · slideLayout 도형으로 나간다 (exportPptx layerParts)
import { useEffect, useMemo, useRef, useState } from "react";
import { api, deckUrl, join } from "../lib/api";
import { digest, takeSlot } from "../lib/thumbs";
import { onAppCmd } from "../lib/appCmd";
import { rethemeCss, slideHtml, themeVars } from "../lib/deck";
import { applyOpText, type FrameEdit, type Op, opOf } from "../lib/edits";
import { fontIndex } from "../lib/fonts";
import { ask, onFrame, SLIDE_SANDBOX, tell } from "../lib/frames";
import { type Key, tNow, useT } from "../lib/i18n";
import { duplicateLayout, insertLayout, layoutLabel, layoutList, materialize, newPlaceholder, type PhKind, type PhName, phsOf, PH_PROMPT, removeLayout, renameLayout } from "../lib/layouts";
import { LEVELS, type Level, normalizeTemplate, type Template, templateId, templateOf, useSettings } from "../lib/settings";
import { layoutSection, phPrompt, useDeck } from "../lib/store";
import { freeName } from "../lib/templates";
import { graphicsOf, MASTER_FILE, useLayer } from "../lib/layer";
import { open as pickFile } from "@tauri-apps/plugin-dialog";
import { IMAGE_EXT } from "../lib/attach";
import { openMenu } from "./ContextMenu";

export function SlideMaster() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("slideMaster", () => setOpen(true)), []);
	// 템플릿 편집용 덱은 열자마자 마스터 보기로 — 레이아웃을 만들려고 연 덱이다 (2026.12.03)
	const tplEdit = useDeck((s) => s.deck?.tplEdit);
	const dir = useDeck((s) => s.dir);
	useEffect(() => { if (tplEdit) setOpen(true); }, [tplEdit, dir]);
	return open ? <Master onClose={() => setOpen(false)} /> : null;
}


export interface LayoutView { id: string; label: string; file?: string; whole?: boolean; section: string; phs: ReturnType<typeof phsOf> }
/** 덱 레이아웃 — 이름 · 틀 HTML · 개체 틀 자리 (차례대로). 파일인 틀은 읽어야 해서 한 박자 늦게 찬다 */
export function useDeckLayouts(): LayoutView[] {
	const deck = useDeck((s) => s.deck);
	const dir = useDeck((s) => s.dir);
	const lang = useSettings((s) => s.s.lang);
	const rev = useLayer((s) => s.rev);
	const [views, setViews] = useState<LayoutView[]>([]);
	const key = JSON.stringify(deck?.layouts ?? null) + (deck?.template ?? "") + (deck ? `${deck.size.w}x${deck.size.h}` : "");
	useEffect(() => {
		if (!deck) return;
		let on = true;
		void Promise.all(layoutList(deck).map(async (l): Promise<LayoutView> => {
			const section = (await layoutSection(dir, deck, l.id)) ?? "";
			return { id: l.id, file: l.file, whole: l.whole, label: layoutLabel(l, (x) => tNow(`lay_${x}` as Key)), section, phs: phsOf(section, deck.size) };
		})).then((v) => { if (on) setViews(v); });
		return () => { on = false; };
	}, [key, rev, dir, lang]);
	return views;
}

/** 개체 틀 자리 그림 — 레이아웃 갤러리와 같은 칠 (리본 .rb-layouts 의 .lt) */
export function LayoutThumb({ phs, file, whole, section }: { phs: LayoutView["phs"]; file?: string; whole?: boolean; section?: string }) {
	if (whole && file) return <WholeThumb file={file} section={section ?? ""} />;
	return <span className="lt">{phs.map((p, k) => <i key={k} className={p.name === "title" ? "ti" : undefined} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, height: `${p.h}%` }} />)}</span>;
}

/** 원본 틀 미리보기 그림 (사용자 · 2026.12.03) — 처음 한 번만 굽고 다시 쓴다.
 *  보관   메모리(이 창) · 덱의 .decko/layout-thumbs/<틀>-<틀 HTML 지문>.png (판에 들지 않는다 · 앱을 다시 켜도 남는다)
 *  굽기   보관 그림이 없을 때만 슬라이드 창을 띄워 rt.js settle · snapshot. 동시에 굽는 창은 쪽 목록과 같은 자리 수(thumbs.ts takeSlot) —
 *         22개 틀을 한꺼번에 띄우면 원본 그림(수 MB)을 한 번에 읽어 메뉴가 오래 멈췄다 */
const wholeShots = new Map<string, string>();

function WholeThumb({ file, section }: { file: string; section: string }) {
	const id = useDeck((s) => s.id);
	const dir = useDeck((s) => s.dir);
	const size = useDeck((s) => s.deck?.size) ?? { w: 1280, h: 720 };
	const rel = `.decko/layout-thumbs/${file.replace(/^layouts\//, "").replace(/\.html$/, "")}-${digest(section)}.png`;
	const key = `${dir}|${rel}`;
	const [url, setUrl] = useState(() => wholeShots.get(key));
	const [baking, setBaking] = useState(false);
	const ref = useRef<HTMLSpanElement>(null);
	const [w, setW] = useState(0);
	useEffect(() => {
		const el = ref.current!;
		const ro = new ResizeObserver(() => setW(el.clientWidth));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);
	// 메모리에 없으면 파일에서, 파일도 없으면 굽기 자리를 받아 굽는다
	const release = useRef<() => void>(() => {});
	useEffect(() => {
		const have = wholeShots.get(key);
		setUrl(have);
		if (have || !dir || !section) return;
		let gone = false, cancel = () => {};
		void api.absReadBytes(join(dir, rel)).then((buf) => {
			if (gone) return;
			const u = URL.createObjectURL(new Blob([buf], { type: "image/png" }));
			wholeShots.set(key, u);
			setUrl(u);
		}, () => {
			if (gone) return;
			cancel = takeSlot((done) => { release.current = done; setBaking(true); });
		});
		return () => { gone = true; cancel(); release.current(); release.current = () => {}; setBaking(false); };
	}, [key]);
	const finish = () => { setBaking(false); release.current(); release.current = () => {}; };
	const bake = (win: Window | null) => {
		if (!win || !w) return finish();
		const want = key, path = rel, at = dir;
		void (async () => {
			try {
				await ask(win, { t: "settle" }, 3000).catch(() => {});
				const r: any = await ask(win, { t: "snapshot", scale: (w * 2) / size.w }, 20000);
				if (!r?.data) return;
				const blob = await (await fetch(r.data)).blob();
				const u = URL.createObjectURL(blob);
				wholeShots.set(want, u);
				setUrl(u);
				await api.writeBytes(at, path, new Uint8Array(await blob.arrayBuffer())).catch(() => {});
			} catch { /* 굽지 못하면 다음에 다시 */ }
			finally { finish(); }
		})();
	};
	const k = w / size.w;
	return (
		<span className="lt whole" ref={ref}>
			{url ? <img src={url} alt="" draggable={false} />
				: baking && id && w > 0 && <iframe src={deckUrl(id, file)} sandbox={SLIDE_SANDBOX} title="" tabIndex={-1} width={size.w} height={size.h} style={{ transform: `scale(${k})` }} onLoad={(e) => bake(e.currentTarget.contentWindow)} />}
		</span>
	);
}

const W = 640;
const PH_KINDS: PhKind[] = ["title", "body", "text", "picture"];
/** 목록 맨 위 슬라이드 마스터의 자리 id */
const MASTER = "__master";
/** 그리기 도구 — rt.js 「place」 갈래 (리본 도형 갤러리와 같은 이름) */
const DRAW: [string, Key, string][] = [
	["text", "msDrawText", "M3 3.5h10M8 3.5v9"],
	["rect", "rbRect", "M2 3.5h12v9H2z"],
	["round", "rbRound", "M5 3.5h6a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3z"],
	["ellipse", "rbEllipse", "M8 3a6 5 0 1 1 0 10A6 5 0 1 1 8 3z"],
	["line", "rbLine", "M2 8h12"],
	["arrow", "rbArrowLine", "M2 13L13 3M8 3h5v5"],
];

/** 마스터 그림 — 레이아웃 창 뒤에 깐다 (쪽에서와 같이 마스터가 레이아웃 밑에 보이게) */
function useMasterLayer(): string {
	const file = useDeck((s) => s.deck?.master);
	const dir = useDeck((s) => s.dir);
	const rev = useLayer((s) => s.rev);
	const [html, setHtml] = useState("");
	useEffect(() => {
		if (!file) return setHtml("");
		let on = true;
		void api.readText(dir, file).then((t) => { if (on) setHtml(graphicsOf(t)); }).catch(() => {});
		return () => { on = false; };
	}, [file, dir, rev]);
	return html;
}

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
	// 지금 편집 창 — 그리기 도구가 명령을 보낸다
	const editWin = useRef<Window | null>(null);
	const masterLayer = useMasterLayer();
	// 이 보기에서 한 일 — tpl 은 그때의 테마 값, file 은 덱 되돌리기 한 걸음 (Ctrl+Z 차례)
	type Step = { k: "tpl"; tpl: Template } | { k: "file" };
	const hist = useRef<{ undo: Step[]; redo: Step[]; at: number }>({ undo: [], redo: [], at: 0 });
	const undoRef = useRef<(redo: boolean) => void>(() => {});
	useEffect(() => {
		// 잡는 단계에서 먼저 받아 앱 전체 되돌리기(App.tsx)로 가지 않게 한다. 글 칸(이름 · 레이아웃 이름)은 제 되돌리기를 쓴다
		const k = (e: KeyboardEvent) => {
			const z = e.key.toLowerCase();
			if (!e.ctrlKey || e.altKey || (z !== "z" && z !== "y")) return;
			const a = document.activeElement as HTMLInputElement | null;
			if (a && (a.tagName === "TEXTAREA" || a.isContentEditable || (a.tagName === "INPUT" && /^(text|search|)$/.test(a.type)))) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			undoRef.current(z === "y" || e.shiftKey);
		};
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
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
	const set = (p: Partial<Template>) => {
		const h = hist.current, now = Date.now();
		if (!(h.undo.at(-1)?.k === "tpl" && now - h.at < 500)) h.undo.push({ k: "tpl", tpl });
		h.at = now;
		h.redo = [];
		setTpl({ ...tpl, ...p });
	};
	/** 덱 파일을 쓴 한 걸음 — 레이아웃 손보기 · 개체 틀 · 그리기 */
	const fileStep = () => { hist.current.undo.push({ k: "file" }); hist.current.redo = []; hist.current.at = 0; };
	undoRef.current = (redo) => {
		const h = hist.current;
		const step = (redo ? h.redo : h.undo).pop();
		if (!step) return;
		h.at = 0;
		if (step.k === "tpl") {
			(redo ? h.undo : h.redo).push({ k: "tpl", tpl });
			return setTpl(step.tpl);
		}
		(redo ? h.undo : h.redo).push(step);
		void (redo ? st().redo() : st().undo()).then(() => { useLayer.getState().bump(); setFrameKey((x) => x + 1); });
	};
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
	const masterView: LayoutView = { id: MASTER, label: t("msMaster"), file: deck.master, section: "", phs: [] };
	const sel = selId === MASTER ? masterView : views.find((v) => v.id === selId) ?? views[0];
	const isMaster = sel?.id === MASTER;
	const used = new Set(deck.slides.map((s) => s.layout).filter((x): x is string => !!x));
	const page = (section: string) => slideHtml(section, useSettings.getState().s.lang);
	const read = async (l: { id: string }) => (await layoutSection(st().dir, st().deck!, l.id)) ?? "";
	const write = async (edit: { layouts: typeof list; files: { file: string; text: string }[] }, patch?: { master?: string }) => {
		await st().editLayouts(edit.layouts, edit.files, patch);
		fileStep();
		useLayer.getState().bump();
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
		// 마스터 — 빈 쪽 하나로 시작한다 (개체 틀 없이 그림만 둔다)
		if (isMaster) {
			await write({ layouts: list, files: [{ file: MASTER_FILE, text: page(`<section class="slide" data-master>\n</section>`) }] }, { master: MASTER_FILE });
			return MASTER_FILE;
		}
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
		fileStep();
		useLayer.getState().bump();
		setFrameKey((k) => k + 1);
	};
	// 그리기 — 틀 파일 창에 쪽 편집기 명령을 보낸다. 아직 파일이 없으면 먼저 떼어 내고 창이 뜬 뒤 보낸다
	const cmd = async (c: string, v?: unknown) => {
		if (!sel?.file) {
			await ensureFile();
			for (let k = 0; k < 40 && !editWin.current; k++) await new Promise((r) => setTimeout(r, 50));
		}
		tell(editWin.current, { t: "cmd", cmd: c, v });
	};
	const picture = async () => {
		const picked = await pickFile({ multiple: false, title: t("msDrawPicture"), filters: [{ name: t("msDrawPicture"), extensions: [...IMAGE_EXT, "svg"] }] });
		if (!picked || Array.isArray(picked)) return;
		const name = (picked.split(/[\\/]/).pop() || "image").replace(/[\\/:*?"<>|#%\s]+/g, "_");
		const rel = `assets/${Date.now().toString(36)}-${name}`;
		try { await api.absCopyIn(picked, st().dir, rel); } catch (e) { return st().notify(String(e), "err"); }
		await cmd("image", "../" + rel.split("/").map(encodeURIComponent).join("/"));
	};
	/** 지금 값 · 레이아웃 · 마스터를 템플릿 꼴로 — 「템플릿으로 저장」과 「템플릿에 저장」이 함께 쓴다 */
	const snapshot = async () => {
		const d = st().deck!;
		const base = templateOf(useSettings.getState().s, d.template);
		// 덱에서 고친 틀 · 새 틀은 그 HTML 을 담는다. 목록에서 지운 틀의 HTML 은 버린다
		const layouts: Record<string, string> = Object.fromEntries(Object.entries(base.layouts ?? {}).filter(([k, v]) => v && list.some((l) => l.id === k))) as Record<string, string>;
		for (const l of list) if (l.file) { const sec = await read(l); if (sec) layouts[l.id] = sec; }
		return {
			base, d,
			parts: {
				...tpl,
				layouts: Object.keys(layouts).length ? layouts : undefined,
				layoutList: d.layouts ? list.map((l) => ({ id: l.id, ...(l.name ? { name: l.name } : {}) })) : undefined,
				master: d.master ? (await api.readText(st().dir, d.master).catch(() => "")).match(/<section[\s\S]*<\/section>/)?.[0] : undefined,
				// 와이드스크린이 아닌 덱(카드뉴스 · 세로)에서 저장한 템플릿은 그 크기의 템플릿이다: 같은 비율의 새 덱에서만 고른다 (formats.ts · 2026.12.04)
				size: d.size.w === 1280 && d.size.h === 720 ? base.size : { ...d.size },
			},
		};
	};
	const saveTpl = async (name: string) => {
		setTplName(null);
		const { base, d, parts } = await snapshot();
		const out = normalizeTemplate({ ...base, ...parts, id: templateId(), name: freeName(name || d.title), from: d.title });
		useSettings.getState().set((x) => ({ ...x, templates: [...x.templates, out] }));
		st().notify(t("msTplSaved").replace("{name}", out.name));
	};
	// 템플릿 편집용 덱 — 그 템플릿을 덮어쓴다(이름 · id 는 그대로). 테마 값도 이 덱에 써 두어, 저장 뒤 「템플릿이 바뀌었다」 알림이 이 덱에 뜨지 않게 한다
	const editing = deck.tplEdit && useSettings.getState().s.templates.find((x) => x.id === deck.tplEdit);
	const saveInto = async () => {
		if (!editing) return;
		const { parts } = await snapshot();
		if (next !== css) { await st().setThemeCss(next); setCss(next); }
		useSettings.getState().set((x) => ({ ...x, templates: x.templates.map((y) => (y.id === editing.id ? normalizeTemplate({ ...y, ...parts, id: y.id, name: y.name }) : y)) }));
		st().notify(t("msTplUpdated").replace("{name}", editing.name));
	};

	return (
		<div className="master" role="dialog" aria-label={t("msTitle")}>
			<div className="ms-head">
				<b>{t("msTitle")}</b>
				<span className="dim">{t("msHint")}</span>
				{editing
					? <button onClick={() => void saveInto()} title={t("msSaveIntoTplHint").replace("{name}", editing.name)}>{t("msSaveIntoTpl")}</button>
					: tplName == null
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
						<li className="ms-master" role="option" aria-selected={isMaster} onClick={() => setSelId(MASTER)} title={t("msMasterHint")}>
							<LayoutThumb phs={[]} />
							<span className="ln">{t("msMaster")}</span>
						</li>
						{views.map((v) => (
							<li key={v.id} role="option" aria-selected={!isMaster && v.id === sel?.id} onClick={() => setSelId(v.id)} onDoubleClick={() => setNaming(v.id)}
								onContextMenu={(e) => { setSelId(v.id); openMenu(e, [{ label: t("msDupLayout"), run: () => void dup() }, { label: t("rename"), run: () => setNaming(v.id) }, { label: t("delete"), disabled: used.has(v.id) || list.length <= 1, run: () => void remove() }]); }}>
								<LayoutThumb phs={v.phs} file={v.file} whole={v.whole} section={v.section} />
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
							{!isMaster && <button aria-haspopup="menu" onClick={(e) => openMenu(e, PH_KINDS.map((k) => ({ label: t(`msPh_${k}` as Key), run: () => void addPh(k) })))}>{t("msInsertPh")} ▾</button>}
							<span className="dim">{t(isMaster ? (sel.file ? "msMasterEditHint" : "msMasterHint") : sel.file ? "msEditHint" : "msBuiltInHint")}</span>
						</div>
						{/* 그리기 — 마스터 · 레이아웃에 넣은 것은 쪽 뒤에 깔리고 쪽에서는 고를 수 없다 (PowerPoint 와 같다) */}
						<div className="ms-draw" role="toolbar" aria-label={t("msDraw")}>
							{DRAW.map(([k, name, d]) => (
								<button key={k} title={t(name)} aria-label={t(name)} onClick={() => void cmd("place", k)}>
									<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d={d} /></svg>
								</button>
							))}
							<button onClick={() => void picture()}>{t("msDrawPicture")}</button>
							<label title={t("msDrawFill")}><span>{t("msDrawFill")}</span><input type="color" defaultValue="#E5482D" onChange={(e) => void cmd("fill", e.target.value.toUpperCase())} /></label>
							<label title={t("msDrawColor")}><span>{t("msDrawColor")}</span><input type="color" defaultValue="#16181D" onChange={(e) => void cmd("color", e.target.value.toUpperCase())} /></label>
							<label title={t("msDrawLine")}><span>{t("msDrawLine")}</span><input type="color" defaultValue="#16181D" onChange={(e) => void cmd("line", { color: e.target.value.toUpperCase() })} /></label>
						</div>
						{sel.file
							? <LayoutFrame key={`${sel.file}:${frameKey}`} projectId={id} file={sel.file} w={deck.size.w} h={deck.size.h} scale={W / deck.size.w}
								layer={isMaster ? "" : masterLayer} onWin={(w) => { editWin.current = w; }} onStep={fileStep} onUndo={(redo) => undoRef.current(redo)} />
							: (() => {
								const sec = sel.section.replace(/(<div [^>]*data-ph="(\w+)"[^>]*>)<\/div>/g, (_, open: string, n: string) => `${open}${sample(n as PhName)}</div>`);
								const doc = `<!doctype html><html><head><meta charset="utf-8"><base href="${deckUrl(id, "")}"><style>${next}</style></head><body>${sec}</body></html>`;
								return (
									<button className="ms-frame ms-pick" style={{ width: W, height: W * ratio }} onClick={() => void ensureFile()} title={t(isMaster ? "msMasterHint" : "msBuiltInHint")}>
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
 *  편집은 차례대로 한 번에 하나씩 쓴다(끌기는 빨리 여러 번 온다). 되돌리기 · 다시 하기는 마스터 보기의 되돌리기(onUndo)로 보낸다 */
function LayoutFrame({ projectId, file, w, h, scale, layer, onWin, onStep, onUndo }: { projectId: string; file: string; w: number; h: number; scale: number; layer: string; onWin: (w: Window | null) => void; onStep: () => void; onUndo: (redo: boolean) => void }) {
	const ref = useRef<HTMLIFrameElement>(null);
	const [src] = useState(() => deckUrl(projectId, file) + "?v=" + Date.now());
	// 레이아웃 창 뒤에 마스터 그림을 깐다 — 쪽에서 보일 겹침 그대로 (rt.js layer)
	const layerNow = useRef(layer);
	layerNow.current = layer;
	const onStepNow = useRef(onStep);
	onStepNow.current = onStep;
	const onUndoNow = useRef(onUndo);
	onUndoNow.current = onUndo;
	useEffect(() => { tell(ref.current?.contentWindow, { t: "layer", html: layer }); }, [layer]);
	useEffect(() => () => onWin(null), []);
	useEffect(() => {
		let chain = Promise.resolve();
		const apply = (path: number[] | null, op: Op) => {
			chain = chain.then(async () => {
				const s = useDeck.getState();
				const before = await api.readText(s.dir, file).catch(() => null);
				const after = before == null ? null : applyOpText(before, path, op);
				if (after == null) return;
				await s.writeFiles([{ file, text: after }]);
				onStepNow.current();
				useLayer.getState().bump();
			}).catch(() => {});
		};
		return onFrame((m, from) => {
			const win = ref.current?.contentWindow;
			if (!win || from !== win) return;
			if (m.t === "ready") { tell(win, { t: "mode", mode: "edit" }); tell(win, { t: "layer", html: layerNow.current }); return void onWin(win); }
			// 창 안의 Ctrl+Z — 보기의 되돌리기 차례로 (테마 값 걸음도 함께 셈한다). 쓰던 편집이 끝난 뒤에
			if (m.t === "undo" || m.t === "redo") return void chain.then(() => onUndoNow.current(m.t === "redo"));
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
