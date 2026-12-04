// 쪽 검토 상태 메뉴 (2026.12.03 · Figma 「Ready for dev」): 쪽 목록 우클릭 · 상태 표 · 리본 「검토 › 슬라이드 상태」가 함께 쓴다.
// 2026.12.04 : Workspace.tsx 에서 옮겼다 (리본에서도 부르려고)
import type { MenuItem } from "../components/ContextMenu";
import { SLIDE_STATUSES, type SlideStatus } from "./deck";
import type { Key } from "./i18n";
import { useDeck } from "./store";

/** 쪽 상태 하위 메뉴 — 고른 쪽들의 상태를 한 걸음으로 바꾼다. 모두 같은 상태면 그 줄에 표 (2026.12.03 · Figma 「Ready for dev」) */
export function statusItems(ids: string[], t: (k: Key) => string): MenuItem & { sub: MenuItem[] } {
	const st = useDeck.getState();
	const slides = (st.deck?.slides ?? []).filter((s) => ids.includes(s.id));
	const now = slides.every((s) => s.status === slides[0]?.status) ? slides[0]?.status ?? null : undefined;
	const put = (v: SlideStatus | null) => void st.editDeck((d) => ({ ...d, slides: d.slides.map((s) => (ids.includes(s.id) ? { ...s, status: v ?? undefined } : s)) }));
	return {
		label: t("statusMenu"),
		sub: [
			{ label: t("statusNone"), checked: now === null, run: () => put(null) },
			"-",
			...SLIDE_STATUSES.map((v): MenuItem => ({ label: t(`status_${v}` as Key), checked: now === v, run: () => put(v) })),
		],
	};
}
