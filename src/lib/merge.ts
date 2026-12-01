// 도형 병합 — PowerPoint 「도형 서식 › 도형 삽입 › 도형 병합」 (2026.12.01).
// 슬라이드 창(rt.js mergeReq)이 고른 도형마다 꼭짓점 고리(쪽 px)를 주면, 여기서 다각형 불 연산을 하고 결과 조각을 돌려준다(rt.js mergeApply).
// 계산은 polygon-clipping(MIT)에 맡긴다 — 슬라이드 런타임은 묶지 않은 맨 스크립트라 라이브러리를 쓸 수 없어 앱에서 한다.
//
// 목차
//   MergeOp      통합(union) · 결합(combine, 겹친 곳을 뺀 합) · 조각(fragment, 겹침으로 나뉜 조각마다 도형) · 교차(intersect) · 빼기(subtract, 첫째에서 나머지를)
//   ringsGeom    한 도형의 고리들 → 다각형. 고리끼리 짝홀(even-odd)로 합친다 — 화면의 clip-path(evenodd) · PowerPoint 채우기와 같은 규칙
//   mergeShapes  도형들 → 결과 도형(여럿일 수 있다)
//   toPiece      결과 하나 → 감싼 네모(쪽 px) · 0~1 로 맞춘 고리 글(data-path). 「x,y x,y …;다음 고리」
//   parseRings   data-path 글 → 고리 (시험 · 내보내기가 함께 쓴다)
import { difference, intersection, type MultiPolygon, type Ring, union, xor } from "polygon-clipping";

export type MergeOp = "union" | "combine" | "fragment" | "intersect" | "subtract";
export const MERGE_OPS: MergeOp[] = ["union", "combine", "fragment", "intersect", "subtract"];

/** 넓이 (부호 없음) — 계산 찌꺼기로 생기는 아주 작은 조각을 거른다 */
const area = (r: Ring) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);
const mpArea = (mp: MultiPolygon) => mp.reduce((s, poly) => s + area(poly[0]) - poly.slice(1).reduce((h, r) => h + area(r), 0), 0);

/** 한 도형의 고리들 → 다각형 (짝홀 규칙) */
export function ringsGeom(rings: Ring[]): MultiPolygon {
	const ok = rings.filter((r) => r.length >= 3);
	if (!ok.length) return [];
	return ok.slice(1).reduce<MultiPolygon>((acc, r) => xor(acc, [[r]]), [[ok[0]]]);
}

/** 도형들(첫째가 처음 고른 것) → 결과 도형들. 조각은 겹침으로 나뉜 자리마다 하나씩, 나머지는 하나. 넓이 1px² 아래 조각은 버린다 */
export function mergeShapes(op: MergeOp, shapes: Ring[][]): MultiPolygon[] {
	const gs = shapes.map(ringsGeom).filter((g) => g.length);
	if (gs.length < 2) return [];
	const [a, ...rest] = gs;
	let out: MultiPolygon[];
	if (op === "union") out = [union(a, ...rest)];
	else if (op === "intersect") out = [intersection(a, ...rest)];
	else if (op === "combine") out = [xor(a, ...rest)];
	else if (op === "subtract") out = [difference(a, ...rest)];
	else {
		// 조각 — 지금까지의 조각마다 새 도형과 겹친 곳 · 안 겹친 곳으로 나누고, 새 도형의 남은 곳을 더한다
		let pieces: MultiPolygon[] = [a];
		let seen: MultiPolygon = a;
		for (const g of rest) {
			const next: MultiPolygon[] = [];
			for (const p of pieces) next.push(intersection(p, g), difference(p, g));
			next.push(difference(g, seen));
			seen = union(seen, g);
			pieces = next;
		}
		// 떨어진 덩어리는 따로 — PowerPoint 도 조각마다 도형 하나다
		out = pieces.flatMap((mp) => mp.map((poly) => [poly]));
	}
	return out.filter((mp) => mp.length && mpArea(mp) >= 1);
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** 결과 하나 → 쪽 위 자리(px) · 0~1 로 맞춘 고리 글. 고리는 바깥 · 구멍 가리지 않고 늘어놓는다 (짝홀 규칙으로 그린다) */
export function toPiece(mp: MultiPolygon): { x: number; y: number; w: number; h: number; d: string } {
	const pts = mp.flat(2);
	const x = Math.min(...pts.map((p) => p[0])), y = Math.min(...pts.map((p) => p[1]));
	const w = Math.max(1, Math.max(...pts.map((p) => p[0])) - x), h = Math.max(1, Math.max(...pts.map((p) => p[1])) - y);
	// polygon-clipping 은 고리 끝에 첫 점을 한 번 더 둔다 — 닫기는 그리는 쪽이 하므로 뺀다
	const rings = mp.flat().map((r) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r));
	const d = rings.map((r) => r.map(([px, py]) => `${r4((px - x) / w)},${r4((py - y) / h)}`).join(" ")).join(";");
	return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, d };
}

/** data-path 글 → 고리 (0~1). 깨진 고리(점 셋 아래 · 숫자 아님)는 뺀다 */
export function parseRings(d: string): Ring[] {
	return (d || "").split(";").map((r) => r.trim().split(/\s+/).map((p) => p.split(",").map(Number) as [number, number]))
		.filter((r) => r.length >= 3 && r.every((p) => p.length === 2 && p.every(Number.isFinite)));
}
