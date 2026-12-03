// 붙인 사진을 프레젠테이션 그림으로 들인다. 턴이 끝난 뒤 판을 남기기 전에 사본(work)에서 돈다 (그림 자리 채우기 fillGenerated 와 같은 자리).
//
// 앱의 Claude 는 글 파일 도구만 가져(claude.rs --tools) 사진 같은 이진 파일을 assets/ 로 복사하지 못하고, 프레젠테이션 폴더 밖도 읽지 못한다.
// 그래서 요청에 붙인 사진(.claudeppt/attach/…)을 쪽에 쓰려면 Claude 는 그 경로를 그대로 src 에 적고(turnPrompt 안내),
// 앱이 여기서 그 사진을 assets/<원래 이름> 으로 복사하고 경로를 ../assets/… 로 바꾼다.
// Claude 가 쪽에 쓴 사진만 옮긴다 — 「이런 느낌으로」 붙인 화면 갈무리 같은 참고 그림은 assets 에 쌓이지 않는다 (첨부는 대화의 일부, attach.ts).
// 2026.12.03 : 사진을 쓰려면 탐색기에서 프레젠테이션의 assets 폴더를 찾아 손으로 복사해야 했다. Claude 가 알려 준 복사 자리가
//              턴의 임시 작업 폴더라 사진이 보류 갈래에만 남은 일도 있었다
import { api, join } from "./api";
import { attachName, isImage } from "./materials";
import type { Deck } from "./deck";

/** 쪽 글 안의 첨부 사진 경로 — src="../.claudeppt/attach/x.png" · url(../.claudeppt/attach/x.png) · 앞의 ../ 가 빠진 것도 */
const REF = /(?:\.\.\/)?(\.claudeppt\/attach\/[^"'()\s?#<>]+)/g;

/** 쪽 글에서 첨부 사진 경로(.claudeppt/attach/…)를 모은다. 사진이 아닌 첨부(글 · PDF)는 뺀다 */
export function attachedRefs(html: string): string[] {
	const out = new Set<string>();
	for (const m of html.matchAll(REF)) if (isImage(decodeURIComponent(m[1]))) out.add(m[1]);
	return [...out];
}

/** 첨부 경로마다 들일 assets 이름 — 붙인 때 앞머리를 뗀 원래 이름. 이미 있는 이름(taken)과 겹치면 「이름-2.png」처럼 번호를 붙인다 */
export function assetNames(rels: string[], taken: (name: string) => boolean): Map<string, string> {
	const out = new Map<string, string>();
	const used = new Set<string>();
	for (const rel of rels) {
		const orig = attachName(decodeURIComponent(rel)).replace(/[\\/:*?"<>|]+/g, "_") || "image.png";
		const dot = orig.lastIndexOf(".");
		const [stem, ext] = dot > 0 ? [orig.slice(0, dot), orig.slice(dot)] : [orig, ""];
		let name = orig;
		for (let k = 2; used.has(name.toLowerCase()) || taken(name); k++) name = `${stem}-${k}${ext}`;
		used.add(name.toLowerCase());
		out.set(rel, name);
	}
	return out;
}

/** 쪽 글의 첨부 경로를 들인 assets 경로로 바꾼다. 쪽 파일은 slides/ 안이라 늘 ../assets/ 다 */
export function rewriteRefs(html: string, names: Map<string, string>): string {
	return html.replace(REF, (all, rel: string) => {
		const name = names.get(rel);
		return name ? `../assets/${encodeURI(name)}` : all;
	});
}

/** 사본의 쪽들에서 첨부 사진을 찾아 assets/ 로 복사하고 경로를 바꾼다. 들인 assets 이름들을 돌려준다.
 *  같은 사진은 한 번만 복사하고, 이미 assets 에 같은 이름이 있으면(전에 들인 사진 · 템플릿 그림) 덮지 않고 번호를 붙인다 */
export async function adoptAttached(dir: string, deck: Deck): Promise<string[]> {
	const texts = new Map<string, string>();
	const rels = new Set<string>();
	for (const ref of deck.slides) {
		let src: string;
		try { src = await api.readText(dir, ref.file); } catch { continue; }
		if (!src.includes(".claudeppt/attach/")) continue;
		const found = attachedRefs(src);
		if (!found.length) continue;
		texts.set(ref.file, src);
		for (const r of found) rels.add(r);
	}
	if (!rels.size) return [];
	// 사본에 실제로 있는 첨부만 — 없는 경로(Claude 가 잘못 적은 것)는 그대로 두어 깨진 그림으로 드러나게 한다
	const have: string[] = [];
	for (const r of rels) if (await api.exists(dir, decodeURIComponent(r)).catch(() => false)) have.push(r);
	if (!have.length) return [];
	// 이미 assets 에 있는 이름은 덮지 않는다 — 전에 들인 사진 · 템플릿 그림. Windows 파일 이름은 대소문자를 가리지 않는다
	const exist = new Set((await api.list(dir, "assets").catch(() => [])).map(([n]) => n.toLowerCase()));
	const names = assetNames(have, (n) => exist.has(n.toLowerCase()));
	for (const [rel, name] of names) await api.absCopyIn(join(dir, decodeURIComponent(rel)), dir, `assets/${name}`);
	for (const [file, src] of texts) {
		const next = rewriteRefs(src, names);
		if (next !== src) await api.writeText(dir, file, next);
	}
	return [...names.values()];
}
