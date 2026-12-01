// 여러 슬라이드 보기 · 구역 머리 — PowerPoint 「보기 › 여러 슬라이드」 와 「홈 › 슬라이드 › 구역」 (2026.12.01)
//
// 목차
//   useSorter      여러 슬라이드 보기 켬 · 미리 보기 크기(이 PC 에 기억) · 접은 구역 · 이름 바꾸는 중인 구역. 덱 파일에는 쓰지 않는다
//   setViewMode    기본 · 이어 보기 · 여러 슬라이드 — 보기 단추(리본 「보기」 · 상태 표시줄)가 함께 쓴다
//   sectionItems   구역 메뉴 (리본 「구역」 · 구역 머리 우클릭 · 슬라이드 우클릭이 같이 쓴다)
//   SectionHead    구역 머리 — 접기 · 펴기 · 두 번 누르거나 F2 로 이름 바꾸기 · 우클릭 메뉴. 쪽 목록과 여러 슬라이드 보기에 같은 것이 선다
//   Sorter         무대를 채우는 미리 보기 바둑판. 누르기 고르기 · Ctrl 더하기 · Shift 범위 · Ctrl+A 모두 · 끌어 옮기기 · Delete 지우기 ·
//                  두 번 누르기(Enter)로 그 쪽을 기본 보기로. 고른 것 모두에 복제 · 숨기기 · 삭제가 한 걸음(되돌리기 한 칸)으로 든다
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import type { Deck } from "../lib/deck";
import { useT } from "../lib/i18n";
import { type Range, ranges } from "../lib/sections";
import { useDeck } from "../lib/store";
import { type MenuItem, openMenu } from "./ContextMenu";
import { useOutline } from "./Outline";
import { ThumbFrame } from "./Workspace";

const SIZE_KEY = "claudeppt.sorterSize";
export const useSorter = create<{
	on: boolean; size: number; folded: Set<string>; renaming: { start: string; where: "rail" | "sorter" } | null;
	setOn: (on: boolean) => void; setSize: (n: number) => void; fold: (start: string, on?: boolean) => void; foldAll: (starts: string[] | null) => void; rename: (start: string | null, where?: "rail" | "sorter") => void;
}>()((set, get) => ({
	on: false,
	size: (() => { try { return Math.min(480, Math.max(120, Number(localStorage.getItem(SIZE_KEY)) || 220)); } catch { return 220; } })(),
	folded: new Set(),
	renaming: null,
	setOn: (on) => set({ on }),
	setSize: (size) => { set({ size }); try { localStorage.setItem(SIZE_KEY, String(size)); } catch {} },
	fold: (start, on) => {
		const f = new Set(get().folded);
		if (on ?? !f.has(start)) f.add(start); else f.delete(start);
		set({ folded: f });
	},
	// null 이면 모두 펴기
	foldAll: (starts) => set({ folded: new Set(starts ?? []) }),
	// 이름 칸은 한 자리에만 연다 — 쪽 목록과 여러 슬라이드 보기에 같은 구역 머리가 서므로, 둘 다 열면 서로 포커스를 뺏어 바로 닫힌다.
	// where 를 주지 않으면 지금 보기 쪽(여러 슬라이드 보기면 그쪽, 아니면 쪽 목록)
	rename: (start, where) => set({ renaming: start ? { start, where: where ?? (get().on ? "sorter" : "rail") } : null }),
}));

/** 보기 바꾸기 — 이어 보기는 덱 상태(이 PC 에 기억), 여러 슬라이드는 앱을 켤 때마다 기본 보기로 돌아온다 (PowerPoint 와 같다) */
/** outline — 개요 보기: 쪽 목록 자리에 개요 칸, 무대는 기본 보기 (2026.12.01 · Outline.tsx) */
export function setViewMode(m: "normal" | "flow" | "sorter" | "outline") {
	useSorter.getState().setOn(m === "sorter");
	useOutline.getState().setOn(m === "outline");
	if (m !== "sorter") useDeck.getState().setFlow(m === "flow");
}

/** 구역 메뉴 — at 은 「구역 추가」가 새 구역을 열 슬라이드 자리, here 는 이름 바꾸기 · 제거 · 옮기기가 다룰 구역 */
export function sectionItems(t: ReturnType<typeof useT>, at: number, here?: Range): MenuItem[] {
	const st = useDeck.getState();
	const deck = st.deck;
	if (!deck) return [];
	const rs = ranges(deck.slides, deck.sections);
	const cur = here ?? rs.find((r) => at >= r.from && at < r.to);
	const k = cur ? rs.findIndex((r) => r.start === cur.start) : -1;
	const add = async () => { const s = await st.addSection(at); if (s) useSorter.getState().rename(s); };
	return [
		{ label: t("secAdd"), run: () => void add() },
		...(cur ? [
			{ label: t("secRename"), kbd: "F2", run: () => useSorter.getState().rename(cur.start) },
			{ label: t("secRemove"), run: () => st.removeSection(cur.start) },
			"-" as const,
			{ label: t("secMoveUp"), disabled: k <= 0, run: () => st.moveSection(cur.start, -1) },
			{ label: t("secMoveDown"), disabled: k < 0 || k >= rs.length - 1, run: () => st.moveSection(cur.start, 1) },
			"-" as const,
			{ label: t("secCollapseAll"), run: () => useSorter.getState().foldAll(rs.map((r) => r.start)) },
			{ label: t("secExpandAll"), run: () => useSorter.getState().foldAll(null) },
			{ label: t("secRemoveAll"), danger: true, run: () => st.clearSections() },
		] : []),
	];
}

/** 구역 머리 — 접기 단추 · 이름(이름 바꾸는 중이면 입력칸) · 슬라이드 수 */
export function SectionHead({ r, readOnly, where }: { r: Range; readOnly?: boolean; where: "rail" | "sorter" }) {
	const t = useT();
	const folded = useSorter((s) => s.folded.has(r.start));
	const renaming = useSorter((s) => s.renaming?.start === r.start && s.renaming.where === where);
	const [text, setText] = useState(r.name);
	useEffect(() => { if (renaming) setText(r.name); }, [renaming, r.name]);
	const done = (save: boolean) => {
		useSorter.getState().rename(null);
		if (save && text.trim() && text.trim() !== r.name) useDeck.getState().renameSection(r.start, text);
	};
	const n = r.to - r.from;
	return (
		<div className={"sec-head" + (folded ? " folded" : "")} role="heading" aria-level={3}
			onContextMenu={readOnly ? undefined : (e) => { e.stopPropagation(); openMenu(e, sectionItems(t, r.from, r)); }}>
			<button className="sec-fold" onClick={() => useSorter.getState().fold(r.start)} aria-expanded={!folded} title={folded ? t("secExpandAll") : t("secCollapseAll")}>
				<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d={folded ? "M3.5 2l3 3-3 3" : "M2 3.5l3 3 3-3"} /></svg>
			</button>
			{renaming && !readOnly
				? <input className="sec-name" autoFocus value={text} aria-label={t("secRename")} onFocus={(e) => e.currentTarget.select()}
					onChange={(e) => setText(e.target.value)} onBlur={() => done(true)}
					onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); }} />
				: <span className="sec-name" title={r.name} onDoubleClick={readOnly ? undefined : () => useSorter.getState().rename(r.start, where)}
					tabIndex={0} onKeyDown={(e) => { if (e.key === "F2" && !readOnly) { e.preventDefault(); useSorter.getState().rename(r.start, where); } }}>{r.name}</span>}
			<span className="sec-n">{t("secCount").replace("{n}", String(n))}</span>
		</div>
	);
}

/** 여러 슬라이드 보기 — 무대 자리를 채운다. readOnly 는 지난 판을 보는 중 (고르기 · 열기만) */
export function Sorter({ deck, revHash }: { deck: Deck; revHash?: string }) {
	const t = useT();
	const rev = useDeck((s) => s.rev);
	const current = useDeck((s) => s.current);
	const size = useSorter((s) => s.size);
	const folded = useSorter((s) => s.folded);
	const readOnly = !!revHash;
	const n = deck.slides.length;
	const [sel, setSel] = useState<string[]>(() => [deck.slides[current]?.id].filter(Boolean) as string[]);
	const anchor = useRef(current);
	const [dropAt, setDropAt] = useState<number | null>(null);
	const grid = useRef<HTMLDivElement>(null);
	// 덱이 바뀌어 사라진 쪽은 고른 것에서 뺀다 (지우기 · Claude 가 고친 뒤)
	useEffect(() => { setSel((s) => s.filter((id) => deck.slides.some((x) => x.id === id))); }, [deck.slides]);
	useEffect(() => { grid.current?.querySelector(".sorter-item.cur")?.scrollIntoView({ block: "nearest" }); }, [current]);
	const rs = ranges(deck.slides, deck.sections);
	const groups: (Range | null)[] = rs.length ? rs : [null];

	const pick = (i: number, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
		const id = deck.slides[i].id;
		if (e.shiftKey) {
			const [a, b] = [Math.min(anchor.current, i), Math.max(anchor.current, i)];
			setSel(deck.slides.slice(a, b + 1).map((s) => s.id));
		} else if (e.ctrlKey || e.metaKey) {
			setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
			anchor.current = i;
		} else {
			setSel([id]);
			anchor.current = i;
		}
		useDeck.getState().setCurrent(i);
	};
	const open = (i: number) => { useDeck.getState().setCurrent(i); setViewMode("normal"); };
	const chosen = () => (sel.length ? sel : [deck.slides[current]?.id].filter(Boolean) as string[]);

	const menu = (e: React.MouseEvent, i: number) => {
		e.preventDefault();
		e.stopPropagation();
		const id = deck.slides[i].id;
		if (!sel.includes(id)) { setSel([id]); anchor.current = i; useDeck.getState().setCurrent(i); }
		if (readOnly) return;
		const ids = sel.includes(id) ? sel : [id];
		const st = useDeck.getState();
		const allSkip = ids.every((x) => deck.slides.find((s) => s.id === x)?.skip);
		const items: MenuItem[] = [
			{ label: t("mention"), run: () => st.mentionSlide(i + 1) },
			"-",
			{ label: t("rbNewSlide"), run: () => void st.addSlide(i + 1) },
			{ label: t("duplicate"), run: () => void st.duplicateSlides(ids) },
			{ label: t("skipSlide"), checked: allSkip, run: () => st.setSkip(ids, !allSkip) },
			"-",
			...sectionItems(t, i),
			"-",
			{ label: ids.length > 1 ? `${t("removeSlide")} (${ids.length})` : t("removeSlide"), kbd: "Delete", danger: true, disabled: ids.length >= n, run: () => st.removeSlides(ids) },
		];
		openMenu(e, items);
	};

	const key = (e: React.KeyboardEvent) => {
		if ((e.target as Element).closest("input")) return;
		const st = useDeck.getState();
		if (e.key === "Delete" && !readOnly) { st.removeSlides(chosen()); e.preventDefault(); }
		else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { setSel(deck.slides.map((s) => s.id)); e.preventDefault(); }
		else if (e.key === "Enter") { open(current); e.preventDefault(); }
		else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
			const i = Math.max(0, Math.min(n - 1, current + (e.key === "ArrowRight" ? 1 : -1)));
			pick(i, e);
			e.preventDefault();
			e.stopPropagation();
		} else return;
	};

	/** 끌어 옮기기 — 미리 보기 가운데보다 왼쪽이면 그 앞, 오른쪽이면 그 뒤에 놓는다 */
	const over = (e: React.DragEvent, i: number) => {
		if (readOnly || !e.dataTransfer.types.includes("application/x-claudeppt-sorter")) return;
		e.preventDefault();
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		setDropAt(e.clientX < r.left + r.width / 2 ? i : i + 1);
	};
	const drop = () => {
		if (dropAt != null) useDeck.getState().moveSlides(chosen(), dropAt);
		setDropAt(null);
	};

	const w = size, h = (size * deck.size.h) / deck.size.w;
	return (
		<div className="sorter" onContextMenu={(e) => e.stopPropagation()}>
			<div className="sorter-bar">
				<span className="dim">{sel.length > 1 ? t("sorterSel").replace("{n}", String(sel.length)) : ""}</span>
				<label className="sorter-size" title={t("sorterSize")}>
					<span>{t("sorterSize")}</span>
					<input type="range" min={120} max={480} step={20} value={size} onChange={(e) => useSorter.getState().setSize(+e.target.value)} aria-label={t("sorterSize")} />
				</label>
			</div>
			<div className="sorter-grid" ref={grid} tabIndex={0} role="listbox" aria-multiselectable aria-label={t("sorter")} onKeyDown={key}
				onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropAt(null); }}>
				{groups.map((g) => {
					const from = g ? g.from : 0, to = g ? g.to : n;
					const hide = !!g && folded.has(g.start);
					return (
						<section key={g?.start ?? "all"} className="sorter-sec">
							{g && <SectionHead r={g} readOnly={readOnly} where="sorter" />}
							{!hide && (
								<div className="sorter-row">
									{deck.slides.slice(from, to).map((sl, k) => {
										const i = from + k;
										const on = sel.includes(sl.id);
										return (
											<div key={sl.id} role="option" aria-selected={on}
												className={"sorter-item" + (on ? " on" : "") + (i === current ? " cur" : "") + (sl.skip ? " skip" : "") + (dropAt === i ? " drop-before" : "") + (dropAt === i + 1 && i === to - 1 ? " drop-after" : "")}
												style={{ width: w }}
												onClick={(e) => pick(i, e)} onDoubleClick={() => open(i)} onContextMenu={(e) => menu(e, i)}
												draggable={!readOnly}
												onDragStart={(e) => {
													if (!on) { setSel([sl.id]); anchor.current = i; }
													e.dataTransfer.setData("application/x-claudeppt-sorter", sl.id);
													e.dataTransfer.effectAllowed = "move";
												}}
												onDragOver={(e) => over(e, i)} onDrop={drop} onDragEnd={() => setDropAt(null)}>
												<div className="sorter-thumb" style={{ width: w, height: h }}>
													<ThumbFrame file={sl.file} rev={rev[sl.id] || 0} w={deck.size.w} h={deck.size.h} revHash={revHash} />
												</div>
												<span className="sorter-no mono" title={sl.skip ? t("skipSlide") : sl.title}>{i + 1}</span>
											</div>
										);
									})}
								</div>
							)}
						</section>
					);
				})}
			</div>
		</div>
	);
}
