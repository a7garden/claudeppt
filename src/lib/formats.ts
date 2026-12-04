// 슬라이드 크기: 새 덱을 만들 때 고르는 크기와, 템플릿을 그 크기에 맞추는 셈 (2026.12.04).
//
// 목차
//   SIZES          고를 수 있는 크기. 가로는 높이 720px, 세로 · 카드뉴스는 짧은 변을 720 또는 1080px, A4 세로는 794×1123 으로 둔다
//   NEW_SIZES      새 덱 만들기에서 보이는 크기 (16:10 · A4 가로처럼 드문 것은 「디자인 › 슬라이드 크기」에만 둔다)
//   sizeOf         id → 크기 · sameRatio 비율이 같은가 · sizeIdOf 크기 → 맞는 id
//   templateBase   템플릿이 그려진 크기. 템플릿에 size 가 없으면 와이드스크린(1280×720)
//   fitsSize       이 크기로 만들 때 고를 수 있는 템플릿인가: 크기를 정해 둔 템플릿은 같은 비율에서만
//   fitTemplate    템플릿의 글자 크기 · 여백을 덱 크기에 맞춘다. 짧은 변 비율만큼 (카드뉴스 1080 이면 1.5배)
//
// 짧은 변으로 맞추는 까닭: 쪽을 보는 거리는 짧은 변이 정한다. 1280×720 에 맞춘 본문 19px 을 1080×1080 카드에 그대로 쓰면
// 휴대폰에서 읽을 수 없을 만큼 작고, 긴 변으로 맞추면 세로 쪽(720×1280)에서 제목이 가로로 넘친다.

import type { Template } from "./settings";

export type SizeId = "wide" | "std" | "w1610" | "a4" | "portrait" | "square" | "card45" | "a4p";
export interface SlideSize { id: SizeId; w: number; h: number }
type Size = { w: number; h: number };

export const SIZES: SlideSize[] = [
	{ id: "wide", w: 1280, h: 720 },
	{ id: "std", w: 960, h: 720 },
	{ id: "w1610", w: 1152, h: 720 },
	// A4 용지: PowerPoint 의 「A4 용지(210x297mm)」 슬라이드는 27.517 × 19.05 cm
	{ id: "a4", w: 1040, h: 720 },
	// 세로 발표 · 숏폼 화면 (9:16). 짧은 변 720 이라 가로 템플릿의 글자 크기가 그대로 맞는다
	{ id: "portrait", w: 720, h: 1280 },
	// 카드뉴스: SNS 가 받는 크기 그대로(1080) 내보내려고 짧은 변을 1080 으로 둔다
	{ id: "square", w: 1080, h: 1080 },
	{ id: "card45", w: 1080, h: 1350 },
	// A4 세로: 한 장 보고서 · 안내문 · 이력서. 이력서 샘플(presets.ts)과 같은 794×1123 (96dpi 의 210×297mm)
	{ id: "a4p", w: 794, h: 1123 },
];

export const NEW_SIZES: SizeId[] = ["wide", "std", "portrait", "square", "card45", "a4p"];

export const sizeOf = (id: SizeId | string | undefined): SlideSize => SIZES.find((x) => x.id === id) ?? SIZES[0];
/** 비율이 같은가: 1% 안쪽이면 같다고 본다 (A4 처럼 px 로 반올림한 크기) */
export const sameRatio = (a: Size, b: Size) => Math.abs(a.w / a.h - b.w / b.h) / (b.w / b.h) < 0.01;
export const sizeIdOf = (s: Size): SizeId | null => SIZES.find((x) => x.w === s.w && x.h === s.h)?.id ?? SIZES.find((x) => sameRatio(x, s))?.id ?? null;

const WIDE: Size = { w: 1280, h: 720 };
export const templateBase = (t: Pick<Template, "size">): Size => t.size ?? WIDE;

/** 이 크기로 새 덱을 만들 때 고를 수 있는 템플릿인가.
 *  크기를 정해 둔 템플릿(카드뉴스 샘플 · 원본 그대로 들인 PPTX)은 같은 비율에서만: 원본 PPTX 는 그 크기 그대로 들어와 고른 크기가 무시된다.
 *  크기를 정하지 않은 템플릿(색 · 글꼴 · 글자 위계)은 어느 크기에서나 고르고, fitTemplate 이 글자 크기를 맞춘다 */
export function fitsSize(t: Pick<Template, "size" | "original" | "starter">, s: Size) {
	if (t.size) return sameRatio(t.size, s);
	// 시작 쪽은 1280×720 px 로 놓여 있다. 다른 비율에 깔면 쪽 밖으로 나간다 (포트폴리오 샘플 · 2026.12.04)
	if (t.original || t.starter?.length) return sameRatio(WIDE, s);
	return true;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 템플릿을 이 크기의 덱에 깔 때의 배율: 짧은 변 비율 */
export function fitK(t: Pick<Template, "size">, s: Size) {
	const base = templateBase(t);
	return Math.min(s.w, s.h) / Math.min(base.w, base.h);
}

/** 템플릿을 덱 크기에 맞춘다: 글자 위계 · 여백을 짧은 변 비율만큼. 같은 크기면 그대로 돌려준다 */
export function fitTemplate(t: Template, s: Size): Template {
	return scaleTemplate(t, fitK(t, s));
}

/** 글자 위계 · 여백 · 모서리를 k 배. 1 이면 그대로 */
export function scaleTemplate(t: Template, k: number): Template {
	if (Math.abs(k - 1) < 0.01) return t;
	const scale = Object.fromEntries(Object.entries(t.scale).map(([l, v]) => [l, { ...v, size: r1(v.size * k) }])) as Template["scale"];
	return { ...t, scale, margin: Math.round(t.margin * k), radius: Math.round(t.radius * k) };
}
