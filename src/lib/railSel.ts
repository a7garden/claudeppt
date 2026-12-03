// 쪽 목록에서 여러 슬라이드 고르기 (2026.12.03)
//
// PowerPoint 와 같다: 그냥 누르면 그 슬라이드만 · Ctrl 은 넣고 빼기 · Shift 는 기준(마지막으로 그냥 누른 것)부터 누른 것까지.
// 지금 쪽(store current)은 늘 고른 것 안에 있다. 지금 쪽이 고른 것 밖으로 가면(휠 · 방향키 · 다른 곳에서 넘김) 그 쪽 하나로 돌아간다.
// 쪽 목록(Workspace Rail) · 리본 「슬라이드 삭제」가 함께 쓴다.
import { create } from "zustand";
import { useDeck } from "./store";

export type RailSel = { ids: string[]; anchor: string | null };
export type PickHow = "one" | "toggle" | "range";

export const useRailSel = create<RailSel>(() => ({ ids: [], anchor: null }));

/** 누르기 하나로 바뀐 고른 것과 지금 쪽. order 는 목차 차례의 쪽 id — 고른 것도 그 차례로 둔다 */
export function pickSlides(order: string[], prev: RailSel, id: string, how: PickHow): RailSel & { current: string } {
	const keep = (s: Set<string>) => order.filter((x) => s.has(x));
	if (how === "toggle") {
		const s = new Set(prev.ids.filter((x) => order.includes(x)));
		if (!s.has(id)) { s.add(id); return { ids: keep(s), anchor: id, current: id }; }
		// 마지막 하나는 빼지 않는다 — 고른 것이 비면 지금 쪽이 갈 곳이 없다
		if (s.size === 1) return { ids: [id], anchor: id, current: id };
		s.delete(id);
		const ids = keep(s), at = order.indexOf(id);
		// 뺀 쪽에서 가장 가까운 고른 쪽이 지금 쪽이 된다
		const near = ids.reduce((a, b) => (Math.abs(order.indexOf(b) - at) < Math.abs(order.indexOf(a) - at) ? b : a));
		return { ids, anchor: prev.anchor && s.has(prev.anchor) ? prev.anchor : near, current: near };
	}
	if (how === "range" && prev.anchor && order.includes(prev.anchor)) {
		const a = order.indexOf(prev.anchor), b = order.indexOf(id);
		return { ids: order.slice(Math.min(a, b), Math.max(a, b) + 1), anchor: prev.anchor, current: id };
	}
	return { ids: [id], anchor: id, current: id };
}

/** 지금 고른 쪽 id (목차 차례). 지금 쪽이 고른 것 밖이면 지금 쪽 하나 */
export function pickedIds(): string[] {
	const st = useDeck.getState();
	const slides = st.deck?.slides ?? [];
	const cur = slides[st.current]?.id;
	if (!cur) return [];
	const ids = useRailSel.getState().ids;
	if (!ids.includes(cur)) return [cur];
	const s = new Set(ids);
	return slides.filter((x) => s.has(x.id)).map((x) => x.id);
}
