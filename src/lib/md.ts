// 대화 답의 마크다운을 블록 · 인라인 나무로 푼다 (그리기는 components/Markdown.tsx).
// 2026.12.01 : 답을 글자 그대로(pre-wrap) 보여서 **굵게** · 목록 · 표 · 코드가 기호째 보였다.
//              HTML 문자열을 만들지 않고 나무만 돌려준다. React 요소로 그리면 답 속 <script> · onerror 같은 것이 글자로만 보인다.
// 업무 목차
//   parseMd      블록. 제목 · 문단 · 목록(중첩 · 할 일) · 인용 · 코드 울타리 · 가로줄 · 표
//   parseInline  인라인. `코드` · **굵게** · *기울임* · ~~취소선~~ · [링크](url) · 맨 주소 · 줄바꿈
//   safeHref     링크로 열어도 되는 주소만 (http · https · mailto)
//
// CommonMark 를 다 따르지 않는다. 두 곳은 일부러 다르다.
//   · 문단 안 줄바꿈은 그대로 줄을 바꾼다. 대화 답은 한 줄씩 끊어 쓰는 일이 많고, 이어 붙이면 문장이 뭉친다.
//   · 강조를 닫는 기호 뒤에 글자가 붙어도 닫는다. 「**결과(A)**는」 이 CommonMark 로는 굵어지지 않는다(한국어 조사 문제).
// 글이 흐르는 동안(덜 쓴 답)에도 깨지지 않아야 한다. 닫히지 않은 울타리는 끝까지 코드, 닫히지 않은 ** 는 글자 그대로.

export type Inline =
	| { t: "text"; v: string }
	| { t: "code"; v: string }
	| { t: "br" }
	| { t: "strong" | "em" | "del"; c: Inline[] }
	| { t: "link"; href: string; c: Inline[] };

export type Align = "" | "left" | "center" | "right";

export type Block =
	| { t: "h"; level: number; text: string }
	| { t: "p"; text: string }
	| { t: "code"; lang: string; text: string }
	| { t: "quote"; c: Block[] }
	| { t: "list"; ordered: boolean; start: number; items: { task: boolean | null; c: Block[] }[] }
	| { t: "hr" }
	| { t: "table"; align: Align[]; head: string[]; rows: string[][] };

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>[ ]?/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const TABLE_SEP = /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/;

const blank = (l: string) => !l.trim();
const lead = (l: string) => l.length - l.trimStart().length;

/** 표 머리 줄. 다음 줄이 구분선(--- | :---:)이고 칸 수가 같아야 표다. 「a | b」 같은 평문을 표로 읽지 않게 */
function tableAt(lines: string[], i: number) {
	const head = lines[i], sep = lines[i + 1];
	if (sep == null || !head.includes("|") || !sep.includes("-") || !TABLE_SEP.test(sep)) return false;
	return cells(head).length === cells(sep).length;
}

/** 표 한 줄을 칸으로. 양 끝 | 는 떼고, \| 와 `코드` 안의 | 는 칸 나눔이 아니다 */
function cells(row: string): string[] {
	let s = row.trim();
	if (s.startsWith("|")) s = s.slice(1);
	if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
	const out: string[] = [];
	let cur = "", code = false;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (c === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
		if (c === "`") code = !code;
		if (c === "|" && !code) { out.push(cur.trim()); cur = ""; continue; }
		cur += c;
	}
	out.push(cur.trim());
	return out;
}

/** 이 줄이 문단을 끊고 새 블록을 여는가. 문단은 빈 줄이나 이런 줄에서 끝난다 */
function opens(lines: string[], i: number) {
	const l = lines[i];
	return FENCE.test(l) || HEADING.test(l) || HR.test(l) || QUOTE.test(l) || ITEM.test(l) && !!ITEM.exec(l)![3] || tableAt(lines, i);
}

export function parseMd(src: string): Block[] {
	// 탭 들여쓰기는 네 칸으로. 목록 중첩을 칸 수로 가른다
	const lines = src.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/^\t+/, (m) => "    ".repeat(m.length)));
	return blocks(lines);
}

function blocks(lines: string[]): Block[] {
	const out: Block[] = [];
	let i = 0;
	while (i < lines.length) {
		const l = lines[i];
		if (blank(l)) { i++; continue; }

		const f = FENCE.exec(l);
		if (f) {
			const mark = f[1], body: string[] = [];
			i++;
			// 닫는 울타리는 같은 기호 · 같거나 더 긴 줄. 없으면(아직 쓰는 중) 끝까지 코드
			while (i < lines.length && !new RegExp(`^ {0,3}${mark[0] === "`" ? "`" : "~"}{${mark.length},}\\s*$`).test(lines[i])) body.push(lines[i++]);
			i++;
			out.push({ t: "code", lang: f[2], text: body.join("\n") });
			continue;
		}

		const h = HEADING.exec(l);
		if (h) { out.push({ t: "h", level: h[1].length, text: h[2] }); i++; continue; }

		if (HR.test(l)) { out.push({ t: "hr" }); i++; continue; }

		if (QUOTE.test(l)) {
			const body: string[] = [];
			while (i < lines.length && !blank(lines[i]) && (QUOTE.test(lines[i]) || !opens(lines, i))) body.push(lines[i++].replace(QUOTE, ""));
			out.push({ t: "quote", c: blocks(body) });
			continue;
		}

		const m = ITEM.exec(l);
		if (m && m[3] != null) { i = list(lines, i, out); continue; }

		if (tableAt(lines, i)) {
			const head = cells(l);
			const align = cells(lines[i + 1]).map((c): Align => c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : "");
			const rows: string[][] = [];
			i += 2;
			while (i < lines.length && !blank(lines[i]) && lines[i].includes("|")) {
				const r = cells(lines[i++]);
				rows.push(head.map((_, k) => r[k] ?? ""));
			}
			out.push({ t: "table", align, head, rows });
			continue;
		}

		const para: string[] = [l.trim()];
		i++;
		while (i < lines.length && !blank(lines[i]) && !opens(lines, i)) para.push(lines[i++].trim());
		out.push({ t: "p", text: para.join("\n") });
	}
	return out;
}

/** 목록 하나를 읽어 out 에 넣고 다음 줄 번호를 돌려준다. 항목 몸은 들여쓴 만큼 떼어 다시 블록으로 읽는다(중첩 목록 · 코드) */
function list(lines: string[], i: number, out: Block[]) {
	const first = ITEM.exec(lines[i])!;
	const indent = first[1].length;
	const ordered = /\d/.test(first[2]);
	const items: { task: boolean | null; c: Block[] }[] = [];
	while (i < lines.length) {
		const m = ITEM.exec(lines[i]);
		if (!m || m[3] == null || m[1].length !== indent || /\d/.test(m[2]) !== ordered) break;
		const inner = indent + m[2].length + 1;
		const body = [m[3]];
		i++;
		while (i < lines.length) {
			const l = lines[i];
			if (blank(l)) {
				let j = i;
				while (j < lines.length && blank(lines[j])) j++;
				// 빈 줄 뒤가 더 들여쓴 줄이면 이 항목이 이어진다. 같은 들여쓰기의 다음 항목이면 바깥 고리가 받는다
				if (j < lines.length && lead(lines[j]) > indent && !(ITEM.test(lines[j]) && lead(lines[j]) === indent)) { body.push(...lines.slice(i, j).map(() => "")); i = j; continue; }
				break;
			}
			const n = lead(l);
			if (n > indent) { body.push(l.slice(Math.min(n, inner))); i++; continue; }
			if (opens(lines, i)) break;
			// 들여쓰지 않은 이음 줄. 앞 줄 문단에 붙는다
			body.push(l.trim());
			i++;
		}
		let task: boolean | null = null;
		const tk = /^\[([ xX])\][ \t]+/.exec(body[0]);
		if (tk) { task = tk[1] !== " "; body[0] = body[0].slice(tk[0].length); }
		items.push({ task, c: blocks(body) });
		// 항목 사이 빈 줄
		let j = i;
		while (j < lines.length && blank(lines[j])) j++;
		const next = j < lines.length ? ITEM.exec(lines[j]) : null;
		if (j > i && next && next[1].length === indent && /\d/.test(next[2]) === ordered) i = j;
	}
	out.push({ t: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, items });
	return i;
}

const WORD = /[\p{L}\p{N}]/u;
const ESC = /[\\`*_{}[\]()#+\-.!|~>]/;
// 맨 주소 끝에 붙은 문장 부호 · 닫는 괄호는 주소가 아니다
const URL_RE = /^https?:\/\/[^\s<>]*[^\s<>.,;:!?'"`)\]}」』>]/;

export function parseInline(s: string): Inline[] {
	const out: Inline[] = [];
	let buf = "";
	const flush = () => { if (buf) { out.push({ t: "text", v: buf }); buf = ""; } };
	let i = 0;
	while (i < s.length) {
		const c = s[i];
		if (c === "\\" && i + 1 < s.length && ESC.test(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
		if (c === "\n") { flush(); out.push({ t: "br" }); i++; continue; }

		if (c === "`") {
			let n = 1;
			while (s[i + n] === "`") n++;
			const ticks = "`".repeat(n);
			const end = s.indexOf(ticks, i + n);
			if (end < 0) { buf += ticks; i += n; continue; }
			let v = s.slice(i + n, end).replace(/\n/g, " ");
			if (/^ .*[^ ].* $/.test(v)) v = v.slice(1, -1);
			flush(); out.push({ t: "code", v }); i = end + n; continue;
		}

		if (c === "[") {
			const m = /^\[((?:[^[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*<?([^\s<>()]*(?:\([^\s()]*\)[^\s<>()]*)*)>?(?:\s+"[^"]*")?\s*\)/.exec(s.slice(i));
			if (m) {
				flush();
				const href = safeHref(m[2]);
				const label = parseInline(m[1]);
				if (href) out.push({ t: "link", href, c: label.length ? label : [{ t: "text", v: m[2] }] });
				else out.push(...label);
				i += m[0].length; continue;
			}
		}

		if (c === "h" && (i === 0 || !/[\w/]/.test(s[i - 1]))) {
			const m = URL_RE.exec(s.slice(i));
			if (m) { flush(); out.push({ t: "link", href: m[0], c: [{ t: "text", v: m[0] }] }); i += m[0].length; continue; }
		}

		if (c === "*" || c === "_" || c === "~") {
			let n = 1;
			while (s[i + n] === c) n++;
			const prev = s[i - 1] ?? " ", next = s[i + n] ?? " ";
			// 여는 기호 뒤는 빈칸이 아니어야 한다. _ 가 낱말 안에 끼면(snake_case · 파일_이름) 글자다. 2*3*4 같은 셈도 글자다
			const opener = n <= 3 && !/\s/.test(next) && !(c === "_" && WORD.test(prev)) && !(/\d/.test(prev) && /\d/.test(next)) && (c !== "~" || n === 2);
			const end = opener ? closeAt(s, i + n, c, n) : -1;
			if (end > 0) {
				flush();
				const inner = parseInline(s.slice(i + n, end));
				out.push(c === "~" ? { t: "del", c: inner } : n === 1 ? { t: "em", c: inner } : n === 2 ? { t: "strong", c: inner } : { t: "strong", c: [{ t: "em", c: inner }] });
				i = end + n; continue;
			}
			buf += c.repeat(n); i += n; continue;
		}

		buf += c;
		i++;
	}
	flush();
	return out;
}

/** 여는 기호와 같은 길이의 닫는 기호 자리. 앞이 빈칸이 아니어야 닫는다. 길이가 다른 묶음(** 안의 *)은 건너뛴다.
 *  `코드` 안의 기호는 닫는 기호가 아니다 */
function closeAt(s: string, from: number, c: string, n: number) {
	let i = from;
	while (i < s.length) {
		if (s[i] === "\\") { i += 2; continue; }
		if (s[i] === "`") { const e = s.indexOf("`", i + 1); if (e > 0) { i = e + 1; continue; } }
		if (s[i] === c) {
			let k = 1;
			while (s[i + k] === c) k++;
			const after = s[i + k] ?? " ";
			if (k === n && i > from && !/\s/.test(s[i - 1]) && !(c === "_" && WORD.test(after))) return i;
			i += k; continue;
		}
		i++;
	}
	return -1;
}

/** 링크로 열어도 되는 주소만 돌려준다. javascript: · file: · data: 는 글자로 남긴다 */
export function safeHref(href: string) {
	const h = href.trim();
	return /^(https?:\/\/|mailto:)/i.test(h) ? h : "";
}
