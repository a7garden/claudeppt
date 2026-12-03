// 구역 머리 · 보기 바꾸기 — PowerPoint 「홈 › 슬라이드 › 구역」 (2026.12.01)
// 2026.12.01 : 「여러 슬라이드」 보기(바둑판)를 걷었다. 쪽 목록이 이미 끌어 옮기기 · 지우기 · 구역 머리를 하고,
//              모든 쪽을 크게 훑는 일은 이어 보기가 한다. 바둑판은 최대 미리 보기도 작아 두 보기 사이에서 할 일이 없었다 (되살릴 때는 #74)
//
// 목차
//   useSections    접은 구역 · 이름 바꾸는 중인 구역. 이 PC 의 화면 상태라 프레젠테이션 파일에는 쓰지 않는다
//   setViewMode    기본 · 이어 보기 · 개요 — 보기 단추(리본 「보기」 · 상태 표시줄)가 함께 쓴다
//   sectionItems   구역 메뉴 (리본 「구역」 · 구역 머리 우클릭 · 슬라이드 우클릭이 같이 쓴다)
//   SectionHead    구역 머리 — 접기 · 펴기 · 두 번 누르거나 F2 로 이름 바꾸기 · 우클릭 메뉴. 쪽 목록의 그 구역 첫 쪽 위에 선다
import { useEffect, useState } from "react";
import { create } from "zustand";
import { useT } from "../lib/i18n";
import { type Range, ranges } from "../lib/sections";
import { useDeck } from "../lib/store";
import { type MenuItem, openMenu } from "./ContextMenu";
import { useOutline } from "./Outline";

export const useSections = create<{
	folded: Set<string>; renaming: string | null;
	fold: (start: string, on?: boolean) => void; foldAll: (starts: string[] | null) => void; rename: (start: string | null) => void;
}>()((set, get) => ({
	folded: new Set(),
	renaming: null,
	fold: (start, on) => {
		const f = new Set(get().folded);
		if (on ?? !f.has(start)) f.add(start); else f.delete(start);
		set({ folded: f });
	},
	// null 이면 모두 펴기
	foldAll: (starts) => set({ folded: new Set(starts ?? []) }),
	rename: (start) => set({ renaming: start }),
}));

/** 보기 바꾸기 — 이어 보기는 프레젠테이션 상태(이 PC 에 기억) */
/** outline — 개요 보기: 쪽 목록 자리에 개요 칸, 무대는 기본 보기 (2026.12.01 · Outline.tsx) */
export function setViewMode(m: "normal" | "flow" | "outline") {
	useOutline.getState().setOn(m === "outline");
	useDeck.getState().setFlow(m === "flow");
}

/** 구역 메뉴 — at 은 「구역 추가」가 새 구역을 열 슬라이드 자리, here 는 이름 바꾸기 · 제거 · 옮기기가 다룰 구역 */
export function sectionItems(t: ReturnType<typeof useT>, at: number, here?: Range): MenuItem[] {
	const st = useDeck.getState();
	const deck = st.deck;
	if (!deck) return [];
	const rs = ranges(deck.slides, deck.sections);
	const cur = here ?? rs.find((r) => at >= r.from && at < r.to);
	const k = cur ? rs.findIndex((r) => r.start === cur.start) : -1;
	const add = async () => { const s = await st.addSection(at); if (s) useSections.getState().rename(s); };
	return [
		{ label: t("secAdd"), run: () => void add() },
		...(cur ? [
			{ label: t("secRename"), kbd: "F2", run: () => useSections.getState().rename(cur.start) },
			{ label: t("secRemove"), run: () => st.removeSection(cur.start) },
			"-" as const,
			{ label: t("secMoveUp"), disabled: k <= 0, run: () => st.moveSection(cur.start, -1) },
			{ label: t("secMoveDown"), disabled: k < 0 || k >= rs.length - 1, run: () => st.moveSection(cur.start, 1) },
			"-" as const,
			{ label: t("secCollapseAll"), run: () => useSections.getState().foldAll(rs.map((r) => r.start)) },
			{ label: t("secExpandAll"), run: () => useSections.getState().foldAll(null) },
			{ label: t("secRemoveAll"), danger: true, run: () => st.clearSections() },
		] : []),
	];
}

/** 구역 머리 — 접기 단추 · 이름(이름 바꾸는 중이면 입력칸) · 슬라이드 수 */
export function SectionHead({ r, readOnly }: { r: Range; readOnly?: boolean }) {
	const t = useT();
	const folded = useSections((s) => s.folded.has(r.start));
	const renaming = useSections((s) => s.renaming === r.start);
	const [text, setText] = useState(r.name);
	useEffect(() => { if (renaming) setText(r.name); }, [renaming, r.name]);
	const done = (save: boolean) => {
		useSections.getState().rename(null);
		if (save && text.trim() && text.trim() !== r.name) useDeck.getState().renameSection(r.start, text);
	};
	const n = r.to - r.from;
	return (
		<div className={"sec-head" + (folded ? " folded" : "")} role="heading" aria-level={3}
			onContextMenu={readOnly ? undefined : (e) => { e.stopPropagation(); openMenu(e, sectionItems(t, r.from, r)); }}>
			<button className="sec-fold" onClick={() => useSections.getState().fold(r.start)} aria-expanded={!folded} title={folded ? t("secExpandAll") : t("secCollapseAll")}>
				<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d={folded ? "M3.5 2l3 3-3 3" : "M2 3.5l3 3 3-3"} /></svg>
			</button>
			{renaming && !readOnly
				? <input className="sec-name" autoFocus value={text} aria-label={t("secRename")} onFocus={(e) => e.currentTarget.select()}
					onChange={(e) => setText(e.target.value)} onBlur={() => done(true)}
					onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); }} />
				: <span className="sec-name" title={r.name} onDoubleClick={readOnly ? undefined : () => useSections.getState().rename(r.start)}
					tabIndex={0} onKeyDown={(e) => { if (e.key === "F2" && !readOnly) { e.preventDefault(); useSections.getState().rename(r.start); } }}>{r.name}</span>}
			<span className="sec-n">{t("secCount").replace("{n}", String(n))}</span>
		</div>
	);
}
