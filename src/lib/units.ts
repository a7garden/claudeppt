// 길이 칸의 글 → cm (2026.12.02)
// 리본의 크기 · 위치 · 여백 · 표 칸 칸은 cm 로 보이지만, PowerPoint 처럼 단위를 붙여 치면 그 단위로 읽는다 — mm · in(") · pt · px.
// 전에는 parseFloat 만 써서 `50mm` 가 50cm, `1in` 이 1cm 로 들어갔다.

/** 1 단위가 몇 cm 인가 */
const PER_CM: Record<string, number> = { cm: 1, mm: 0.1, in: 2.54, '"': 2.54, pt: 2.54 / 72, px: 2.54 / 96 };

/** 「3.5」 · 「3,5 cm」 · 「35mm」 · 「1.2in」 · 「24pt」 → cm. 단위가 없으면 cm. 숫자가 아니거나 모르는 단위면 null */
export function parseLen(text: string): number | null {
	const m = /^\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(cm|mm|in|"|pt|px)?\s*$/i.exec(text);
	if (!m) return null;
	const v = parseFloat(m[1].replace(",", "."));
	return Number.isFinite(v) ? v * PER_CM[(m[2] || "cm").toLowerCase()] : null;
}
