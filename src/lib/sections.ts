// 구역 (PowerPoint 「홈 › 슬라이드 › 구역」) — 슬라이드를 이름 붙은 묶음으로 나눈다 (2026.12.01).
//
// 꼴: deck.json 의 sections = [{ name, start }]. start 는 그 구역 첫 슬라이드의 id 다.
//   구역은 늘 이어져 있고 덱 전체를 덮는다 — 다음 구역의 start 앞까지가 한 구역이다. 첫 구역은 늘 첫 슬라이드부터다.
//   슬라이드마다 구역 이름을 적지 않고 시작 슬라이드만 적는 까닭: Claude 가 deck.json 의 slides 배열을 다시 쓰거나 쪽을 더해도
//   구역이 그대로 이어진다 (새 쪽은 놓인 자리의 구역에 든다). 대신 시작 슬라이드를 옮기거나 지울 때는 시작을 그 구역의 다음 슬라이드로 넘긴다.
//   슬라이드가 하나도 남지 않은 구역은 없앤다 — PowerPoint 는 빈 구역을 남기지만, 시작 슬라이드로 적는 꼴에서는 나타낼 수 없다.
//
// 목차
//   ranges          구역 → 슬라이드 범위 [from, to). 쪽 목록 · 여러 슬라이드 보기 · PPTX 내보내기가 쓴다
//   normalize       없는 슬라이드를 가리키는 구역 · 겹친 시작을 걷고, 첫 구역을 첫 슬라이드로 당긴다
//   moveIds         슬라이드 여럿을 한 자리로 옮긴다 (끌어 놓기) · removeIds 지운다 — 시작 슬라이드가 빠지면 시작을 넘긴다
//   addSection · removeSection · moveSection · renameSection   리본 「구역」 메뉴 · 구역 머리 우클릭
//   sectionXml · putSections   PPTX presentation.xml 의 p14:sectionLst (PowerPoint 2010 부터의 구역)
import type { SlideRef } from "./deck";

export interface Section { name: string; start: string }
export interface Range { name: string; start: string; from: number; to: number }

/** 덱을 구역별 범위로. 구역이 없으면 빈 목록 */
export function ranges(slides: SlideRef[], sections: Section[] | undefined): Range[] {
	const secs = normalize(slides, sections);
	if (!secs) return [];
	const at = new Map(slides.map((s, i) => [s.id, i]));
	return secs.map((s, k) => ({ name: s.name, start: s.start, from: k === 0 ? 0 : at.get(s.start)!, to: k + 1 < secs.length ? at.get(secs[k + 1].start)! : slides.length }));
}

/** 구역 목록을 바로잡는다 — 결과가 비면 undefined (deck.json 에 빈 배열을 남기지 않는다) */
export function normalize(slides: SlideRef[], sections: Section[] | undefined): Section[] | undefined {
	if (!sections?.length || !slides.length) return undefined;
	const at = new Map(slides.map((s, i) => [s.id, i]));
	const seen = new Set<number>();
	const out = sections
		.filter((s) => at.has(s.start))
		.sort((a, b) => at.get(a.start)! - at.get(b.start)!)
		.filter((s) => { const i = at.get(s.start)!; if (seen.has(i)) return false; seen.add(i); return true; })
		.map((s) => ({ name: s.name, start: s.start }));
	if (!out.length) return undefined;
	out[0].start = slides[0].id;
	return out;
}

/** 빠지는 슬라이드(gone) 가운데 구역 시작이 있으면 시작을 그 구역의 남는 첫 슬라이드로 넘긴다. 남는 슬라이드가 없는 구역은 없앤다 */
function passStarts(slides: SlideRef[], sections: Section[] | undefined, gone: Set<string>): Section[] | undefined {
	return ranges(slides, sections).flatMap((r) => {
		const keep = slides.slice(r.from, r.to).find((s) => !gone.has(s.id));
		return keep ? [{ name: r.name, start: keep.id }] : [];
	});
}

/** ids 를 (원래 차례대로) to 자리 앞에 옮긴다 — to 는 옮기기 전 목록의 자리(끌어 놓은 곳). 옮긴 슬라이드는 놓인 자리의 구역에 든다 */
export function moveIds(slides: SlideRef[], sections: Section[] | undefined, ids: string[], to: number) {
	const set = new Set(ids);
	const moving = slides.filter((s) => set.has(s.id));
	if (!moving.length) return { slides, sections };
	const secs = passStarts(slides, sections, set);
	const rest = slides.filter((s) => !set.has(s.id));
	const at = Math.max(0, Math.min(rest.length, to - slides.slice(0, to).filter((s) => set.has(s.id)).length));
	const out = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
	return { slides: out, sections: normalize(out, secs) };
}

/** ids 를 지운다 — 시작 슬라이드가 지워지면 그 구역의 다음 슬라이드가 시작이 된다 */
export function removeIds(slides: SlideRef[], sections: Section[] | undefined, ids: string[]) {
	const set = new Set(ids);
	const out = slides.filter((s) => !set.has(s.id));
	return { slides: out, sections: normalize(out, passStarts(slides, sections, set)) };
}

/** at 번째 슬라이드에서 새 구역을 연다. 처음 만드는 구역이 첫 슬라이드가 아니면 그 앞을 「기본 구역」(base)으로 둔다 (PowerPoint 와 같다) */
export function addSection(slides: SlideRef[], sections: Section[] | undefined, at: number, name: string, base: string): Section[] | undefined {
	const s = slides[at];
	if (!s) return sections;
	const cur = normalize(slides, sections) ?? (at > 0 ? [{ name: base, start: slides[0].id }] : []);
	if (cur.some((x) => x.start === s.id)) return cur;
	return normalize(slides, [...cur, { name, start: s.id }]);
}

/** 구역을 없앤다 — 그 슬라이드는 앞 구역에 든다 (첫 구역이면 다음 구역에) */
export function removeSection(slides: SlideRef[], sections: Section[] | undefined, start: string): Section[] | undefined {
	const cur = normalize(slides, sections) ?? [];
	const k = cur.findIndex((x) => x.start === start);
	if (k < 0) return cur.length ? cur : undefined;
	const out = cur.filter((_, i) => i !== k);
	// 첫 구역을 없애면 다음 구역이 첫 슬라이드부터 덮는다 (normalize)
	return normalize(slides, out);
}

/** 구역 하나를 앞(-1) · 뒤(+1) 구역과 자리를 바꾼다 — 그 구역의 슬라이드가 통째로 옮겨 간다 */
export function moveSection(slides: SlideRef[], sections: Section[] | undefined, start: string, dir: -1 | 1) {
	const rs = ranges(slides, sections);
	const k = rs.findIndex((r) => r.start === start);
	const j = k + dir;
	if (k < 0 || j < 0 || j >= rs.length) return { slides, sections: normalize(slides, sections) };
	const order = rs.map((_, i) => i);
	[order[k], order[j]] = [order[j], order[k]];
	const out = order.flatMap((i) => slides.slice(rs[i].from, rs[i].to));
	// 시작은 블록의 첫 슬라이드 그대로 — 블록째 옮겨도 맞다. 첫 구역은 normalize 가 첫 슬라이드로 당긴다
	return { slides: out, sections: normalize(out, order.map((i) => ({ name: rs[i].name, start: slides[rs[i].from].id }))) };
}

export function renameSection(sections: Section[] | undefined, start: string, name: string): Section[] | undefined {
	return sections?.map((s) => (s.start === start ? { ...s, name } : s));
}

// ── PPTX ──
// PowerPoint 2010 부터 presentation.xml 의 확장 목록에 둔다. uri 는 PowerPoint 가 쓰는 그 값이어야 읽는다.
// 구역 id 는 GUID 꼴이어야 한다 — 이름이 같은 구역이 둘이어도 갈리게 차례로 만든다

const SECTION_URI = "{521415D9-36F7-43E2-AB2F-B90AF26B5E84}";
const P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 구역 범위 · 슬라이드 차례마다의 sldId(presentation.xml) → <p:ext> 하나 */
export function sectionXml(rs: Range[], sldIds: string[]): string {
	if (!rs.length) return "";
	const guid = (k: number) => `{5EC7C${String(k).padStart(3, "0")}-0000-4000-8000-${String(k).padStart(12, "0")}}`;
	const body = rs.map((r, k) => `<p14:section name="${esc(r.name)}" id="${guid(k + 1)}"><p14:sldIdLst>${sldIds.slice(r.from, r.to).map((id) => `<p14:sldId id="${id}"/>`).join("")}</p14:sldIdLst></p14:section>`).join("");
	return `<p:ext uri="${SECTION_URI}"><p14:sectionLst xmlns:p14="${P14}">${body}</p14:sectionLst></p:ext>`;
}

/** presentation.xml 에 구역을 넣는다 — 있던 구역은 바꾸고, extLst 가 없으면 만든다(문서 맨 끝 자리). 넣을 것이 없으면 그대로 */
export function putSections(pres: string, ext: string): string {
	if (!ext) return pres;
	const clean = pres.replace(new RegExp(`<p:ext uri="${SECTION_URI.replace(/[{}]/g, "\\$&")}">[\\s\\S]*?</p:ext>`), "");
	const close = clean.indexOf("</p:extLst>");
	if (close >= 0) return clean.slice(0, close) + ext + clean.slice(close);
	const end = clean.lastIndexOf("</p:presentation>");
	return end < 0 ? pres : clean.slice(0, end) + `<p:extLst>${ext}</p:extLst>` + clean.slice(end);
}

/** 가져오기 — presentation.xml 의 구역 → (구역 이름 · 그 구역 sldId 들). 없으면 빈 목록 */
export function readSections(pres: Document): { name: string; ids: string[] }[] {
	return [...pres.getElementsByTagName("p14:section")].map((s) => ({
		name: s.getAttribute("name") || "",
		ids: [...s.getElementsByTagName("p14:sldId")].map((x) => x.getAttribute("id") || ""),
	}));
}
