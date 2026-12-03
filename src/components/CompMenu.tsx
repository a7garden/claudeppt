// 컴포넌트 화면 — 리본 「삽입 › 컴포넌트」 판과 개체 우클릭 메뉴의 항목 (components.ts · Figma 「Components」 · 2026.12.03)
//
// 목차
//   compAct      고른 요소로 컴포넌트 만들기 · 반영 · 되돌리기 · 분리 (store compMake …). 고른 것의 길은 슬라이드 창에 묻는다 (rt.js selHit)
//   compItems    우클릭 메뉴 — 인스턴스면 반영 · 되돌리기 · 분리, 아니면 「컴포넌트 만들기」
//   CompInsert   리본 판 — 컴포넌트마다 이름(바로 고친다) · 넣기 · 삭제, 아래에 「모든 인스턴스 맞추기」
import { useState } from "react";
import { ask, tell } from "../lib/frames";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import type { MenuItem } from "./ContextMenu";
import { Icon, Pop, type SelInfo } from "./Ribbon";

type T = ReturnType<typeof useT>;
export type CompAct = "make" | "push" | "reset" | "detach";

/** 고른 요소에 컴포넌트 일을 한다. 고른 것이 없거나 슬라이드 창이 답하지 않으면 하지 않는다 */
export async function compAct(win: Window | null, slideId: string | undefined, what: CompAct, t: T) {
	if (!win || !slideId) return;
	let h: { none?: boolean; path?: number[]; text?: string; name?: string; w?: number; h?: number };
	try { h = await ask(win, { t: "selHit" }, 1500); } catch { return; }
	if (h.none || !h.path?.length) return;
	const st = useDeck.getState();
	try {
		if (what === "make") {
			const id = await st.compMake(slideId, h.path, { name: h.name || (h.text || "").slice(0, 24), w: h.w, h: h.h });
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

/** 우클릭 메뉴의 컴포넌트 항목 — 하나만 골랐을 때만 */
export function compItems(t: T, sel: SelInfo | null, run: (what: CompAct) => void): MenuItem[] {
	if (!sel || (sel.count ?? 1) > 1) return [];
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

/** 리본 「삽입 › 컴포넌트」 — 이 프레젠테이션의 컴포넌트를 넣고 이름을 바꾸고 지운다 */
export function CompInsert({ win, onDone }: { win: React.MutableRefObject<Window | null>; onDone: () => void }) {
	const t = useT();
	const comps = useDeck((s) => s.deck?.components ?? []);
	const size = useDeck((s) => s.deck?.size);
	const [busy, setBusy] = useState(false);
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
	return (
		<Pop label={t("compTitle")} big={t("compTitle")} className="comp-menu"
			icon={<Icon><path d="M8 1.5l2.5 2.5L8 6.5 5.5 4zM4 5.5l2.5 2.5L4 10.5 1.5 8zM12 5.5l2.5 2.5-2.5 2.5L9.5 8zM8 9.5l2.5 2.5L8 14.5 5.5 12z" /></Icon>}>
			{(close) => (
				<>
					<h4>{t("compTitle")}</h4>
					{!comps.length && <p className="comp-empty">{t("compNone")}</p>}
					<ul className="comp-list">
						{comps.map((c) => (
							<li key={c.id}>
								<input defaultValue={c.name} aria-label={t("compName")} spellCheck={false}
									onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
									onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) void useDeck.getState().compRename(c.id, v); }} />
								<button onClick={() => void put(c.id, close)} title={t("compPut")}>{t("compPut")}</button>
								<button className="danger" onClick={() => void useDeck.getState().compRemove(c.id)} title={t("compRemoveHint")} aria-label={t("compRemove")}>×</button>
							</li>
						))}
					</ul>
					{comps.length > 0 && <div className="rb-row rb-foot"><button disabled={busy} onClick={() => void syncAll()}>{t("compSyncAll")}</button></div>}
				</>
			)}
		</Pop>
	);
}
