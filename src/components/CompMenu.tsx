// 컴포넌트 화면 — 미니 도구 모음 앞머리 칩 · 개체 우클릭 메뉴 · 리본 「삽입 › 컴포넌트」 판 (components.ts · Figma 「Components」 · 2026.12.03)
//
// 목차
//   compAct      고른 요소로 컴포넌트 만들기 · 반영 · 되돌리기 · 분리 (store compMake …). 고른 것의 길은 슬라이드 창에 묻는다 (rt.js selHit)
//   SelChips     미니 도구 모음 끝 ◇ 단추 — 고른 것이 컴포넌트 인스턴스면. 원본과 다르면 점, 누르면 반영 · 되돌리기 · 분리 메뉴
//   SameChip     미니 도구 모음 끝 — 같은 부품이 더 있으면 그 수(올리면 쪽에 점선 테). 고른 상태가 잠깐 머문 뒤에 선다
//   compItems    우클릭 메뉴 — 인스턴스면 반영 · 되돌리기 · 분리, 아니면 「컴포넌트 만들기」(여러 개면 그룹으로 묶어서)
//   CompInsert   리본 판 — 컴포넌트마다 실제 모양 미리 보기 · 이름 · 쓰는 곳 수. 누르면 넣고, 우클릭으로 이름 바꾸기 · 삭제
//   2026.12.03 : 리본 판이 줄마다 이름 입력칸 · 넣기 · × 라 고르는 판이 아니라 편집 판처럼 보였다. 부품은 눈으로 고르니 모양을 앞에 둔다
import { useEffect, useRef, useState } from "react";
import { api, deckUrl } from "../lib/api";
import { drifted } from "../lib/components";
import { ask, tell } from "../lib/frames";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { slideSize } from "../lib/deck";
import { remote } from "../lib/transport";
import { type MenuItem, openMenu, under } from "./ContextMenu";
import { cmdTo, Icon, Pop, type SelInfo } from "./Ribbon";

type T = ReturnType<typeof useT>;
export type CompAct = "make" | "push" | "reset" | "detach";

/** 고른 요소에 컴포넌트 일을 한다. 고른 것이 없거나 슬라이드 창이 답하지 않으면 하지 않는다.
 *  grouped: 여러 개를 골라 창이 방금 그룹으로 묶었다 (rt.js compSel). 묶기와 만들기를 되돌리기 한 걸음으로 잇는다 */
export async function compAct(win: Window | null, slideId: string | undefined, what: CompAct, t: T, grouped = false) {
	if (!win || !slideId) return;
	let h: { none?: boolean; path?: number[]; text?: string; name?: string; w?: number; h?: number };
	try { h = await ask(win, { t: "selHit" }, 1500); } catch { return; }
	if (h.none || !h.path?.length) return;
	const st = useDeck.getState();
	try {
		if (what === "make") {
			const id = await st.compMake(slideId, h.path, { name: h.name || (h.text || "").slice(0, 24), w: h.w, h: h.h, join: grouped });
			// 만든 뒤의 목차에서 — st 는 부르기 전 상태다
			const name = useDeck.getState().deck?.components?.find((c) => c.id === id)?.name;
			st.notify(id ? t("compMade").replace("{name}", name ?? "") : t("compAlready"), id ? "ok" : "err");
		} else if (what === "push") {
			const n = await st.compPush(slideId, h.path);
			st.notify(t("compPushed").replace("{n}", String(n)), "ok");
		} else if (what === "reset") await st.compReset(slideId, h.path);
		else await st.compDetach(slideId, h.path);
	} catch (e) { st.notify(String(e), "err"); }
}

const Diamond = () => <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M6 1l5 5-5 5-5-5z" /></svg>;

/** 미니 도구 모음 끝 — 고른 것이 컴포넌트 인스턴스면 ◇ 단추. 이름은 풍선 도움말, 원본과 다르면 점, 누르면 반영 · 되돌리기 · 분리 메뉴.
 *  2026.12.04 : 이름 · 「원본과 다름」 · 두 단추가 도구 줄 위 머리 줄을 한 줄 다 썼다 (사용자: 「컴포넌트 버튼 같은 것이 너무 커. 굳이 텍스트까지 필요 없거나」) */
export function SelChips({ win, info }: { win: React.MutableRefObject<Window | null>; info: SelInfo }) {
	const t = useT();
	const sid = useDeck((s) => s.deck?.slides[s.current]?.id);
	const rev = useDeck((s) => (sid ? s.rev[sid] ?? 0 : 0));
	const comp = useDeck((s) => (info.comp ? s.deck?.components?.find((c) => c.id === info.comp) : undefined));
	const [drift, setDrift] = useState(false);
	// 원본과 견준다 — 고른 것 · 그 서식 · 쪽 파일이 바뀔 때마다. 잇달아 오면 한 번만
	const key = info.comp ? JSON.stringify(info) : "";
	useEffect(() => {
		if (!info.comp) return setDrift(false);
		let on = true;
		const h = setTimeout(() => {
			const w = win.current;
			if (!w) return;
			void Promise.all([useDeck.getState().compMain(info.comp!), ask<{ html: string | null }>(w, { t: "compHtml" }, 1500)])
				.then(([main, r]) => { if (on) setDrift(!!main && !!r.html && drifted(main, r.html)); }, () => { if (on) setDrift(false); });
		}, 180);
		return () => { on = false; clearTimeout(h); };
	}, [key, rev]);
	if (!comp) return null;
	const tip = `${t("compTitle")} · ${comp.name}` + (drift ? ` (${t("compDrift")})` : "");
	// 반영 · 되돌리기 · 분리는 파일을 쓰는 일이라 소유자 앱에서만 (공유 참여자는 이름과 「원본과 다름」만 본다)
	const items: MenuItem[] = [
		{ label: tip, head: true },
		...(remote ? [] : ["-" as const,
			{ label: t("compPush"), disabled: !drift, run: () => void compAct(win.current, sid, "push", t) },
			{ label: t("compReset"), disabled: !drift, run: () => void compAct(win.current, sid, "reset", t) },
			"-" as const,
			{ label: t("compDetach"), run: () => void compAct(win.current, sid, "detach", t) }]),
	];
	return (
		<button className={"fb-comp" + (drift ? " drift" : "")} title={tip} aria-label={tip} onClick={(e) => openMenu(under(e.currentTarget), items)}>
			<Diamond />
		</button>
	);
}

/** 같은 것을 띄우기 전에 고른 상태가 머무는 시간 — 글을 누르면 상자가 먼저 골라지고(칩이 섬) 손을 떼면 글 고치기로 가(칩이 걷힘) 칩이 번쩍였다 */
const SAME_DELAY = 250;

/** 미니 도구 모음 끝 — 이 쪽에 같은 부품이 더 있으면 「같은 것 n」. 누르면 모두 고르고, 올리면 쪽에 점선 테.
 *  2026.12.04 : 도구 줄 위 머리 줄에 혼자 서 있어 단추 하나에 한 줄을 다 썼고, 누를 때마다 줄이 생겼다 없어지며 도구 모음이 위아래로 튀었다 */
export function SameChip({ win, info }: { win: React.MutableRefObject<Window | null>; info: SelInfo }) {
	const t = useT();
	const n = info.editing ? 0 : info.same ?? 0;
	const at = JSON.stringify(info.target ?? null);
	const [same, setSame] = useState(0);
	const shownAt = useRef("");
	// 처음 고른 것은 SAME_DELAY 뒤에 띄운다. 이미 떠 있는 칩의 수가 바뀌면 바로 따른다
	useEffect(() => {
		if (!n) { shownAt.current = ""; return setSame(0); }
		if (shownAt.current === at) return setSame(n);
		setSame(0);
		const h = setTimeout(() => { shownAt.current = at; setSame(n); }, SAME_DELAY);
		return () => clearTimeout(h);
	}, [n, at]);
	const hover = (on: boolean) => tell(win.current, { t: "sameHover", on });
	// 칩에서 마우스가 떠나기 전에 고르면 점선 테가 남는다 — 지금 고른 것이 바뀌면 걷는다
	const hovered = useRef(false);
	useEffect(() => () => { if (hovered.current) { hovered.current = false; hover(false); } }, [same, at]);
	if (!same) return null;
	return (
		<button className="fb-same" title={t("sameChipHint").replace("{n}", String(same))} aria-label={t("sameChipHint").replace("{n}", String(same))}
			onMouseEnter={() => { hovered.current = true; hover(true); }} onMouseLeave={() => { hovered.current = false; hover(false); }}
			onClick={() => { hovered.current = false; cmdTo(win, "selectSame"); }}>
			<svg width="14" height="12" viewBox="0 0 14 12" aria-hidden><rect x="1" y="1" width="5" height="4" rx="1" /><rect x="8" y="1" width="5" height="4" rx="1" strokeDasharray="1.5 1.5" /><rect x="1" y="7" width="5" height="4" rx="1" strokeDasharray="1.5 1.5" /><rect x="8" y="7" width="5" height="4" rx="1" strokeDasharray="1.5 1.5" /></svg>
			{same}
		</button>
	);
}

/** 우클릭 메뉴의 컴포넌트 항목. 여러 개를 골랐으면 그룹으로 묶을 수 있을 때 「컴포넌트 만들기」만 (묶은 그룹이 원본이 된다 · 2026.12.03) */
export function compItems(t: T, sel: SelInfo | null, run: (what: CompAct) => void): MenuItem[] {
	if (!sel) return [];
	if ((sel.count ?? 1) > 1) return sel.groupable ? [{ label: t("compMake"), kbd: "Ctrl+Alt+K", run: () => run("make") }] : [];
	if (sel.comp) {
		const name = useDeck.getState().deck?.components?.find((c) => c.id === sel.comp)?.name;
		return [{
			label: name ? `${t("compTitle")} · ${name}` : t("compTitle"),
			sub: [
				{ label: t("compPush"), run: () => run("push") },
				{ label: t("compReset"), run: () => run("reset") },
				"-",
				{ label: t("compDetach"), run: () => run("detach") },
			],
		}];
	}
	return [{ label: t("compMake"), kbd: "Ctrl+Alt+K", run: () => run("make") }];
}

/** 원본 HTML → 쪽에 붙일 HTML. 흐름 배치에서 만든 부품은 자리가 없으니 만들 때의 크기로 쪽 가운데쯤에 절대 위치로 놓는다 */
export function placeHtml(main: string, w?: number, h?: number, size = { w: 1280, h: 720 }) {
	const t = document.createElement("template");
	t.innerHTML = main.trim();
	const el = t.content.firstElementChild as HTMLElement | null;
	if (!el) return "";
	if (el.style.position !== "absolute") {
		const W = Math.round(w || 320), H = Math.round(h || 0);
		Object.assign(el.style, { position: "absolute", left: `${Math.round((size.w - W) / 2)}px`, top: `${Math.round(Math.max(0, (size.h - H) / 2))}px`, width: `${W}px`, margin: "0" });
	}
	el.removeAttribute("id");
	return el.outerHTML;
}

/** 미리 보기 문서 — 원본을 테마 서식과 함께 제자리(왼쪽 위)에 그린다. 스크립트는 돌지 않는다(sandbox). 그림 주소는 쪽에서 본 ../assets/… 그대로 풀린다 */
export function previewDoc(main: string, themeHref: string, slidesHref: string, w: number) {
	const t = document.createElement("template");
	t.innerHTML = main.trim();
	const el = t.content.firstElementChild as HTMLElement | null;
	if (!el) return "";
	Object.assign(el.style, { position: "relative", left: "0", top: "0", right: "auto", bottom: "auto", margin: "0", width: `${w}px`, transform: "none" });
	return `<!doctype html><html><head><base href="${slidesHref}"><link rel="stylesheet" href="${themeHref}"><style>html,body{margin:0;background:transparent;overflow:hidden}.slide{width:auto!important;height:auto!important;overflow:visible!important;background:transparent!important}</style></head><body><section class="slide">${el.outerHTML}</section></body></html>`;
}

/** 쓰는 곳 수 — 쪽마다 그 컴포넌트의 인스턴스 수를 더한다. 판을 열 때 한 번 */
async function usesOf(): Promise<Record<string, number>> {
	const { dir, deck } = useDeck.getState();
	const n: Record<string, number> = {};
	for (const s of deck?.slides ?? []) {
		if (!s.file) continue;
		const src = await api.readText(dir, s.file).catch(() => "");
		for (const m of src.matchAll(/data-comp="(c[a-z0-9]{4,16})"/g)) n[m[1]] = (n[m[1]] ?? 0) + 1;
	}
	return n;
}

// 미리 보기 칸 안쪽 크기 — 칸(약 126×92)에 여백을 두고 가운데에 놓는다
const TILE = 112, TILE_H = 76;
/** 컴포넌트 한 칸 — 실제 모양을 칸 폭에 맞춰 줄여 그린다 */
function CompTile({ id, name, w, h, uses, renaming, onPut, onMenu, onRename, t }: {
	id: string; name: string; w?: number; h?: number; uses: number | undefined; renaming: boolean;
	onPut: () => void; onMenu: (e: React.MouseEvent) => void; onRename: (v: string | null) => void; t: T;
}) {
	const deckId = useDeck((s) => s.id);
	const theme = useDeck((s) => s.deck?.theme || "theme.css");
	const [doc, setDoc] = useState<string | null>(null);
	const W = Math.max(40, Math.round(w || 320)), H = Math.max(24, Math.round(h || W * 0.6)), k = Math.min(TILE / W, TILE_H / H);
	useEffect(() => {
		let on = true;
		void useDeck.getState().compMain(id).then((m) => { if (on && m) setDoc(previewDoc(m, deckUrl(deckId, theme), deckUrl(deckId, "slides/x").replace(/x$/, ""), W)); });
		return () => { on = false; };
	}, [id, deckId, theme, W]);
	return (
		<li>
			<button className="comp-tile" onClick={onPut} onContextMenu={onMenu} title={`${t("compPut")} · ${name}`}>
				<span className="pv" aria-hidden>
					{doc && <iframe sandbox="" srcDoc={doc} tabIndex={-1} style={{ width: W, height: H, marginLeft: -(W * k) / 2, marginTop: -(H * k) / 2, transform: `scale(${k})` }} />}
				</span>
				{!renaming && <span className="nm">{name}</span>}
				{!renaming && uses != null && <span className="uses">{uses ? t("compUses").replace("{n}", String(uses)) : t("compUnused")}</span>}
			</button>
			{renaming && (
				<input className="rn" autoFocus defaultValue={name} aria-label={t("compName")} spellCheck={false}
					onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") onRename(null); }}
					onBlur={(e) => onRename(e.target.value)} />
			)}
		</li>
	);
}

/** 컴포넌트가 없을 때의 빈 목록 — 선택 함수가 부를 때마다 새 [] 를 돌려주면 zustand 5 에서 화면이 끝없이 다시 그려진다 (React 오류 #185 · 2026.12.03) */
const NO_COMPS: never[] = [];

/** 리본 「삽입 › 컴포넌트」 — 이 덱의 컴포넌트를 모양으로 보고 넣는다 */
export function CompInsert({ win, onDone }: { win: React.MutableRefObject<Window | null>; onDone: () => void }) {
	const t = useT();
	const comps = useDeck((s) => s.deck?.components ?? NO_COMPS);
	// 지금 쪽의 크기 (쪽마다 다른 크기 · 2026.12.04). 숫자로 따로 골라 store 가 바뀔 때마다 새 객체가 생기지 않게
	const sw = useDeck((s) => (s.deck ? slideSize(s.deck, s.deck.slides[s.current]).w : 1280));
	const sh = useDeck((s) => (s.deck ? slideSize(s.deck, s.deck.slides[s.current]).h : 720));
	const size = { w: sw, h: sh };
	const [busy, setBusy] = useState(false);
	const [uses, setUses] = useState<Record<string, number> | null>(null);
	const [renaming, setRenaming] = useState<string | null>(null);
	const put = async (id: string, close: () => void) => {
		const st = useDeck.getState(), c = comps.find((x) => x.id === id);
		const main = await st.compMain(id);
		if (!main || !c) return st.notify(t("compMissing"), "err");
		tell(win.current, { t: "cmd", cmd: "paste", v: placeHtml(main, c.w, c.h, size), dx: 0 });
		close();
		onDone();
	};
	const syncAll = async () => {
		setBusy(true);
		try { const n = await useDeck.getState().compSync(); useDeck.getState().notify(n ? t("compSynced").replace("{n}", String(n)) : t("compInSync"), "ok"); }
		finally { setBusy(false); }
	};
	const rename = (id: string, v: string | null) => {
		setRenaming(null);
		const c = comps.find((x) => x.id === id), name = v?.trim();
		if (c && name && name !== c.name) void useDeck.getState().compRename(id, name);
	};
	return (
		<Pop label={t("compTitle")} big={t("compTitle")} className="comp-menu" onOpen={() => { setUses(null); void usesOf().then(setUses); }}
			icon={<Icon><path d="M8 1.5l2.5 2.5L8 6.5 5.5 4zM4 5.5l2.5 2.5L4 10.5 1.5 8zM12 5.5l2.5 2.5-2.5 2.5L9.5 8zM8 9.5l2.5 2.5L8 14.5 5.5 12z" /></Icon>}>
			{(close) => (
				<>
					<h4>{t("compTitle")}</h4>
					{!comps.length && <p className="comp-empty">{t("compNone")}</p>}
					<ul className="comp-grid">
						{comps.map((c) => (
							<CompTile key={c.id} {...c} uses={uses?.[c.id] ?? (uses ? 0 : undefined)} renaming={renaming === c.id} t={t}
								onPut={() => void put(c.id, close)} onRename={(v) => rename(c.id, v)}
								onMenu={(e) => openMenu(e, [
									{ label: t("compPut"), run: () => void put(c.id, close) },
									{ label: `${t("compRename")}…`, run: () => setRenaming(c.id) },
									"-",
									{ label: t("compRemove"), danger: true, run: () => void useDeck.getState().compRemove(c.id) },
								])} />
						))}
					</ul>
					{comps.length > 0 && (
						<div className="rb-row rb-foot">
							<span className="comp-tip">{t("compTip")}</span>
							<button disabled={busy} onClick={() => void syncAll()} title={t("compSyncAll")}>{t("compSyncShort")}</button>
						</div>
					)}
				</>
			)}
		</Pop>
	);
}
