// 슬라이드 쇼 설정 · 쇼 재구성 · 예행 연습 — PowerPoint 「슬라이드 쇼 › 설정」 (2026.12.01)
//
// 목차
//   showOrder        쇼가 도는 쪽 차례 — 쇼 재구성이면 그 목록, 범위가 있으면 그 범위. 숨긴 슬라이드는 뺀다
//   showPrXml        presProps.xml 의 <p:showPr> — 보기 형식 · 반복 · 내레이션 · 애니메이션 · 시간 사용 · 범위 · 펜 색 · 레이저 색
//   putShowPr        pptxgenjs 가 쓴 presProps.xml 에 넣는다 (빈 <p:presentationPr/> 를 연다)
//   custShowLstXml · putCustShows   presentation.xml 의 <p:custShowLst> — 쪽은 sldIdLst 의 r:id 로 가리킨다
//   fmtTime          예행 연습 시간 꼴 (0:01:05)
//
// 꼴은 PowerPoint 가 저장한 파일 · LibreOffice 의 PPTX 내보내기(sd/source/filter/eppt/pptx-epptooxml.cxx WritePresentationProps ·
// WriteCustomSlideShow)와 견주었다. showPr 는 presentation.xml 이 아니라 presProps.xml 에 든다
import type { Deck, ShowSettings } from "./deck";

/** 쇼에서 도는 쪽(deck.slides 의 번호) 차례. custom 은 쇼 재구성 이름 — 없거나 모르는 이름이면 설정의 범위를 따른다 */
export function showOrder(deck: Deck, custom?: string | null): number[] {
	const all = deck.slides.map((_, i) => i);
	const cs = custom ? deck.customShows?.find((c) => c.name === custom) : null;
	if (cs) {
		// 쇼 재구성은 고른 차례 그대로(같은 쪽을 두 번 넣을 수도 있다). 지운 쪽은 뺀다
		const at = new Map(deck.slides.map((s, i) => [s.id, i]));
		const out = cs.slides.map((id) => at.get(id)).filter((i): i is number => i != null);
		if (out.length) return out;
	}
	const s = deck.show;
	let list = all;
	if (s?.range && "from" in s.range) {
		const a = Math.max(1, Math.min(s.range.from, s.range.to)), b = Math.min(deck.slides.length, Math.max(s.range.from, s.range.to));
		list = all.filter((i) => i + 1 >= a && i + 1 <= b);
	} else if (s?.range && "custom" in s.range && !custom) return showOrder(deck, s.range.custom);
	const shown = list.filter((i) => !deck.slides[i].skip);
	return shown.length ? shown : list;
}

const hex = (c: string | undefined, d: string) => (/^#?[0-9a-f]{6}$/i.test(c || "") ? c!.replace("#", "").toUpperCase() : d);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** <p:showPr>. 기본값만이면 빈 글 — PowerPoint 가 쓰지 않는 것과 같다 */
export function showPrXml(deck: Deck): string {
	const s: ShowSettings = deck.show || {};
	const kiosk = s.type === "kiosk";
	const attrs = [
		kiosk || s.loop ? ` loop="1"` : "",
		` showNarration="${s.noNarration ? 0 : 1}"`,
		s.noAnimation ? ` showAnimation="0"` : "",
		s.manual && !kiosk ? ` useTimings="0"` : "",
	].join("");
	const kind = kiosk ? `<p:kiosk/>` : s.type === "window" ? `<p:browse/>` : `<p:present/>`;
	let rg = `<p:sldAll/>`;
	if (s.range && "from" in s.range) rg = `<p:sldRg st="${Math.min(s.range.from, s.range.to)}" end="${Math.max(s.range.from, s.range.to)}"/>`;
	else if (s.range && "custom" in s.range) {
		const id = (deck.customShows || []).findIndex((c) => c.name === (s.range as { custom: string }).custom);
		if (id >= 0) rg = `<p:custShow id="${id}"/>`;
	}
	const pen = `<p:penClr><a:srgbClr val="${hex(s.penColor, "FF0000")}"/></p:penClr>`;
	// 레이저 포인터 색은 PowerPoint 2013 의 확장(p15:laserClr)이다 — 고르지 않았으면 쓰지 않는다
	const laser = s.laserColor
		? `<p:extLst><p:ext uri="{EC167BDD-8182-4AB7-AECC-EB403E3ABB37}"><p15:laserClr xmlns:p15="http://schemas.microsoft.com/office/powerpoint/2012/main"><a:srgbClr val="${hex(s.laserColor, "FF0000")}"/></p15:laserClr></p:ext></p:extLst>`
		: "";
	return `<p:showPr${attrs}>${kind}${rg}${pen}${laser}</p:showPr>`;
}

/** presProps.xml 에 <p:showPr> 를 넣는다 — 있던 것은 바꾼다. 스키마 차례상 presentationPr 의 맨 앞 */
export function putShowPr(xml: string, deck: Deck): string {
	if (!deck.show) return xml;
	const sp = showPrXml(deck);
	const clean = xml.replace(/<p:showPr[\s>][\s\S]*?<\/p:showPr>|<p:showPr[^>]*\/>/, "");
	const self = clean.match(/<p:presentationPr\b[^>]*\/>/);
	if (self) return clean.replace(self[0], self[0].slice(0, -2) + ">" + sp + "</p:presentationPr>");
	const open = clean.match(/<p:presentationPr\b[^>]*>/);
	return open ? clean.replace(open[0], open[0] + sp) : xml;
}

/** <p:custShowLst> — rid(i) 는 i 번째 쪽의 presentation.xml r:id */
export function custShowLstXml(deck: Deck, rid: (i: number) => string | undefined): string {
	const list = (deck.customShows || []).map((c, n) => {
		const at = new Map(deck.slides.map((s, i) => [s.id, i]));
		const sl = c.slides.map((id) => at.get(id)).filter((i): i is number => i != null).map((i) => rid(i)).filter(Boolean);
		return `<p:custShow name="${esc(c.name)}" id="${n}"><p:sldLst>${sl.map((r) => `<p:sld r:id="${r}"/>`).join("")}</p:sldLst></p:custShow>`;
	});
	return list.length ? `<p:custShowLst>${list.join("")}</p:custShowLst>` : "";
}

/** presentation.xml 에 <p:custShowLst> 를 넣는다. 스키마 차례: … notesSz · smartTags · embeddedFontLst · custShowLst · photoAlbum · custDataLst · kinsoku · defaultTextStyle */
export function putCustShows(xml: string, deck: Deck): string {
	if (!deck.customShows?.length) return xml;
	const rids = [...(xml.match(/<p:sldIdLst>([\s\S]*?)<\/p:sldIdLst>/)?.[1] || "").matchAll(/r:id="([^"]+)"/g)].map((m) => m[1]);
	const lst = custShowLstXml(deck, (i) => rids[i]);
	if (!lst) return xml;
	const clean = xml.replace(/<p:custShowLst>[\s\S]*?<\/p:custShowLst>/, "");
	for (const before of ["<p:photoAlbum", "<p:custDataLst", "<p:kinsoku", "<p:defaultTextStyle", "<p:modifyVerifier", "<p:extLst"]) {
		const at = clean.indexOf(before);
		if (at >= 0) return clean.slice(0, at) + lst + clean.slice(at);
	}
	const end = clean.lastIndexOf("</p:presentation>");
	return end < 0 ? xml : clean.slice(0, end) + lst + clean.slice(end);
}

/** 초 → 0:01:05 (예행 연습 녹화 띠 · 끝에 묻는 글) */
export function fmtTime(sec: number) {
	const s = Math.max(0, Math.floor(sec)), two = (v: number) => String(v).padStart(2, "0");
	return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
