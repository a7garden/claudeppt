// 확대/축소 넣기 창 · 미리 보기 다시 굽기 — PowerPoint 「삽입 › 링크 › 확대/축소」 (2026.12.01)
//
// 목차
//   useZoomKind    고른 갈래 (요약 · 구역 · 슬라이드) — 리본 메뉴가 정하고 창이 읽는다
//   ZoomDialog     슬라이드 · 구역을 골라 넣는다. 고른 쪽마다 미리 보기를 굽고(zoom.ts makeThumb)
//                  슬라이드 · 구역 확대/축소는 지금 쪽에(rt.js zoomPut), 요약 확대/축소는 새 요약 쪽으로(store addZoomSummary)
//   useZoomThumbs  쪽이 바뀌면 그 쪽을 가리키는 미리 보기(바탕을 비운 것도)를 다시 굽고 열린 쪽 창들에 새로 읽게 한다
//   zoomBackground · zoomChangeImage · zoomResetImage   「확대/축소」 서식 탭의 그림 단추 (2026.12.02 · Ribbon.tsx ZoomTab)
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { api } from "../lib/api";
import { IMAGE_EXT } from "../lib/attach";
import { tell } from "../lib/frames";
import { tNow, useT } from "../lib/i18n";
import { ranges } from "../lib/sections";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";
import { makeThumb, zoomGrid, zoomHtml, zoomRel, zoomSrc } from "../lib/zoom";
import type { Ctx } from "./Ribbon";
import { useFind } from "./Find";

export type ZoomPick = "summary" | "section" | "slide";
export const useZoomKind = create<{ kind: ZoomPick; set: (k: ZoomPick) => void }>()((set) => ({ kind: "slide", set: (kind) => set({ kind }) }));

export function ZoomDialog({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const kind = useZoomKind((s) => s.kind);
	const deck = useDeck((s) => s.deck);
	const current = useDeck((s) => s.current);
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [busy, setBusy] = useState(false);
	if (!deck) return null;
	const secs = ranges(deck.slides, deck.sections);
	// 고를 것 — 구역은 구역마다(값은 첫 쪽 id), 그 밖은 쪽마다. 슬라이드 확대/축소는 지금 쪽을 뺀다
	const items = kind === "section"
		? secs.map((r) => ({ id: r.start, label: r.name, sub: r.to - r.from > 1 ? `${r.from + 1}–${r.to}` : `${r.to}` }))
		: deck.slides.map((s, i) => ({ id: s.id, label: `${i + 1}. ${s.title || t("untitled")}`, sub: "" })).filter((_, i) => kind !== "slide" || i !== current);
	const title = kind === "summary" ? t("zoomSummary") : kind === "section" ? t("zoomSection") : t("zoomSlide");
	const flip = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
	const insert = async () => {
		const st = useDeck.getState();
		if (!st.deck) return;
		// 고른 차례가 아니라 쪽 차례로 — 요약 쪽의 미리 보기도 쪽 차례로 놓인다
		const order = new Map(st.deck.slides.map((s, i) => [s.id, i]));
		const ids = [...picked].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
		if (!ids.length) return;
		setBusy(true);
		try {
			for (const id of ids) await makeThumb(st.dir, st.id, st.deck, id);
			if (kind === "summary") await st.addZoomSummary(ids);
			else {
				const rects = zoomGrid(ids.length, st.deck.size.w, st.deck.size.h);
				const name = (id: string) => (kind === "section" ? secs.find((r) => r.start === id)?.name : st.deck!.slides.find((s) => s.id === id)?.title) || "";
				tell(win.current, { t: "cmd", cmd: "zoomPut", v: { html: ids.map((id, k) => zoomHtml(kind === "section" ? "section" : "slide", id, name(id), rects[k])) } });
			}
			close();
		} catch (e) {
			st.notify(String(e), "err");
		} finally { setBusy(false); }
	};
	return (
		<div className="findbar linkbox" role="dialog" aria-label={title} onKeyDown={(e) => { if (e.key === "Escape") close(); e.stopPropagation(); }}>
			<div className="row head"><b>{title}</b><span className="grow" /><button onClick={close} title={`${t("close")} (Esc)`} aria-label={t("close")}>×</button></div>
			<div className="row meta"><span>{kind === "section" ? t("zoomPickSections") : kind === "summary" ? t("zoomSummaryHint") : t("zoomPickSlides")}</span></div>
			{kind === "section" && !secs.length
				? <div className="row meta"><span className="dim">{t("zoomNoSections")}</span></div>
				: (
					<ul className="zoom-pick">
						{items.map((x) => (
							<li key={x.id}><label><input type="checkbox" checked={picked.has(x.id)} onChange={() => flip(x.id)} /><span>{x.label}</span>{x.sub && <span className="dim mono">{x.sub}</span>}</label></li>
						))}
					</ul>
				)}
			<div className="row">
				<span className="dim">{busy ? tNow("zoomMaking") : ""}</span>
				<span className="grow" />
				<button className="wide" onClick={close}>{t("cancel")}</button>
				<button className="wide primary" disabled={!picked.size || busy} onClick={() => void insert()}>{t("zoomInsert")}</button>
			</div>
		</div>
	);
}

/** 쪽 파일이 바뀌면(rev) 그 쪽의 확대/축소 미리 보기가 있을 때만 다시 굽는다 — 잠잠해진 뒤 한 번 (Claude 가 연달아 고친다).
 *  2026.12.02 : 상태로 구독하지 않고 store 를 직접 지켜본다 — 작업 화면 맨 위(Workspace)에서 부르는 것이라, rev 를 상태로 받으면
 *  요소 하나를 옮길 때마다 리본 · 쪽 목록 · 무대 · 대화가 통째로 다시 그려졌다 */
export function useZoomThumbs() {
	useEffect(() => {
		if (remote) return;
		const pending = new Set<string>();
		let h: ReturnType<typeof setTimeout> | undefined;
		const un = useDeck.subscribe((s, o) => {
			if (s.rev === o.rev) return;
			for (const k of Object.keys(s.rev)) if (o.rev[k] !== undefined && o.rev[k] !== s.rev[k]) pending.add(k);
			if (!pending.size) return;
			clearTimeout(h);
			h = setTimeout(async () => {
				const st = useDeck.getState();
				const ids = [...pending];
				pending.clear();
				if (!st.deck) return;
				for (const id of ids) for (const clear of [false, true]) {
					if (!(await api.exists(st.dir, zoomRel(id, clear)).catch(() => false))) continue;
					if (await makeThumb(st.dir, st.id, st.deck, id, clear).catch(() => false)) for (const w of st.frames) tell(w, { t: "zoomRefresh", src: zoomSrc(id, clear) });
				}
			}, 1500);
		});
		return () => { un(); clearTimeout(h); };
	}, []);
}

/** 확대/축소 배경 — 켜면 바탕을 비운 미리 보기를 (없으면) 굽고 그것으로, 끄면 본 미리 보기로. ids 는 고른 확대/축소들이 가리키는 쪽 */
export async function zoomBackground(send: Ctx["send"], on: boolean, ids: string[]) {
	const st = useDeck.getState();
	if (!st.deck || !ids.length) return;
	try {
		for (const id of ids) if (!(await api.exists(st.dir, zoomRel(id, on)).catch(() => false))) await makeThumb(st.dir, st.id, st.deck, id, on);
	} catch (e) { return st.notify(String(e), "err"); }
	send("zoomSet", { src: Object.fromEntries(ids.map((id) => [id, zoomSrc(id, on)])) });
}
/** 이미지 변경 — 고른 그림을 assets/ 에 복사해 미리 보기 대신 둔다 (쪽이 바뀌어도 다시 굽지 않는다) */
export async function zoomChangeImage(send: Ctx["send"], title: string) {
	const st = useDeck.getState();
	const picked = await open({ multiple: false, title, filters: [{ name: title, extensions: [...IMAGE_EXT] }] });
	if (!picked || Array.isArray(picked)) return;
	const name = (picked.split(/[\\/]/).pop() || "image").replace(/[\\/:*?"<>|#%\s]+/g, "_");
	const rel = `assets/${Date.now().toString(36)}-${name}`;
	try { await api.absCopyIn(picked, st.dir, rel); } catch (e) { return st.notify(String(e), "err"); }
	send("zoomSet", { src: "../" + rel.split("/").map(encodeURIComponent).join("/") });
}
/** 이미지 원래대로 — 가리키는 쪽의 미리 보기로 (지워졌으면 다시 굽는다) */
export const zoomResetImage = (send: Ctx["send"], ids: string[]) => zoomBackground(send, false, ids);
