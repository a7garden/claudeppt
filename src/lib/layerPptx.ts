// 마스터 · 레이아웃 층 → PPTX 슬라이드 마스터 · 레이아웃 도형 (2026.12.02).
//
// 목차
//   layoutTitles   프레젠테이션 파일인 레이아웃 → pptxgenjs defineSlideMaster 이름 (PowerPoint 레이아웃 이름이 된다). 겹치지 않게 번호를 붙인다
//   putLayerShapes 층 PPTX(틀 파일을 쪽처럼 내보낸 것)의 쪽 도형을 slideMaster1 · slideLayoutN 의 spTree 로 옮긴다 — 그림 관계 · 미디어 파일도 함께
//   hideMasterSp   「배경 그래픽 숨기기」 쪽 — <p:sld showMasterSp="0">
//
// 왜 틀 파일을 쪽처럼 한 번 더 내보내는가: 쪽 도형을 만드는 길(글 조각 · 채우기 · 그림 서식 · 묶기)을 그대로 쓰려고. 그 결과의 도형 XML 을
// 마스터 · 레이아웃으로 옮기면 PowerPoint 에서 「슬라이드 마스터 보기」로 고치는 같은 도형이 된다. 쪽에는 층을 떼고 뽑았으니(rt.js withoutLayer) 겹치지 않는다.
// 차트 · 비디오 · 오디오는 마스터로 옮기지 않는다(관계가 쪽 전용이다) — 층에 그런 것을 둘 일은 드물다.
import type JSZip from "jszip";
import type { Deck } from "./deck";
import { layoutLabel, layoutList } from "./layouts";

/** 프레젠테이션 파일인 레이아웃 id → 레이아웃 이름 (pptxgenjs 는 이름을 XML 속성에 그대로 쓴다 — 꺾쇠 · 따옴표 · & 를 뺀다) */
export function layoutTitles(deck: Deck, builtIn: (id: string) => string): Map<string, string> {
	const out = new Map<string, string>(), used = new Set<string>();
	for (const l of layoutList(deck)) {
		if (!l.file) continue;
		const base = layoutLabel(l, builtIn).replace(/[<>&"']/g, " ").trim() || l.id;
		let name = base, k = 2;
		while (used.has(name)) name = `${base} ${k++}`;
		used.add(name);
		out.set(l.id, name);
	}
	return out;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 쪽 XML 의 도형 부분 — spTree 의 머리(nvGrpSpPr · grpSpPr) 뒤부터 끝까지 */
export function shapesOf(slideXml: string): string {
	const head = /<\/p:grpSpPr>|<p:grpSpPr\s*\/>/.exec(slideXml), b = slideXml.lastIndexOf("</p:spTree>");
	if (!head || b < head.index) return "";
	return slideXml.slice(head.index + head[0].length, b)
		// 차트 · 미디어는 쪽 전용 관계를 쓴다 — 옮기지 않는다
		.replace(/<p:graphicFrame>(?:(?!<\/p:graphicFrame>)[\s\S])*?<c:chart\b[\s\S]*?<\/p:graphicFrame>/g, "")
		.replace(/<p:pic>(?:(?!<\/p:pic>)[\s\S])*?<a:(?:videoFile|audioFile)\b[\s\S]*?<\/p:pic>/g, "");
}

/** 도형 XML 을 받는 쪽(마스터 · 레이아웃) spTree 끝에 넣는다. 도형 번호(cNvPr id)는 받는 쪽의 가장 큰 번호 다음부터 다시 매기고, 관계 id 는 relMap 으로 바꾼다 */
export function putShapes(targetXml: string, shapes: string, relMap: Map<string, string>): string {
	if (!shapes.trim()) return targetXml;
	let id = Math.max(1, ...[...targetXml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => +m[1]));
	let out = shapes.replace(/(<p:cNvPr id=")(\d+)(")/g, (_, a: string, _n: string, c: string) => `${a}${++id}${c}`);
	out = out.replace(/\b(r:embed|r:link|r:id|r:pict)="([^"]+)"/g, (m, k: string, v: string) => (relMap.has(v) ? `${k}="${relMap.get(v)}"` : m));
	const at = targetXml.lastIndexOf("</p:spTree>");
	return at < 0 ? targetXml : targetXml.slice(0, at) + out + targetXml.slice(at);
}

/** 층 PPTX 의 n 번째 쪽 도형을 main 의 part(마스터 · 레이아웃 XML 경로)로 옮긴다 — 그림 관계와 미디어 파일을 함께 옮긴다 */
export async function putLayerShapes(main: JSZip, layer: JSZip, n: number, part: string, tag: string): Promise<boolean> {
	const sx = layer.file(`ppt/slides/slide${n}.xml`), tx = main.file(part);
	if (!sx || !tx) return false;
	const shapes = shapesOf(await sx.async("string"));
	if (!shapes.trim()) return false;
	const relsPath = part.replace(/([^/]+)$/, "_rels/$1.rels");
	const srcRels = (await layer.file(`ppt/slides/_rels/slide${n}.xml.rels`)?.async("string")) ?? "";
	let rels = (await main.file(relsPath)?.async("string")) ?? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
	let ct = (await main.file("[Content_Types].xml")!.async("string"));
	const layerCt = (await layer.file("[Content_Types].xml")?.async("string")) ?? "";
	const relMap = new Map<string, string>();
	let k = 0;
	for (const m of srcRels.matchAll(/<Relationship\b([^>]*)\/>/g)) {
		const attr = (a: string) => new RegExp(`\\b${a}="([^"]*)"`).exec(m[1])?.[1] ?? "";
		const id = attr("Id"), type = attr("Type"), target = attr("Target"), mode = attr("TargetMode");
		if (!new RegExp(`\\b(r:embed|r:link|r:id|r:pict)="${esc(id)}"`).test(shapes)) continue;
		const nid = `rIdCppt${tag}${++k}`;
		if (/\/image$/.test(type) && !mode) {
			// 그림 — 파일을 main 으로 옮긴다 (이름 앞에 층 표시를 달아 쪽 그림과 겹치지 않게)
			const from = new URL(target, "http://x/ppt/slides/").pathname.slice(1);
			const name = from.split("/").pop()!, to = `ppt/media/layer${tag}-${name}`;
			const bytes = await layer.file(from)?.async("uint8array");
			if (!bytes) continue;
			main.file(to, bytes, { compression: "STORE" });
			const ext = name.split(".").pop()!.toLowerCase();
			if (!new RegExp(`Extension="${esc(ext)}"`, "i").test(ct)) {
				const def = new RegExp(`<Default Extension="${esc(ext)}"[^>]*/>`, "i").exec(layerCt)?.[0];
				if (def) ct = ct.replace("<Default ", `${def}<Default `);
			}
			rels = rels.replace("</Relationships>", `<Relationship Id="${nid}" Type="${type}" Target="../media/layer${tag}-${name}"/></Relationships>`);
		} else if (mode === "External") {
			rels = rels.replace("</Relationships>", `<Relationship Id="${nid}" Type="${type}" Target="${target}" TargetMode="External"/></Relationships>`);
		} else continue;
		relMap.set(id, nid);
	}
	// 옮기지 못한 관계를 가리키는 도형 링크는 걷는다 (쪽 이동 · 차트) — 남겨 두면 PowerPoint 가 파일을 고치자고 한다
	const clean = shapes.replace(/<a:hlinkClick\b[^>]*r:id="([^"]+)"[^>]*\/>/g, (m, v: string) => (relMap.has(v) ? m : ""));
	main.file(part, putShapes(await tx.async("string"), clean, relMap));
	main.file(relsPath, rels);
	main.file("[Content_Types].xml", ct);
	return true;
}

/** 레이아웃 이름 → 그 레이아웃 XML 경로 (pptxgenjs 는 <p:cSld name="이름"> 으로 쓴다) */
export async function layoutPart(main: JSZip, name: string): Promise<string | null> {
	for (const f of Object.keys(main.files).filter((n) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n))) {
		if ((await main.file(f)!.async("string")).includes(`<p:cSld name="${name}">`)) return f;
	}
	return null;
}

/** 「배경 그래픽 숨기기」 — 마스터 · 레이아웃 도형을 이 쪽에 그리지 않는다 */
export const hideMasterSp = (slideXml: string) => (/<p:sld\b[^>]*\bshowMasterSp=/.test(slideXml) ? slideXml : slideXml.replace(/<p:sld\b/, `<p:sld showMasterSp="0"`));
