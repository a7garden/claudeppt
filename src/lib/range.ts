// 점검 범위 글 — 「3-8, 11」 꼴을 슬라이드 번호로 읽고, 번호를 다시 그 꼴로 쓴다 (점검 시작 화면 · 결과 머리)
/** 범위 글 — 「3-8, 11」 꼴. 1~max 밖이거나 읽을 수 없으면 null. PowerPoint 인쇄의 「슬라이드 지정」과 같은 꼴 */
export function parseRange(text: string, max: number): number[] | null {
	const out = new Set<number>();
	// 「3 - 8」처럼 범위 기호 둘레를 띄워 적어도 한 덩이로 읽는다
	const parts = text.replace(/\s*([-~–])\s*/g, "$1").split(/[,，\s]+/).filter(Boolean);
	if (!parts.length) return null;
	for (const p of parts) {
		const m = p.match(/^(\d+)(?:[-~–](\d+))?$/);
		if (!m) return null;
		const a = +m[1], b = m[2] ? +m[2] : a;
		if (a < 1 || b > max || a > b) return null;
		for (let n = a; n <= b; n++) out.add(n);
	}
	return [...out].sort((x, y) => x - y);
}
/** 번호들을 범위 글로 — [3,4,5,6,11] → 「3-6, 11」 */
export function rangeText(nos: number[]) {
	const s = [...nos].sort((a, b) => a - b);
	const out: string[] = [];
	for (let i = 0; i < s.length; ) {
		let j = i;
		while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
		out.push(j > i ? `${s[i]}-${s[j]}` : String(s[i]));
		i = j + 1;
	}
	return out.join(", ");
}
