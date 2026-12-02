// 글꼴 바꾸기 — 프레젠테이션에서 쓰는 글꼴 하나를 다른 글꼴로 (PowerPoint 「홈 › 편집 › 바꾸기 › 글꼴 바꾸기」 · 2026.12.01).
//
// 목차
//   fontsIn      글(theme.css · 쪽 HTML)의 글꼴 선언에서 글꼴 이름 → 나온 수
//   replaceFont  글꼴 선언 안의 그 이름만 새 이름으로 — 글 속의 같은 낱말(본문에 「Pretendard」라고 쓴 것)은 건드리지 않는다
//
// 보는 선언: font-family · font(줄임) · 이름에 font 가 든 CSS 변수(--font · --head-font …). 쪽 HTML 의 style 속성 · <style> 안 모두.
// 따옴표는 원래 꼴을 따르고, 새로 따옴표가 필요하면(이름에 빈칸) 작은따옴표를 쓴다 — style="…" 속성 안에서도 깨지지 않는다

// 값: 따옴표 글("…" '…')은 한 덩이, &quot; 는 한 글자 — 쪽 HTML 의 style 속성 안에서 &quot; 의 ; 를 선언 끝으로, 속성 끝의 " 를 값으로 읽지 않게
const DECL = /((?:^|[\s;{"'])(?:font-family|font|--[\w-]*font[\w-]*)\s*:\s*)((?:&quot;|&#39;|"[^"<>;]*"|'[^'<>;]*'|[^;{}<>"'])*)/gi;
const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "emoji", "math", "inherit", "initial", "unset", "revert", "-apple-system", "blinkmacsystemfont"]);
/** font 줄임에서 글꼴 목록이 시작하는 자리 — 글자 크기(16px · 1.2em · 120%, 줄 높이 /1.4 포함) 다음 */
const SIZE = /(?:^|\s)[\d.]+(?:px|pt|em|rem|%|vw|vh|ch|ex)(?:\/[\w.%-]+)?\s+/i;

/** 선언 값에서 글꼴 목록 자리 — [시작, 끝]. 글꼴 목록이 없으면 null */
function familyPart(prop: string, value: string): [number, number] | null {
	if (/font\s*:\s*$/i.test(prop) && !/--/.test(prop)) {
		const m = SIZE.exec(value);
		if (!m) return null;
		return [m.index + m[0].length, value.length];
	}
	return [0, value.length];
}
/** 목록 한 칸의 이름 — 따옴표(" ' &quot;)를 걷는다 */
const nameOf = (item: string) => item.trim().replace(/^(&quot;|"|')(.*)\1$/, "$2").trim();

function eachFamily(text: string, fn: (name: string) => void) {
	for (const m of text.matchAll(DECL)) {
		const part = familyPart(m[1], m[2]);
		if (!part) continue;
		for (const item of m[2].slice(part[0], part[1]).split(",")) {
			const n = nameOf(item.replace(/!important/i, ""));
			if (!n || /^var\(/i.test(n) || GENERIC.has(n.toLowerCase()) || /[(){}]/.test(n)) continue;
			fn(n);
		}
	}
}

/** 글꼴 이름 → 나온 수 (대소문자 다른 같은 이름은 처음 꼴로 모은다) */
export function fontsIn(texts: string[]): Map<string, number> {
	const out = new Map<string, number>(), seen = new Map<string, string>();
	for (const t of texts) eachFamily(t, (n) => {
		const k = n.toLowerCase();
		const key = seen.get(k) ?? (seen.set(k, n), n);
		out.set(key, (out.get(key) ?? 0) + 1);
	});
	return out;
}

/** 글꼴 선언 안의 from 을 to 로. 바뀐 곳이 없으면 같은 글 */
export function replaceFont(text: string, from: string, to: string): string {
	const want = from.trim().toLowerCase();
	const quoteNew = (q: string) => (q ? q + to + q : /[^\w-]/.test(to) ? `'${to}'` : to);
	return text.replace(DECL, (all, prop: string, value: string) => {
		const part = familyPart(prop, value);
		if (!part) return all;
		const head = value.slice(0, part[0]), list = value.slice(part[0], part[1]);
		const items = list.split(",").map((item) => {
			const n = nameOf(item.replace(/!important/i, ""));
			if (n.toLowerCase() !== want) return item;
			const lead = /^\s*/.exec(item)![0], trail = /\s*(!important)?\s*$/i.exec(item)![0];
			const q = /^\s*(&quot;|"|')/.exec(item)?.[1] ?? "";
			return lead + quoteNew(q) + trail;
		});
		return prop + head + items.join(",");
	});
}
