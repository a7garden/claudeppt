// 수식 — 「삽입 › 기호 › 수식」 (2026.12.01). 한 줄 식(LaTeX 의 작은 부분)을 읽어 나무 하나로 만들고,
// 그 나무에서 쪽에 쓸 MathML(WebView2 가 그린다 · 스크립트 없음)과 PPTX 에 쓸 OMML(PowerPoint 수식)을 함께 낸다.
// 둘을 한 나무에서 내야 쪽과 PowerPoint 가 같은 식을 보인다 — MathML 을 다시 읽어 OMML 로 옮기면 어긋날 자리가 는다.
// 큰 수식 라이브러리(temml 등)는 MathML 만 내고 OMML 은 없어서 쓰지 않았다.
//
// 목차
//   parse        식 → 나무. 모르는 명령은 글자 그대로 둔다 (식이 깨져도 쪽은 그린다)
//   toMathML     나무 → <math>
//   toOMML       나무 → <m:oMath> (글자 크기 · 색은 a:rPr 로)
//   SYMBOLS · TEMPLATES   편집 상자의 기호 판 · 틀 단추
//
// 읽는 것: 글자 · 숫자 · 연산자 · { } 묶음 · ^ _ (위 · 아래 첨자) · \frac{}{} · \sqrt[n]{} · \int \sum \prod (첨자 · 그 뒤 몸통)
//          · \left( … \right) · \begin{matrix|pmatrix|bmatrix|vmatrix} … & … \\ … \end{…} · \text{} · \sin 같은 함수 · 그리스 글자 · 기호

export type MNode =
	| { t: "row"; items: MNode[] }
	| { t: "id" | "num" | "op" | "text" | "fn"; v: string }
	| { t: "frac"; num: MNode; den: MNode }
	| { t: "script"; base: MNode; sub?: MNode; sup?: MNode }
	| { t: "sqrt"; body: MNode; index?: MNode }
	| { t: "nary"; op: string; sub?: MNode; sup?: MNode; body: MNode }
	| { t: "fence"; open: string; close: string; body: MNode }
	| { t: "mat"; open: string; close: string; rows: MNode[][] };

const GREEK: Record<string, string> = {
	alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
	lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
	Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};
const OPS: Record<string, string> = {
	times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", equiv: "≡", sim: "∼", propto: "∝",
	to: "→", rightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔", mapsto: "↦",
	in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", supset: "⊃", cup: "∪", cap: "∩", forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨",
	infty: "∞", partial: "∂", nabla: "∇", cdots: "⋯", ldots: "…", dots: "…", circ: "∘", degree: "°", angle: "∠", perp: "⊥", parallel: "∥",
	therefore: "∴", because: "∵", emptyset: "∅", prime: "′", ast: "∗", star: "⋆", oplus: "⊕", otimes: "⊗",
};
const NARY: Record<string, string> = { int: "∫", iint: "∬", iiint: "∭", oint: "∮", sum: "∑", prod: "∏", coprod: "∐", bigcup: "⋃", bigcap: "⋂" };
const FUNCS = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "exp", "lim", "max", "min", "sup", "inf", "det", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "gcd", "mod"]);
const MATS: Record<string, [string, string]> = { matrix: ["", ""], pmatrix: ["(", ")"], bmatrix: ["[", "]"], vmatrix: ["|", "|"], Bmatrix: ["{", "}"], cases: ["{", ""] };

/** at — 원문에서의 자리 (\text{} 안 빈칸을 원문에서 그대로 잘라 온다) */
type Tok = { k: "cmd" | "ch" | "num"; v: string; at: number };

function lex(src: string): Tok[] {
	const out: Tok[] = [];
	for (let i = 0; i < src.length;) {
		const c = src[i];
		if (/\s/.test(c)) { i++; continue; }
		if (c === "\\") {
			const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
			if (!m) { i++; continue; }
			out.push({ k: "cmd", v: m[1], at: i });
			i += m[0].length;
			continue;
		}
		const n = /^\d+(\.\d+)?/.exec(src.slice(i));
		if (n) { out.push({ k: "num", v: n[0], at: i }); i += n[0].length; continue; }
		const cp = String.fromCodePoint(src.codePointAt(i)!);
		out.push({ k: "ch", v: cp, at: i });
		i += cp.length;
	}
	return out;
}

const row = (items: MNode[]): MNode => (items.length === 1 ? items[0] : { t: "row", items });

/** 식 → 나무. 잘못 쓴 식(닫는 괄호가 없는 것 등)도 끝까지 읽어 할 수 있는 만큼 그린다 */
export function parse(src: string): MNode {
	const toks = lex(src);
	let p = 0;
	const peek = () => toks[p];
	const isCh = (v: string) => peek()?.k === "ch" && peek()!.v === v;
	const isCmd = (v: string) => peek()?.k === "cmd" && peek()!.v === v;

	/** stop 이 참인 낱말 앞까지의 줄 */
	const seq = (stop: () => boolean): MNode[] => {
		const items: MNode[] = [];
		while (p < toks.length && !stop()) {
			const a = postfix();
			if (!a) continue;
			// 적분 · 합 — 그 뒤 같은 줄 끝까지가 몸통이다 (OMML 의 m:e)
			if (a.t === "nary") { a.body = row(seq(stop)); items.push(a); break; }
			items.push(a);
		}
		return items;
	};
	/** { … } 또는 낱말 하나 */
	const arg = (): MNode => {
		if (isCh("{")) { p++; const r = row(seq(() => isCh("}"))); if (isCh("}")) p++; return r; }
		return atom() ?? { t: "row", items: [] };
	};
	/** 위 · 아래 첨자를 붙인다 */
	const postfix = (): MNode | null => {
		let a = atom();
		if (!a) return null;
		let sub: MNode | undefined, sup: MNode | undefined;
		while (isCh("^") || isCh("_")) {
			const up = isCh("^");
			p++;
			if (up) sup = arg(); else sub = arg();
		}
		if (!sub && !sup) return a;
		if (a.t === "nary") return { ...a, sub, sup };
		return { t: "script", base: a, sub, sup };
	};
	const atom = (): MNode | null => {
		const k = toks[p++];
		if (!k) return null;
		if (k.k === "num") return { t: "num", v: k.v };
		if (k.k === "ch") {
			if (k.v === "{") { const r = row(seq(() => isCh("}"))); if (isCh("}")) p++; return r; }
			if (k.v === "}" || k.v === "&") return null;
			if (/\p{L}/u.test(k.v)) return { t: "id", v: k.v };
			return { t: "op", v: k.v === "-" ? "−" : k.v === "*" ? "∗" : k.v === "'" ? "′" : k.v };
		}
		const c = k.v;
		if (c === "frac" || c === "dfrac" || c === "tfrac") { const num = arg(); return { t: "frac", num, den: arg() }; }
		if (c === "sqrt") {
			let index: MNode | undefined;
			if (isCh("[")) { p++; index = row(seq(() => isCh("]"))); if (isCh("]")) p++; }
			return { t: "sqrt", body: arg(), index };
		}
		if (NARY[c]) return { t: "nary", op: NARY[c], body: { t: "row", items: [] } };
		if (c === "text" || c === "mathrm" || c === "textrm") {
			if (!isCh("{")) return { t: "text", v: "" };
			const from = toks[p++].at + 1;
			// \text{} 안은 원문 그대로 — 글자 사이 빈칸을 낱말 읽기가 버리므로 원문에서 잘라 온다
			while (p < toks.length && !isCh("}")) p++;
			const v = src.slice(from, p < toks.length ? toks[p].at : src.length);
			if (isCh("}")) p++;
			return { t: "text", v };
		}
		if (c === "left") {
			const open = delim();
			const body = row(seq(() => isCmd("right")));
			let close = "";
			if (isCmd("right")) { p++; close = delim(); }
			return { t: "fence", open, close, body };
		}
		if (c === "begin") {
			const env = name();
			const rows: MNode[][] = [[]];
			let cell: MNode[] = [];
			while (p < toks.length && !isCmd("end")) {
				if (isCh("&")) { p++; rows[rows.length - 1].push(row(cell)); cell = []; continue; }
				if (isCmd("\\")) { p++; rows[rows.length - 1].push(row(cell)); cell = []; rows.push([]); continue; }
				const a = postfix();
				if (a) cell.push(a);
			}
			rows[rows.length - 1].push(row(cell));
			if (isCmd("end")) { p++; name(); }
			// 끝 줄의 \\ 가 남긴 빈 줄은 뺀다
			const last = rows[rows.length - 1];
			if (rows.length > 1 && last.length === 1 && last[0].t === "row" && !last[0].items.length) rows.pop();
			const [open, close] = MATS[env] ?? ["", ""];
			return { t: "mat", open, close, rows };
		}
		if (GREEK[c]) return { t: "id", v: GREEK[c] };
		if (OPS[c]) return { t: "op", v: OPS[c] };
		if (FUNCS.has(c)) return { t: "fn", v: c };
		if (c === "," || c === ";" || c === " " || c === "quad") return { t: "op", v: c === "quad" ? "\u2003" : "\u2009" };
		if (c === "{" || c === "}" || c === "%" || c === "$" || c === "#" || c === "_") return { t: "op", v: c };
		// 모르는 명령 — 이름을 그대로 보인다 (사라지면 무엇을 잘못 썼는지 모른다)
		return { t: "text", v: "\\" + c };
	};
	/** \left · \right 뒤 괄호 하나 (. 은 없음) */
	const delim = () => {
		const k = toks[p++];
		if (!k) return "";
		if (k.k === "cmd") return k.v === "{" ? "{" : k.v === "}" ? "}" : k.v === "|" ? "‖" : k.v === "langle" ? "⟨" : k.v === "rangle" ? "⟩" : "";
		return k.v === "." ? "" : k.v;
	};
	/** {이름} */
	const name = () => {
		if (!isCh("{")) return "";
		p++;
		let s = "";
		while (p < toks.length && !isCh("}")) s += toks[p++].v;
		if (isCh("}")) p++;
		return s;
	};
	return row(seq(() => false));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 나무 → <math>. display=block 이면 분수 · 합이 크게 선다 (수식 상자는 늘 한 줄 식이 아니라 따로 선 식이다) */
export function toMathML(n: MNode): string {
	const m = (x: MNode): string => {
		switch (x.t) {
			case "row": return `<mrow>${x.items.map(m).join("")}</mrow>`;
			case "id": return x.v.length === 1 ? `<mi>${esc(x.v)}</mi>` : `<mi mathvariant="normal">${esc(x.v)}</mi>`;
			case "num": return `<mn>${esc(x.v)}</mn>`;
			// 빈칸 명령(\, · \quad)은 mspace 로 — 글자 빈칸을 mo 로 두면 연산자 여백이 붙어 넓게 벌어진다.
			// 괄호는 여백 없이 — Chromium 이 식 가운데 괄호를 가운데 연산자로 보고 양쪽을 띄웠다 (2026.12.01 n(n+1) 이 n ( n+1 ) 로 보였다)
			case "op": return x.v === "\u2009" ? `<mspace width="0.17em"/>` : x.v === "\u2003" ? `<mspace width="1em"/>` : /^[()[\]|]$/.test(x.v) ? `<mo lspace="0" rspace="0">${esc(x.v)}</mo>` : `<mo>${esc(x.v)}</mo>`;
			case "text": return `<mtext>${esc(x.v)}</mtext>`;
			case "fn": return `<mi mathvariant="normal">${esc(x.v)}</mi>`;
			case "frac": return `<mfrac>${m(x.num)}${m(x.den)}</mfrac>`;
			case "sqrt": return x.index ? `<mroot>${m(x.body)}${m(x.index)}</mroot>` : `<msqrt>${m(x.body)}</msqrt>`;
			case "script": {
				// lim 처럼 아래에 붙는 함수는 아래 첨자를 밑으로 (PowerPoint 의 「극한」과 같다)
				const under = x.base.t === "fn" && ["lim", "max", "min", "sup", "inf"].includes(x.base.v);
				if (under && x.sub && !x.sup) return `<munder>${m(x.base)}${m(x.sub)}</munder>`;
				if (x.sub && x.sup) return `<msubsup>${m(x.base)}${m(x.sub)}${m(x.sup)}</msubsup>`;
				return x.sub ? `<msub>${m(x.base)}${m(x.sub)}</msub>` : `<msup>${m(x.base)}${m(x.sup!)}</msup>`;
			}
			case "nary": {
				const op = `<mo largeop="true" movablelimits="false">${x.op}</mo>`;
				// 합 · 곱은 위아래, 적분은 오른쪽 위아래 (PowerPoint 기본과 같다)
				const tag = x.op === "∑" || x.op === "∏" || x.op === "∐" || x.op === "⋃" || x.op === "⋂" ? ["munderover", "munder", "mover"] : ["msubsup", "msub", "msup"];
				const head = x.sub && x.sup ? `<${tag[0]}>${op}${m(x.sub)}${m(x.sup)}</${tag[0]}>` : x.sub ? `<${tag[1]}>${op}${m(x.sub)}</${tag[1]}>` : x.sup ? `<${tag[2]}>${op}${m(x.sup)}</${tag[2]}>` : op;
				return `<mrow>${head}${m(x.body)}</mrow>`;
			}
			case "fence": return `<mrow>${x.open ? `<mo fence="true">${esc(x.open)}</mo>` : ""}${m(x.body)}${x.close ? `<mo fence="true">${esc(x.close)}</mo>` : ""}</mrow>`;
			case "mat": {
				const t = `<mtable>${x.rows.map((r) => `<mtr>${r.map((c) => `<mtd>${m(c)}</mtd>`).join("")}</mtr>`).join("")}</mtable>`;
				return `<mrow>${x.open ? `<mo fence="true">${esc(x.open)}</mo>` : ""}${t}${x.close ? `<mo fence="true">${esc(x.close)}</mo>` : ""}</mrow>`;
			}
		}
	};
	return `<math display="block">${m(n)}</math>`;
}

/** 나무 → <m:oMath>. rPr 는 글자마다 붙일 a:rPr (크기 · 색 · Cambria Math) — PowerPoint 가 수식 글자에 쓰는 꼴 그대로 */
export function toOMML(n: MNode, rPr: string): string {
	const r = (v: string, plain = false) => `<m:r>${plain ? `<m:rPr><m:sty m:val="p"/></m:rPr>` : ""}${rPr}<m:t>${esc(v)}</m:t></m:r>`;
	const e = (x: MNode) => `<m:e>${o(x)}</m:e>`;
	const o = (x: MNode): string => {
		switch (x.t) {
			case "row": return x.items.map(o).join("");
			case "id": return r(x.v, x.v.length > 1);
			case "num": case "op": return r(x.v, true);
			case "text": return r(x.v, true);
			// 함수 이름은 바로 선 글자로 — m:func 로 감싸면 뒤 인수 자리(m:e)가 비어 PowerPoint 가 빈 칸 표시를 그린다
			case "fn": return r(x.v, true);
			case "frac": return `<m:f><m:num>${o(x.num)}</m:num><m:den>${o(x.den)}</m:den></m:f>`;
			case "sqrt": return x.index
				? `<m:rad><m:deg>${o(x.index)}</m:deg>${e(x.body)}</m:rad>`
				: `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e(x.body)}</m:rad>`;
			case "script": {
				if (x.base.t === "fn" && x.sub && !x.sup && ["lim", "max", "min", "sup", "inf"].includes(x.base.v))
					return `<m:limLow><m:e>${r(x.base.v, true)}</m:e><m:lim>${o(x.sub)}</m:lim></m:limLow>`;
				if (x.sub && x.sup) return `<m:sSubSup>${e(x.base)}<m:sub>${o(x.sub)}</m:sub><m:sup>${o(x.sup)}</m:sup></m:sSubSup>`;
				return x.sub ? `<m:sSub>${e(x.base)}<m:sub>${o(x.sub)}</m:sub></m:sSub>` : `<m:sSup>${e(x.base)}<m:sup>${o(x.sup!)}</m:sup></m:sSup>`;
			}
			case "nary": {
				const und = ["∑", "∏", "∐", "⋃", "⋂"].includes(x.op);
				const pr = `<m:naryPr><m:chr m:val="${x.op}"/><m:limLoc m:val="${und ? "undOvr" : "subSup"}"/>${x.sub ? "" : `<m:subHide m:val="1"/>`}${x.sup ? "" : `<m:supHide m:val="1"/>`}</m:naryPr>`;
				return `<m:nary>${pr}<m:sub>${x.sub ? o(x.sub) : ""}</m:sub><m:sup>${x.sup ? o(x.sup) : ""}</m:sup>${e(x.body)}</m:nary>`;
			}
			case "fence": return `<m:d><m:dPr><m:begChr m:val="${esc(x.open)}"/><m:endChr m:val="${esc(x.close)}"/></m:dPr>${e(x.body)}</m:d>`;
			case "mat": {
				const cols = Math.max(1, ...x.rows.map((rw) => rw.length));
				const mm = `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${cols}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>${x.rows.map((rw) => `<m:mr>${Array.from({ length: cols }, (_, i) => e(rw[i] ?? { t: "row", items: [] })).join("")}</m:mr>`).join("")}</m:m>`;
				return x.open || x.close ? `<m:d><m:dPr><m:begChr m:val="${esc(x.open)}"/><m:endChr m:val="${esc(x.close)}"/></m:dPr><m:e>${mm}</m:e></m:d>` : mm;
			}
		}
	};
	return `<m:oMath>${o(n)}</m:oMath>`;
}

/** 편집 상자 틀 단추 — PowerPoint 「수식」 탭의 구조 묶음 이름 */
export const TEMPLATES: { key: string; src: string }[] = [
	{ key: "eqFrac", src: "\\frac{a}{b}" },
	{ key: "eqScript", src: "x^{2}" },
	{ key: "eqSub", src: "x_{i}" },
	{ key: "eqRadical", src: "\\sqrt{x}" },
	{ key: "eqIntegral", src: "\\int_{a}^{b} f(x)\\,dx" },
	{ key: "eqSum", src: "\\sum_{i=1}^{n} a_{i}" },
	{ key: "eqLimit", src: "\\lim_{x \\to 0} f(x)" },
	{ key: "eqMatrix", src: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}" },
	{ key: "eqBracket", src: "\\left( x \\right)" },
];

/** 기호 판 — 누르면 그 명령을 커서 자리에 넣는다 */
export const SYMBOLS: [string, string][] = [
	["±", "\\pm"], ["×", "\\times"], ["÷", "\\div"], ["·", "\\cdot"], ["≠", "\\neq"], ["≈", "\\approx"], ["≤", "\\leq"], ["≥", "\\geq"], ["≡", "\\equiv"],
	["∞", "\\infty"], ["∂", "\\partial"], ["∇", "\\nabla"], ["→", "\\to"], ["⇒", "\\Rightarrow"], ["∈", "\\in"], ["⊂", "\\subset"], ["∪", "\\cup"], ["∩", "\\cap"],
	["∀", "\\forall"], ["∃", "\\exists"], ["°", "\\degree"], ["…", "\\ldots"],
	["α", "\\alpha"], ["β", "\\beta"], ["γ", "\\gamma"], ["δ", "\\delta"], ["ε", "\\epsilon"], ["θ", "\\theta"], ["λ", "\\lambda"], ["μ", "\\mu"],
	["π", "\\pi"], ["σ", "\\sigma"], ["φ", "\\phi"], ["ω", "\\omega"], ["Δ", "\\Delta"], ["Σ", "\\Sigma"], ["Ω", "\\Omega"],
];
