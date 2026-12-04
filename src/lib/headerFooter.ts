// 머리글/바닥글 — PowerPoint 「삽입 › 머리글/바닥글」의 슬라이드 탭: 날짜 및 시간 · 슬라이드 번호 · 바닥글 · 제목 슬라이드에는 표시 안 함 (2026.12.01).
//
// 목차
//   HeaderFooter    deck.json 에 두는 값. deck.hf 는 「모두 적용」, slides[].hf 는 「적용」(그 쪽만 다르게)
//   DATE_FORMATS    PowerPoint 날짜 필드(datetime1 ~ 13)의 꼴 — 한국어 · 영어
//   dateText        필드 번호 · 날짜 → 그 꼴의 글
//   isTitleSlide    「제목 슬라이드」 — 레이아웃이 표지(title)인 쪽, 레이아웃을 모르면 첫 쪽
//   hfOf            쪽 하나에 보일 것 (날짜 글 · 번호 · 바닥글)
//   slideIndex      쪽 파일 → 목차 자리. 덱 객체가 그대로면 표는 한 번만 만든다
//   NotesHF · notesHfOf   「메모 및 유인물」 탭 — 슬라이드 노트 · 유인물 인쇄의 머리글 · 날짜 · 바닥글 · 페이지 번호 (2026.12.01, print.ts 가 그린다)
//   firstNumOf      슬라이드 시작 번호 (deck.firstNum · 「슬라이드 크기 › 사용자 지정」) — 쪽 번호가 여기서 센다 (2026.12.02)
//   PPTX 마스터     putFirstNum (presentation.xml firstSlideNum) · putNotesMasterHf · putNotesSlideHf · handoutMasterXml · putHandoutMaster
//                   — 「메모 및 유인물」 값을 PowerPoint 메모 마스터 · 메모 쪽 · 유인물 마스터의 머리글/바닥글로 낸다 (2026.12.02)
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

const indexOf = new WeakMap<Deck, Map<string, number>>();
/** 쪽 파일의 목차 자리. 같은 파일이 두 번이면 앞쪽. 없는 파일이면 -1.
 *  쪽 창 · 쪽 그림이 저장소가 바뀔 때마다 목차를 처음부터 찾지 않게, 덱 객체마다 표를 한 번만 만든다 (2026.12.03) */
export function slideIndex(deck: Deck, file: string): number {
	let map = indexOf.get(deck);
	if (!map) {
		map = new Map();
		for (let i = 0; i < deck.slides.length; i++) {
			const f = deck.slides[i].file;
			if (!map.has(f)) map.set(f, i);
		}
		indexOf.set(deck, map);
	}
	return map.get(file) ?? -1;
}

const refKeyOf = new WeakMap<Deck, string>();
/** 쪽 id · 파일 · 제목만 잇는다. 메모 · 머리글 · 상태처럼 차례와 무관한 칸이 바뀌어도 같은 문자열이라,
 *  대화의 쪽 번호와 @ 고르기가 덱을 저장할 때마다 다시 그려지지 않는다 (2026.12.04).
 *  제목에 줄바꿈이 있어도 JSON 이라 한 줄이 한 쪽이다. */
export function slideRefKey(deck: Deck | null | undefined): string {
	if (!deck) return "";
	let k = refKeyOf.get(deck);
	if (k == null) {
		k = deck.slides.map((s) => JSON.stringify([s.id, s.file, s.title || ""])).join("\n");
		refKeyOf.set(deck, k);
	}
	return k;
}

let refRows: { key: string; rows: { id: string; file: string; title: string }[] } = { key: "\u0000", rows: [] };
/** slideRefKey 를 쪽 목록으로. 같은 열쇠는 같은 배열이라 의존성으로 써도 매 그리기마다 새로 생기지 않는다 */
export function slideRefs(key: string): { id: string; file: string; title: string }[] {
	if (key === refRows.key) return refRows.rows;
	const rows = key ? key.split("\n").map((line) => {
		const [id, file, title] = JSON.parse(line) as [string, string, string];
		return { id, file, title };
	}) : [];
	refRows = { key, rows };
	return rows;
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
	if (hf.num) out.num = String(i + firstNumOf(deck));
	if (hf.footer?.trim()) out.footer = hf.footer.trim();
	return Object.keys(out).length ? out : null;
}

/** 슬라이드 시작 번호 — 첫 쪽의 번호. PowerPoint 와 같이 0 ~ 9999 만 받고, 없거나 틀린 값이면 1 */
export function firstNumOf(deck: Pick<Deck, "firstNum">) {
	const n = deck.firstNum;
	return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 9999 ? n : 1;
}

// ── PPTX 마스터의 머리글/바닥글 (2026.12.02) ─────────────────────────────
// 꼴은 이 PC 의 PowerPoint 가 「메모 및 유인물 › 모두 적용」 · 슬라이드 시작 번호를 저장한 파일과 견주었다:
//   presentation.xml   <p:presentation firstSlideNum="5"> · <p:handoutMasterIdLst> 는 notesMasterIdLst 바로 뒤
//   메모 · 유인물 마스터  개체 틀(hdr · dt · ftr · sldNum)에 글 · 필드를 넣고, 끈 칸은 <p:hf hdr="0" …/> 로 감춘다 (속성이 없으면 켬)
//   메모 쪽            마스터 개체 틀은 쪽에 그려지지 않는다 — 켠 칸의 개체 틀을 쪽마다 둔다 (자리는 비워 마스터를 따른다)
// pptxgenjs 는 유인물 마스터를 쓰지 않고, 메모 쪽에는 번호 개체 틀만 둔다

const xmlEsc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type HfKind = "hdr" | "dt" | "ftr" | "sldNum";
const HF_KINDS: HfKind[] = ["hdr", "dt", "ftr", "sldNum"];
/** 필드 id — PowerPoint 는 GUID 를 쓴다. 내용과 상관없이 겹치지만 않으면 된다 */
const guid = (seed: number) => `{C9A0${String(seed % 10000).padStart(4, "0")}-0000-4000-8000-${String(seed).padStart(12, "0").slice(-12)}}`;

/** 개체 틀 하나에 넣을 문단 — 끈 칸이면 null. num 은 메모 쪽 번호(마스터는 ‹#›) */
function hfPara(kind: HfKind, hf: NotesHF, num: string, seed: number, now: Date): string | null {
	const lang = hf.date?.lang ?? "ko-KR";
	const run = (t: string) => `<a:p><a:r><a:rPr lang="${lang}" altLang="en-US"/><a:t>${xmlEsc(t)}</a:t></a:r><a:endParaRPr lang="${lang}" altLang="en-US"/></a:p>`;
	const fld = (type: string, l: string, t: string) => `<a:p><a:fld id="${guid(seed)}" type="${type}"><a:rPr lang="${l}" altLang="en-US"/><a:t>${xmlEsc(t)}</a:t></a:fld><a:endParaRPr lang="${l}" altLang="en-US"/></a:p>`;
	if (kind === "hdr") return hf.header != null ? run(hf.header) : null;
	if (kind === "ftr") return hf.footer != null ? run(hf.footer) : null;
	if (kind === "sldNum") return hf.num ? fld("slidenum", lang, num) : null;
	if (!hf.date) return null;
	return hf.date.auto ? fld(`datetime${hf.date.fmt}`, hf.date.lang, dateText(hf.date.fmt, now, hf.date.lang)) : run(hf.date.text ?? "");
}

/** <p:hf> — 네 칸을 모두 적는다. 2026.12.02 : 스키마로는 빠진 속성이 「켬」인데, 이 PC 의 PowerPoint 는 빈 <p:hf/> 를
 *  <p:hf> 가 없는 것처럼(머리글 · 날짜 · 바닥글 끔 · 번호 켬) 읽었다. PowerPoint 가 저장한 파일은 끈 칸만 0 으로 적는다 */
function hfFlags(hf: NotesHF) {
	const b = (on: boolean) => (on ? "1" : "0");
	return `<p:hf hdr="${b(hf.header != null)}" ftr="${b(hf.footer != null)}" dt="${b(!!hf.date)}" sldNum="${b(!!hf.num)}"/>`;
}

/** 메모 · 유인물 마스터 XML — 개체 틀의 글을 바꾸고 <p:hf> 를 clrMap 바로 뒤에 둔다 (스키마 차례: cSld · clrMap · hf · notesStyle) */
export function putNotesMasterHf(xml: string, hf: NotesHF, now = new Date()): string {
	let k = 0;
	const out = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (sp) => {
		const kind = /<p:ph type="(hdr|dt|ftr|sldNum)"/.exec(sp)?.[1] as HfKind | undefined;
		const para = kind && hfPara(kind, hf, "‹#›", 9000 + k++, now);
		// 끈 칸은 마스터 글을 그대로 둔다 — <p:hf> 가 감추고, PowerPoint 에서 다시 켜면 그 자리 그 서식으로 돌아온다
		if (!para) return sp;
		return sp.replace(/(<\/a:lstStyle>|<a:lstStyle\/>)[\s\S]*?(?=<\/p:txBody>)/, `$1${para}`);
	}).replace(/<p:hf\b[^>]*\/>/g, "");
	return out.replace(/(<p:clrMap\b[^>]*\/>|<\/p:clrMap>)/, `$1${hfFlags(hf)}`);
}

/** PowerPoint 의 메모 마스터 개체 틀 번호 (pptxgenjs 마스터도 같다) — 메모 쪽 개체 틀이 이 번호 · 갈래로 마스터 자리를 따른다 */
const PH_IDX: Record<HfKind, string> = { hdr: ` sz="quarter"`, dt: ` idx="1"`, ftr: ` sz="quarter" idx="4"`, sldNum: ` sz="quarter" idx="5"` };
const PH_NAME: Record<HfKind, string> = { hdr: "Header Placeholder", dt: "Date Placeholder", ftr: "Footer Placeholder", sldNum: "Slide Number Placeholder" };

/** 메모 쪽 XML — 머리글 · 날짜 · 바닥글 · 번호 개체 틀을 켠 칸대로 다시 둔다. num 은 이 쪽의 번호(시작 번호를 더한 것) */
export function putNotesSlideHf(xml: string, hf: NotesHF, num: number, now = new Date()): string {
	let out = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (sp) => (/<p:ph type="(hdr|dt|ftr|sldNum)"/.test(sp) ? "" : sp));
	let id = Math.max(1, ...[...out.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => +m[1]));
	const sps = HF_KINDS.map((kind, k) => {
		const para = hfPara(kind, hf, String(num), num * 4 + k, now);
		if (!para) return "";
		id++;
		return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${PH_NAME[kind]} ${id - 1}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${kind}"${PH_IDX[kind]}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${para}</p:txBody></p:sp>`;
	}).join("");
	out = out.replace("</p:spTree>", sps + "</p:spTree>");
	return out;
}

/** 유인물 마스터 XML — PowerPoint 기본 유인물 마스터의 네 귀퉁이(머리글 왼쪽 위 · 날짜 오른쪽 위 · 바닥글 왼쪽 아래 · 번호 오른쪽 아래). page 는 presentation.xml 의 notesSz(EMU) */
export function handoutMasterXml(hf: NotesHF, page: { cx: number; cy: number }, now = new Date()): string {
	// 2026.12.02 : 자리 · 크기는 PowerPoint 가 기본 메모 크기(6858000 × 9144000)에 둔 값을 그 비율로 늘이거나 줄인 것
	const w = Math.round(page.cx * 2971800 / 6858000), h = 458788, right = Math.round(page.cx * 3884613 / 6858000), bottom = Math.round(page.cy * 8685213 / 9144000);
	const at: Record<HfKind, [number, number, string, string]> = { hdr: [0, 0, "l", ""], dt: [right, 0, "r", ""], ftr: [0, bottom, "l", ` anchor="b"`], sldNum: [right, bottom, "r", ` anchor="b"`] };
	const empty = (kind: HfKind) => (kind === "sldNum" ? `<a:p><a:fld id="${guid(9100)}" type="slidenum"><a:rPr lang="ko-KR" altLang="en-US"/><a:t>‹#›</a:t></a:fld><a:endParaRPr lang="ko-KR" altLang="en-US"/></a:p>` : `<a:p><a:endParaRPr lang="ko-KR" altLang="en-US"/></a:p>`);
	const sps = HF_KINDS.map((kind, k) => {
		const [x, y, algn, anchor] = at[kind];
		const ph = kind === "hdr" ? `<p:ph type="hdr" sz="quarter"/>` : `<p:ph type="${kind}" sz="quarter" idx="${k}"/>`;
		return `<p:sp><p:nvSpPr><p:cNvPr id="${k + 2}" name="${PH_NAME[kind]} ${k + 1}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr>`
			+ `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>`
			+ `<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"${anchor}/><a:lstStyle><a:lvl1pPr algn="${algn}"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle>`
			+ `${hfPara(kind, hf, "‹#›", 9200 + k, now) ?? empty(kind)}</p:txBody></p:sp>`;
	}).join("");
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:handoutMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">`
		+ `<p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
		+ `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${sps}</p:spTree></p:cSld>`
		+ `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>${hfFlags(hf)}</p:handoutMaster>`;
}

/** presentation.xml 에 유인물 마스터를 잇는다. notesMasterIdLst 를 sldMasterIdLst 바로 뒤로 옮기고 그 뒤에 handoutMasterIdLst 를 둔다 (스키마 차례).
 *  2026.12.02 : pptxgenjs 는 notesMasterIdLst 를 sldIdLst 뒤에 쓴다. 이 PC 의 PowerPoint 는 그 자리의 목록을 읽지 않고 기본 메모 마스터를 새로 만들었다 —
 *  메모 마스터에 넣은 머리글/바닥글이 통째로 무시된다. 차례를 바로잡으면 메모 마스터를 읽는데, 그때는 메모 마스터가 슬라이드 마스터와
 *  테마 파일을 같이 쓰면 파일이 손상되었다며 열지 못한다 — 그래서 메모 마스터 테마를 따로 둔다 (exportPptx putNotesHf) */
export function putHandoutMaster(pres: string, rId: string): string {
	const notes = /<p:notesMasterIdLst>[\s\S]*?<\/p:notesMasterIdLst>/.exec(pres)?.[0] ?? "";
	const rest = pres.replace(notes, "").replace(/<p:handoutMasterIdLst>[\s\S]*?<\/p:handoutMasterIdLst>/, "");
	return rest.replace("</p:sldMasterIdLst>", `</p:sldMasterIdLst>${notes}<p:handoutMasterIdLst><p:handoutMasterId r:id="${rId}"/></p:handoutMasterIdLst>`);
}

/** presentation.xml 의 슬라이드 시작 번호 — 1 이면 속성을 걷는다(PowerPoint 기본) */
export function putFirstNum(pres: string, n: number): string {
	const out = pres.replace(/(<p:presentation\b[^>]*?)\s+firstSlideNum="\d+"/, "$1");
	return n === 1 ? out : out.replace(/<p:presentation\b/, `<p:presentation firstSlideNum="${n}"`);
}
