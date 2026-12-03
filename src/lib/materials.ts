// 자료함의 자료 계산 — 화면 · 상점 없이 돌아 시험하기 쉽게 따로 둔다 (MaterialBox.tsx · attach.ts · 2026.12.02).
// 자료 = 첨부 폴더(.claudeppt/attach)의 파일 하나. 앱이 만든 그림(핀 표시 marks-* · 스케치 sketch-*)은 뺀다.
// PDF 와 그 「글자만」 짝(x.pdf 옆의 x.pdf.txt · attach.ts pdfAsText)은 한 자료로 본다. 지난 요청들(Turn.attach)에서 보낸 횟수 · 마지막 꼴을 센다.

export const ATTACH_DIR = ".claudeppt/attach";
const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase();
// 그림 종류 · 첨부 이름은 상점 없이 쓰는 곳(adopt.ts · prompt.ts)이 있어 여기 둔다. attach.ts 는 store 를 불러 그쪽에서 부르면 돌고 돈다 (2026.12.03)
export const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "bmp"];
export const isImage = (name: string) => IMAGE_EXT.includes(extOf(name)) || extOf(name) === "svg";
/** 첨부 경로 → 사람이 읽는 이름 (붙인 때 앞머리를 뗀다) */
export const attachName = (rel: string) => rel.split("/").pop()!.replace(/^(m[0-9a-f]{12}-)?[a-z0-9]{6,12}-/, "");
export const isPdf = (rel: string) => extOf(rel) === "pdf";
export const isPdfText = (rel: string) => /\.pdf\.txt$/i.test(rel);
/** 자료 하나의 이름 — 글자만 짝이면 그 PDF */
export const materialOf = (rel: string) => (isPdfText(rel) ? rel.slice(0, -4) : rel);
/** 앱이 요청에 붙이는 그림 — 사람이 넣은 자료가 아니다 */
const appMade = (name: string) => /^(marks|sketch)-/.test(name);

/** key 자료 이름 · last 다시 붙일 꼴(마지막에 보낸 꼴, 보낸 적 없으면 원본) · n 보낸 횟수 · at 마지막에 보낸 때(없으면 넣은 때) · size 바이트 */
export interface Material { key: string; last: string; n: number; at: number; size: number }

/** 첨부 폴더의 파일(fs_list: 이름 · 크기 · 고친 때)과 지난 요청들로 자료 목록을 짓는다 — 최근 것이 위 */
export function materialsOf(files: [string, number, number][], turns: { at: number; attach?: string[] }[]): Material[] {
	const rel = (name: string) => `${ATTACH_DIR}/${name}`;
	const have = new Set(files.map(([n]) => rel(n)));
	const m = new Map<string, Material>();
	for (const [name, size, at] of files) {
		if (appMade(name)) continue;
		const r = rel(name);
		// 글자만 짝은 그 PDF 가 있으면 PDF 쪽에 묶는다
		if (isPdfText(r) && have.has(materialOf(r))) continue;
		m.set(r, { key: r, last: r, n: 0, at, size });
	}
	// 이른 요청부터 — 늦은 요청의 꼴 · 때가 남는다
	for (const turn of [...turns].sort((a, b) => a.at - b.at)) for (const r of turn.attach ?? []) {
		const x = m.get(materialOf(r)) ?? m.get(r);
		if (!x) continue;
		x.n++;
		if (have.has(r)) x.last = r;
		x.at = turn.at;
	}
	return [...m.values()].sort((a, b) => b.at - a.at);
}
