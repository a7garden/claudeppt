// 머리글/바닥글 — PowerPoint 「삽입 › 머리글/바닥글」의 슬라이드 탭: 날짜 및 시간 · 슬라이드 번호 · 바닥글 · 제목 슬라이드에는 표시 안 함 (2026.12.01).
//
// 목차
//   HeaderFooter    deck.json 에 두는 값. deck.hf 는 「모두 적용」, slides[].hf 는 「적용」(그 쪽만 다르게)
//   DATE_FORMATS    PowerPoint 날짜 필드(datetime1 ~ 13)의 꼴 — 한국어 · 영어
//   dateText        필드 번호 · 날짜 → 그 꼴의 글
//   isTitleSlide    「제목 슬라이드」 — 레이아웃이 표지(title)인 쪽, 레이아웃을 모르면 첫 쪽
//   hfOf            쪽 하나에 보일 것 (날짜 글 · 번호 · 바닥글)
//   NotesHF · notesHfOf   「메모 및 유인물」 탭 — 슬라이드 노트 · 유인물 인쇄의 머리글 · 날짜 · 바닥글 · 페이지 번호 (2026.12.01, print.ts 가 그린다)
//
// 왜 쪽 HTML 이 아니라 deck.json 인가: 번호는 쪽 차례에서 나온다. 쪽 HTML 에 「3」을 적으면 쪽을 옮길 때마다 모든 쪽을 고쳐야 하고,
// PPTX 에서도 글이 되어 PowerPoint 에서 쪽을 옮기면 틀린다. 그래서 값은 덱에 두고, 화면은 rt.js 가 쪽 위에 따로 그리며(되쓰지 않는다),
// PPTX 에는 PowerPoint 필드(<a:fld type="slidenum"> · datetimeN)로 낸다 — PowerPoint 가 열 때 번호 · 날짜를 다시 채운다
import type { Deck } from "./deck";

export interface HeaderFooter {
	/** 날짜 및 시간 — auto 면 필드(fmt 1 ~ 13 · lang 꼴로 열 때마다 오늘), 아니면 text 를 고정 글로 */
	date?: { auto: boolean; fmt: number; lang: "ko-KR" | "en-US"; text?: string } | null;
	num?: boolean;
	footer?: string | null;
	/** 제목 슬라이드에는 표시 안 함 */
	notTitle?: boolean;
}

/** 「메모 및 유인물」 — 덱에 하나(deck.hfNotes). PowerPoint 와 같이 「모두 적용」만 있다. 없으면 인쇄가 예전처럼 제목 · 날짜 · 장 번호를 쓴다 */
export interface NotesHF {
	date?: { auto: boolean; fmt: number; lang: "ko-KR" | "en-US"; text?: string } | null;
	header?: string | null;
	num?: boolean;
	footer?: string | null;
}

/** 인쇄 한 장에 쓸 글 — 머리글(왼쪽 위) · 날짜(오른쪽 위) · 바닥글(왼쪽 아래) · 페이지 번호(오른쪽 아래). 빈 칸은 빠진다 */
export function notesHfOf(hf: NotesHF, page: number, now = new Date()): { header?: string; date?: string; footer?: string; num?: string } {
	const out: ReturnType<typeof notesHfOf> = {};
	if (hf.header?.trim()) out.header = hf.header.trim();
	if (hf.date) { const d = hf.date.auto ? dateText(hf.date.fmt, now, hf.date.lang) : hf.date.text?.trim(); if (d) out.date = d; }
	if (hf.footer?.trim()) out.footer = hf.footer.trim();
	if (hf.num) out.num = String(page);
	return out;
}

/** PowerPoint 날짜 필드 번호 1 ~ 13. 꼴은 2026.12.01 이 PC 의 PowerPoint(한국어)가 lang="ko-KR" 필드를 그린 그대로다 */
export const DATE_FORMATS = 13;

const two = (n: number) => String(n).padStart(2, "0");
const KO_DAY = ["일", "월", "화", "수", "목", "금", "토"];
const EN_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 필드 번호 fmt 의 꼴로 d 를 쓴다 — PowerPoint 가 같은 필드를 그린 글과 같게 */
export function dateText(fmt: number, d: Date, lang: string): string {
	const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate(), H = d.getHours(), M = two(d.getMinutes()), S = two(d.getSeconds());
	const h12 = H % 12 || 12;
	if (lang.startsWith("ko")) {
		const ap = H < 12 ? "오전" : "오후";
		return ([
			`${y}-${two(m)}-${two(day)}`,
			`${y}년 ${m}월 ${day}일 ${KO_DAY[d.getDay()]}요일`,
			`단기 ${y + 2333}년 ${m}월 ${day}일`,
			`${y}년 ${m}월 ${day}일`,
			`${y}/${m}/${day}`,
			`${y}년 ${m}월`,
			`단기 ${y + 2333}년 ${m}월`,
			`${String(y).slice(2)}년 ${m}월 ${day}일 ${H}시 ${d.getMinutes()}분 ${d.getSeconds()}초`,
			`${y}년 ${m}월 ${day}일 ${ap} ${h12}시 ${d.getMinutes()}분`,
			`${two(H)}:${M}`,
			`${two(H)}:${M}:${S}`,
			`${ap} ${h12}시 ${d.getMinutes()}분`,
			`${ap} ${h12}시 ${d.getMinutes()}분 ${d.getSeconds()}초`,
		])[fmt - 1] ?? "";
	}
	const ap = H < 12 ? "AM" : "PM";
	return ([
		`${m}/${day}/${y}`,
		`${EN_DAY[d.getDay()]}, ${EN_MON[m - 1]} ${day}, ${y}`,
		`${day} ${EN_MON[m - 1]} ${y}`,
		`${EN_MON[m - 1]} ${day}, ${y}`,
		`${day}-${EN_MON[m - 1].slice(0, 3)}-${String(y).slice(2)}`,
		`${EN_MON[m - 1]} ${String(y).slice(2)}`,
		`${EN_MON[m - 1].slice(0, 3)}-${String(y).slice(2)}`,
		`${m}/${day}/${y} ${h12}:${M} ${ap}`,
		`${m}/${day}/${y} ${h12}:${M}:${S} ${ap}`,
		`${two(H)}:${M}`,
		`${two(H)}:${M}:${S}`,
		`${h12}:${M} ${ap}`,
		`${h12}:${M}:${S} ${ap}`,
	])[fmt - 1] ?? "";
}

/** 제목 슬라이드 — 표지 레이아웃인 쪽. 레이아웃을 적지 않은 덱(옛 덱 · 가져온 덱)은 첫 쪽을 제목 슬라이드로 본다 */
export function isTitleSlide(deck: Deck, i: number) {
	const layout = deck.slides[i]?.layout;
	return layout ? layout === "title" : i === 0;
}

/** 쪽 i 에 보일 머리글/바닥글. 아무것도 없으면 null. num 은 쪽 차례(숨긴 슬라이드도 센다 · PowerPoint 와 같다) */
export function hfOf(deck: Deck, i: number, now = new Date()): { date?: string; dateField?: { fmt: number; lang: string }; num?: string; footer?: string } | null {
	const ref = deck.slides[i];
	const hf = ref?.hf ?? deck.hf;
	if (!ref || !hf || (hf.notTitle && isTitleSlide(deck, i))) return null;
	const out: ReturnType<typeof hfOf> & object = {};
	if (hf.date) {
		if (hf.date.auto) { out.date = dateText(hf.date.fmt, now, hf.date.lang); out.dateField = { fmt: hf.date.fmt, lang: hf.date.lang }; }
		else if (hf.date.text?.trim()) out.date = hf.date.text.trim();
	}
	if (hf.num) out.num = String(i + 1);
	if (hf.footer?.trim()) out.footer = hf.footer.trim();
	return Object.keys(out).length ? out : null;
}
