// 마스터 · 레이아웃 층 — 슬라이드 마스터 · 레이아웃 파일에 그려 넣은 도형 · 글 · 그림을 그 틀을 쓰는 쪽 뒤에 깐다 (2026.12.02).
//
// 목차
//   MASTER_FILE        슬라이드 마스터 파일 (deck.json master). 모든 레이아웃 · 모든 쪽 뒤에 깔린다
//   graphicsOf         틀 HTML 의 그림 — 개체 틀(data-ph)이 아닌 뿌리 자식들
//   placeholdersOnly   틀 HTML 에서 그림을 뺀 것 — 새 슬라이드는 개체 틀만 받는다 (그림은 층으로 보인다)
//   layerFor           쪽 하나의 층 HTML — 마스터 그림 + 그 레이아웃 그림. 「배경 그래픽 숨기기」(slides[].hideBg) 면 빈 글
//   useLayer           틀 파일이 바뀔 때 올리는 번호 — 쪽 창 · 갤러리가 층 · 개체 틀 자리를 다시 읽는다
//
// 왜 쪽 HTML 에 복사하지 않는가: PowerPoint 처럼 마스터 · 레이아웃을 고치면 그 틀을 쓰는 모든 쪽이 따라와야 하고, 쪽에서는 고를 수 없어야 한다.
// 그래서 원본은 틀 파일 하나에 두고, 화면은 rt.js 가 쪽 바탕 위 · 쪽 내용 아래에 따로 그리며(#deck-layer · 원본에 되쓰지 않는다),
// PPTX 에는 slideMaster · slideLayout 의 도형으로 낸다 (exportPptx layerParts).
// 프레젠테이션 파일이 없는 틀(기본 틀 · 템플릿이 준 HTML)은 지금처럼 새 슬라이드에 그대로 들어간다 — 층은 프레젠테이션에서 고친 틀만이다.
import { create } from "zustand";
import type { Deck } from "./deck";
import { layoutList } from "./layouts";

export const MASTER_FILE = "layouts/master.html";

const parse = (section: string) => new DOMParser().parseFromString(section, "text/html").querySelector("section.slide");

/** 틀 HTML 의 그림 — 개체 틀이 아닌 뿌리 자식 (스크립트 · 스타일은 뺀다) */
export function graphicsOf(section: string): string {
	const sec = parse(section);
	if (!sec) return "";
	return [...sec.children].filter((el) => !el.hasAttribute("data-ph") && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)).map((el) => el.outerHTML).join("\n");
}

/** 틀 HTML 에서 그림을 뺀 것 — 개체 틀만 남은 <section> */
export function placeholdersOnly(section: string): string {
	const sec = parse(section);
	if (!sec) return section;
	for (const el of [...sec.children]) if (!el.hasAttribute("data-ph")) el.remove();
	sec.innerHTML = "\n" + [...sec.children].map((c) => "\t" + c.outerHTML).join("\n") + "\n";
	return sec.outerHTML;
}

/** 쪽 i 의 층 HTML — 마스터 그림 다음에 레이아웃 그림 (뒤의 것이 위에 그려진다). read 는 프레젠테이션 안 파일을 읽는다 */
export async function layerFor(deck: Deck, i: number, read: (rel: string) => Promise<string | null>): Promise<string> {
	const ref = deck.slides[i];
	if (!ref || ref.hideBg) return "";
	// whole 틀(원본 그대로 들인 쪽)은 쪽이 틀 전체를 이미 담고 있다 — 층으로 또 깔면 두 겹이 된다
	const lay = layoutList(deck).find((l) => l.id === ref.layout);
	const files = [deck.master, lay?.whole ? undefined : lay?.file].filter((f): f is string => !!f);
	const parts = await Promise.all(files.map(async (f) => graphicsOf((await read(f).catch(() => null)) ?? "")));
	return parts.filter(Boolean).join("\n");
}

/** 틀 파일을 고칠 때마다 올린다 — 마스터 보기 · 파일 감시(store deck-fs)가 올린다 */
export const useLayer = create<{ rev: number; bump: () => void }>()((set, get) => ({ rev: 0, bump: () => set({ rev: get().rev + 1 }) }));
