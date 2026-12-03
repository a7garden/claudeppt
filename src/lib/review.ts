// 점검의 「Claude 검토」 — 규칙 점검(audit.ts)이 잰 것을 받아, 규칙으로는 못 보는 것을 Claude 가 쪽 그림과 글로 본다. 고치지는 않는다.
//
// 규칙 점검과 나눈 몫
//   규칙   잰 값이 사실인 것: 글꼴 · 색 · 크기 · 여백 · 넘침 · 명도 대비 · 긴 줄표 · 이모지 (빠르고 매번 같다)
//   Claude 읽어야 아는 것: 쪽의 메시지 · 쪽 사이 흐름 · 숫자가 맞는지 · 글 · 보이는 위계 · 도표 · 사람이 적은 추가 지시
//          상투어 · 글 양 · 글머리 수 · 강조색 남발 · 같은 꼴 카드 · 장식 머리표도 여기다. 기댈 표준이 없어 맥락을 보고 판단해야 한다 (2026.11.30 규칙에서 옮겼다)
//   함께   규칙이 짚은 것 가운데 의도한 것(쪽 끝까지 깐 띠 · 로고의 브랜드 색)을 Claude 가 그림을 보고 가려 「의도」로 내린다.
//          Claude 가 짚은 글은 규칙 점검이 잰 요소 자리에서 찾아 무대에 상자를 그린다
//
// 목차
//   지침          REVIEW_GUIDE (볼 것 · 바깥 CLI 의 audit 도 돌려준다) · reviewSystem (답 꼴까지 붙인 시스템 프롬프트)
//   요청          reviewPrompt — 쪽마다 그림 · 파일 · 글 · 규칙 점검이 짚은 것
//   합치기        mergeReview — Claude 의 답을 점검 결과에 넣는다 (순수 함수 · page.test.ts)
//   돌리기        runReview · stopReview — 읽기 · 찾기만 주고 띄운다 (claude.rs mode = "review")
//
// 2026.11.27 : 처음 만들었다. 쪽당 다섯 건 · 그림 너비 1280px 은 실제 프레젠테이션을 돌려 보며 조정한다
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { type AuditReport, type Box, type Finding, type Node, SHOT_W, SHOTS } from "./audit";
import type { Deck } from "./deck";
import { type Key, tNow } from "./i18n";
import { houseStyle } from "./prompt";
import { engineRun, useSettings } from "./settings";

/** 볼 것 — 앱 안 검토와 바깥 CLI 세션이 같은 지침으로 본다. 규칙 점검이 이미 보는 것은 넣지 않는다 (겹치면 같은 것을 두 번 짚는다)
 *  2026.11.30 : 한국어 프레젠테이션 기준을 더했다. 근거는 국립국어원 한글 맞춤법 · 문장 부호 규정 · 표준국어대사전 · 외래어 표기 용례,
 *               「한눈에 알아보는 공공언어 바로 쓰기」(2022) · 「바른 국어 생활」(2013), 국어기본법 제14조,
 *               행정안전부 「2025 행정업무운영 편람」 · 행정업무의 운영 및 혁신에 관한 규정(시행규칙 제2조 항목 기호). 규정이 두 꼴을 다 허용하는 것(3개/3 개 · 30g/30 g ·
 *               전문 용어 붙여 쓰기 · 가운뎃점 대신 쉼표 …)은 틀렸다고 하지 않고 한 프레젠테이션 안에서 섞였을 때만 짚는다 — 허용 표기를 오류로 짚으면 검토를 믿지 않게 된다.
 *               번역투(-에 있어서 · -을 통해 …)는 국립국어원도 오류로 단정하지 않아 「제안」으로만 둔다
 *  2026.11.30 : 사내 「문서작성 요령」에서 발표 자료에도 맞는 것(출처 · 캡션 자리 · 단정적 비판 · 및 · 의 · 대로/데 · 같은 소리 다른 뜻 · 영문 대소문자)을 더했다.
 *               만들기 쪽(prompt.ts WRITING_RULES)과 같은 기준이다. 분야 전용 용어와 회사 · 기관 이름 예시는 뺐다 */
export const REVIEW_GUIDE = `What to look for (topic id in brackets). The app's rules already measure fonts, colors, type scale, margins, overflow, contrast of text on flat backgrounds, em dashes, emoji and gradients: do not report those yourself.
[message] One slide, one message. The title states the point as a short claim ("Night calls doubled after the March change"), not a topic label ("Call trends"), except on a cover, section divider, agenda or closing slide. The body supports the title; anything that does not belongs on another slide or in the notes. More text or bullets than the audience can take in while the speaker talks; judge by the kind of deck (a dense briefing deck meant to be read on paper may carry more than a talk deck).
[flow] Across slides: an order that makes the argument hard to follow, a missing step, the same point made on two slides, a conclusion shown before its evidence, an agenda that does not match the slides that follow.
[facts] Totals that do not add up, shares that do not sum to 100%, a figure that differs between slides, missing units or periods, dates out of order, a claim the audience will question with no source on the slide, a figure, table, chart, quotation or picture taken from another report or organization with no source line (「자료: 기관(연도), 문서명」 at the bottom left, or 「OO(2025)에 따르면」 in the text). When two slides disagree, quote both. Never guess the right number.
[wording] Typos, one thing called by different names, abbreviations or internal jargon the audience may not know (spell out on first use), filler and hype words that say nothing concrete ("innovative", "synergy", "seamless", "maximize"; plain words like "core" or "improve" are fine when a fact backs them), sentences too long to say aloud. A flat negative verdict on the current situation, another organization or earlier work with no evidence on the slide (「중복 투자되고 있는 실정이다」 · 「많은 문제가 있다」): suggest giving the evidence or a measured form (「중복 투자 문제가 제기될 수 있다」 · 「개선이 필요하다는 견해도 있다」), severity medium. An unofficial short name of an organization (국교부 → 국토부). English text that capitalizes common words mid-sentence or writes abbreviations in lower case. For Korean text follow the Korean section below.
[visual] As the audience sees the picture: the eye lands first on something other than the main point, text too small to read from the back of a room, text over a photo or gradient that is hard to read (the rules cannot measure those), a crowded area, elements that look slightly misaligned or unevenly spaced, a picture or icon that adds nothing. The accent color spread over many things so nothing stands out. A row of look-alike cards (icon, heading, text) where the content is really a sequence, a comparison or one main item; leave it when the items are truly parallel. Small decorative labels above titles that carry no information.
[chart] A chart type that does not fit the data, missing axis labels or units, a cut axis that exaggerates a change, a legend far from its data, too many series, a table where one highlighted number would do, no source line under data, a source line that is not at the bottom left under its table or chart. When a deck numbers its captions (표 1 · 그림 1), a table caption belongs above the table and a figure caption below the figure; report a deck that mixes this, severity low.
[instruction] If the person gave additional instructions for this check, every place that does not follow them.

Korean text
Judge spelling and spacing from the Text lines in the request, which are the exact text (the picture can mislead). Sort what you find into three grades and never mix them up:
A. Errors against the norm (국립국어원 한글 맞춤법 · 문장 부호, 표준국어대사전). Report as wording, severity medium (low when it is a single slip in small text).
- Spacing: 의존 명사는 띄어 쓴다 (할 수 있다 · 기간 내 · 회의 중 · 진행 시 · 서울과 부산 간). 기간을 뜻하는 「간」은 붙인다 (3개월간). 「등 · 및」은 띄운다 (사과, 배 등). 「-하다 · -되다」는 붙인다 (검토하다 · 업로드하다). 수는 만 단위로 띄운다 (12억 3456만).
- Punctuation: 숫자 날짜는 「2026. 11. 30.」 (사이를 띄우고 마지막 마침표도 찍는다: 「2026.11.30」 「2026. 11. 30」은 틀림). 쌍점은 앞말에 붙이고 뒤를 띄운다 (일시: 10:00), 시각 · 장절은 붙인다 (10:20). 물결표 · 가운뎃점 · 빗금은 앞뒤를 붙인다 (10~20일 · 금·은·동 · 1,000원/개).
- Spelling: 며칠 (몇일 X) · 비율 · 백분율 · 합격률 (모음과 ㄴ 받침 뒤는 「율」) · 자격은 「로서」, 수단은 「로써」 · 이중 피동 「되어지다」 (개선되어진다 → 개선된다) · 돼 (되요 X, 「되어」의 준말) · 용언 앞 「안」, 어미 앞 「않-」 · 역할 (역활 X) · 금세 (금새 X, 「금새」는 물건값) · 웬일 · 왠지 (왠일 X) · 선택은 「-든지」, 지난 일은 「-던」 · 바람 (바램 X) · 할게 (할께 X) · 「대로」 는 붙이고 (규정대로) 어미 뒤 「대로」 와 「곳 · 경우 · 일」 을 뜻하는 의존 명사 「데」 는 띄운다 (들은 대로 · 작성하는 데 일주일이 걸렸다; 「작성하는데 일주일」 X) · 「방재」 는 재해 막기, 「방제」 는 병충해 · 재난을 막아 없애기 · 「관재」 는 재산 관리, 「관제」 는 통제 (항공 관제) · 「일절」 은 「전혀 … 않다」, 「일체」 는 「모든 것」 · 「결재」 는 윗사람의 승인, 「결제」 는 대금 치르기 · 「지양」 은 하지 않음, 「지향」 은 목표로 향함 · 우표를 붙이다 / 안건을 부치다 · 답을 맞히다 / 둘을 맞추다. Judge 결제 · 지양 · 안되다 from the meaning in context: 「안돼」 as the opposite of 잘되다 and 결제 meaning to settle a matter are correct.
- Loanwords (표준국어대사전 · 외래어 표기 용례): 콘텐츠 · 워크숍 · 메시지 · 리포트 · 애플리케이션 · 액세스 · 매뉴얼 · 내비게이션 · 프레젠테이션 · 리더십 · 파트너십 · 비즈니스 · 로열티 · 콘퍼런스 · 심벌 · 타깃 · 배지 are right; 컨텐츠 · 워크샵 · 메세지 · 레포트 · 어플리케이션 · 어플 · 엑세스 · 메뉴얼 · 네비게이션 · 프리젠테이션 · 리더쉽 · 파트너쉽 · 비지니스 · 로얄티 · 컨퍼런스 · 심볼 · 타겟 · 뱃지 are wrong. 「앱」 is a dictionary word. 솔루션 / 설루션 are both listed: do not report.
- Particles after brackets follow the word before the bracket: 인공지능(AI)을 (인공지능(AI)를 X) · 19일(토)은.
- A unit noun after a number written in Hangul is spaced: 7천억 원 · 5억 달러 (7천억원 X); 「단위: 억 원」. Arabic numerals with a unit may stay joined (100원 · 30g), see B.
- More spacing: 「-라고」 attaches (이라고 했다); 수밖에 · 수없이 · 우리나라 · 하나씩 · 첫째 / 첫 번째 · 두 장.
- Report other misspellings only when you are certain of the dictionary form.
- Item symbols in public-document style: 1. → 가. → 1) → 가) → (1) → (가) → ①. A lower level that uses a higher-level symbol is an error.
B. Both forms are allowed. Never call either one wrong. Report only when one deck mixes them, quote one example of each, recommend the form the deck uses most, severity low: 숫자와 단위 (3개 / 3 개, 30g / 30 g, 50% / 50 %), 전문 용어 · 고유 명사 붙여 쓰기 (만성골수성백혈병), 가운뎃점 대신 쉼표, 낫표 대신 따옴표, 천 단위 쉼표, 날짜 꼴 (2026. 11. 30. / 2026년 11월 30일; compare only the same kind of place, such as cover dates, schedule lines or table cells: 「12월 15일까지」 inside a sentence next to a numeric cover date is fine), 줄표 앞뒤 띄어쓰기.
C. Style suggestions, not errors. Severity low, word the msg as a suggestion (「~로 줄이면 더 쉽습니다」) and never say a rule or standard requires it, report only where the plain form is clearly better and at most two per slide: 번역투 「-에 있어서」 (→ 「-에서」), 「-을 통해」 (개최 등을 통해 → 개최하여), 「-에 대해」 (→ 빼거나 「-는」 「-에게」), 「-에 의해 -되다」 (→ 능동), 「-로부터」 (→ 「-에서」 「-에게서」), 「-을 가지다」 (회의를 가졌다 → 회의를 열었다), 「-에 위치한」 (→ 「-에 있는」), 「-중에 있다」 (→ 「-하고 있다」), 「-를 필요로 하다 · -가 요구된다」 (→ 「-이 필요하다」), 「-하는 것이 필요하다」 (→ 「-해야 한다」), 「되다」 가 이어지는 소극적 문장, 명사만 늘어놓아 풀어 읽어야 하는 줄, 다듬은 말이 있는 외국어 (리스크 → 위험 · 니즈 → 수요 · 액션 플랜 → 실행 계획), 쉬운 말이 있는 어려운 한자어, 같은 급이 아닌 것을 잇거나 한 문장에 두 번 이상 쓴 「및」, 빼도 뜻이 통하는 「의」, 없어도 되는 복수 「-들」, 「추정치 · 관측치 · 초기치」 (→ 「추정값 · 관측값 · 초기값」), 처음 나오는 영문 약어 가운데 듣는 사람이 모를 만한 것 (KPI → 핵심 성과 지표(KPI)); 우리말처럼 통하는 약어 (AI · IT · CCTV · GPS · GIS · PDF) 는 짚지 않는다. In a public-sector deck the last two are what 국어기본법 제14조 asks for, so severity medium there. In a public-sector deck also suggest plain polite forms for commands (「문의 바람 · 제출할 것」 → 「문의하시기 바랍니다」) and 만-unit amounts (21,345천원 → 2,134만 5천 원). 「보여지다」 and 「짜여지다」 are in the dictionary: do not report them. 「□ ○ - ㆍ」 item marks are allowed in public documents: do not report them.
Sentence endings: bullets may end in nouns or 「-함 · -임」 (개조식) or in full sentences (서술식), and a full-sentence title over noun-ending bullets is normal. Report only when one list, or the same level across slides, mixes endings (검토함 / 추진한다 / 개선 필요), or body sentences mix 「-다」 and 「-습니다」. Give the form most of the deck uses in the fix. Lines that are labels or data, not sentences (「일시: 10:00」 · 「동부 권역: 87동」 · 「자료: 산림청(2026)」 · a bare number or name), and a footnote line under a list do not count as endings.
On one slide, put the same kind of error into one finding that quotes each place, instead of one finding per word. Do not state how many places there are (the list shows it).

Report what a careful reviewer would raise in a real rehearsal. Skip matters of taste and give no praise. A slide that is fine gets no findings. Fewer, sharper findings beat many small ones: at most 5 per slide.`;

const TOPICS = ["message", "flow", "facts", "wording", "visual", "chart", "instruction"] as const;
export type ReviewTopic = (typeof TOPICS)[number];
export type Severity = "high" | "medium" | "low";

/** 시스템 프롬프트 — 볼 것 · 일하는 순서 · 규칙 점검 결과를 다루는 법 · 답 꼴 */
export function reviewSystem(lang: "ko" | "en") {
	const L = lang === "ko" ? "Korean" : "English";
	return `You review a presentation deck the way a demanding editor and presentation coach would, before it goes in front of an audience.
You do not edit anything. You only have Read, Glob and Grep.

How to work
1. For each slide in the request, Read its picture first and judge it as the audience will see it. Use the text given in the request for exact wording. Open the slide HTML only when you need to know what an element is.
2. Then look across the whole deck for flow and facts that span slides.
3. Answer with the JSON below.

${REVIEW_GUIDE}

The app's rule findings
Each slide in the request lists what the app's fixed rules found (rule id and description). Look at the picture and decide whether each one is a real problem or intentional: a color band or picture that runs to the edge on purpose, a brand color inside a logo, a font size kept from the original source. Put only the intentional ones under "dismiss" with a short reason in ${L}. Do not repeat rule findings as your own.

Each finding
- "msg": one short sentence in ${L} for the person: what is wrong and where. Plain words, no jargon, no em dashes. For a wording error, show the wrong and right forms (「사업기간내」 → 「사업 기간 내」).
- "fix": one English instruction for the assistant who will edit the slide later: which element (quote its text) and what to change. It must make sense without this review. For wording, give the exact replacement text in the deck's language.
- "quote": a short exact piece of the text of the element concerned, copied from the request, or "" when the finding is about the whole slide.
- "severity": "high" when the audience will be misled or lost, "medium" when it weakens the slide, "low" for polish.

Reply with only this JSON, no text before or after it. Leave out slides with nothing to report.
{"slides":[{"no":3,"findings":[{"topic":"message","severity":"medium","msg":"…","fix":"…","quote":"…"}],"dismiss":[{"rule":"color","reason":"…"}]}],"deck":[{"topic":"flow","severity":"medium","slides":[4,7],"msg":"…","fix":"…"}]}
Topics: ${TOPICS.join(", ")}.`;
}

/** 쪽 하나에 실을 글 — 문단(블록 요소)마다 한 줄, 위에서 아래로. 너무 길면 자른다 (그림에 다 있다).
 *  2026.11.30 : 요소가 직접 품은 글(text)을 「 / 」로 잇던 것을 문단 글(line)로 바꿨다. 굵게 쓴 낱말이 빠져 「야간 가 늘었다 / 신고」로 끊겨
 *               한국어 띄어쓰기 · 종결형 검토가 멀쩡한 글을 짚었다. 줄을 나눠야 글머리마다 끝맺음이 맞는지도 보인다 */
export const slideText = (nodes: Node[]) => {
	const blocks = nodes.filter((n) => n.line);
	const t = (blocks.length ? blocks : nodes.filter((n) => n.text)).sort((a, b) => a.y - b.y || a.x - b.x).map((n) => (n.line || n.text).replace(/\s+/g, " ").trim()).filter(Boolean);
	const out = [...new Set(t)].join("\n");
	return out.length > 2500 ? out.slice(0, 2500) + " …" : out;
};

/** 요청 — 프레젠테이션 · 서식 규칙 · 추가 지시 · 쪽마다 그림 · 파일 · 글 · 규칙 점검이 짚은 것 */
export function reviewPrompt(deck: Deck, r: AuditReport, per: Node[][], style: string) {
	const slides = r.slides.map((s, i) => {
		// 범위를 정해 점검하면 r.slides 가 프레젠테이션의 일부라 차례가 아니라 id 로 찾는다
		const ref = deck.slides.find((x) => x.id === s.id);
		const rules = s.findings.map((f) => `  - [${f.rule}] ${f.fix}`).join("\n");
		return `## Slide ${s.no}${s.title ? ` "${s.title.replace(/\s+/g, " ").slice(0, 60)}"` : ""}
Picture: ${SHOTS}/${s.no}.png · HTML: ${ref?.file ?? `slides/${s.id}.html`}
Text (one paragraph per line):
${slideText(per[i] || []) || "(no text)"}
Rule findings:${rules ? "\n" + rules : " none"}`;
	});
	return [
		`Review this deck: "${deck.title}", ${deck.slides.length} slides, ${deck.size.w}×${deck.size.h}px. Pictures are ${SHOT_W}px wide or less.`,
		style ? `The deck's house style, for reference (the app's rules already check it; use it to judge what is intentional):\n${style}` : "",
		r.note?.trim() ? `Additional instructions from the person for this check. Report every place that does not follow them (topic "instruction"):\n${r.note.trim()}` : "",
		slides.join("\n\n"),
	].filter(Boolean).join("\n\n");
}

// ── 합치기 ──

interface Answer {
	slides?: { no: number; findings?: Raw[]; dismiss?: { rule: string; reason: string }[] }[];
	deck?: (Raw & { slides?: number[] })[];
}
interface Raw { topic?: string; severity?: string; msg?: string; fix?: string; quote?: string }

const norm = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();
/** 짚은 글이 놓인 자리 — 그 글을 품은 요소 가운데 가장 작은 것(가장 안쪽). 못 찾으면 비운다(쪽 전체에 대한 말로 본다) */
export function quoteBoxes(nodes: Node[], quote?: string): Box[] {
	const q = norm(quote || "");
	if (q.length < 2) return [];
	// 요소가 직접 품은 글에서 먼저 찾고, 없으면 문단 글에서 — 굵은 낱말을 걸쳐 인용하면 직접 품은 글에는 없다
	const small = (ns: Node[]) => ns.sort((a, b) => a.w * a.h - b.w * b.h)[0];
	const hit = small(nodes.filter((n) => n.text && norm(n.text).includes(q))) ?? small(nodes.filter((n) => n.line && norm(n.line).includes(q)));
	if (!hit) return [];
	const b = hit.tbox ?? hit;
	return [{ x: b.x, y: b.y, w: b.w, h: b.h }];
}

const say = (k: Key, v: Record<string, string | number> = {}) => tNow(k).replace(/\{(\w+)\}/g, (_, n) => String(v[n] ?? ""));
const sev = (s?: string): Severity => (s === "high" || s === "low" ? s : "medium");
const topic = (t?: string): ReviewTopic => (TOPICS as readonly string[]).includes(t || "") ? (t as ReviewTopic) : "visual";
const ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** Claude 의 답(글)을 점검 결과에 넣는다. 답에서 JSON 을 못 꺼내면 throw. per — 쪽마다 규칙 점검이 잰 요소 (상자 찾기) */
export function mergeReview(r: AuditReport, per: Node[][], text: string): AuditReport {
	const json = text.match(/\{[\s\S]*\}/)?.[0];
	let a: Answer;
	try { a = JSON.parse(json || ""); } catch { throw new Error(tNow("reviewBadAnswer")); }
	const slides = r.slides.map((s) => ({ ...s, findings: [...s.findings] }));
	const at = (no: number) => slides.findIndex((s) => s.no === no);
	const make = (x: Raw, i: number, msg?: string): Finding | null => {
		if (!x.msg?.trim() || !x.fix?.trim()) return null;
		return { rule: `review:${topic(x.topic)}`, kind: "review", sev: sev(x.severity), msg: msg ?? x.msg.trim(), fix: x.fix.trim(), boxes: quoteBoxes(per[i] || [], x.quote) };
	};
	for (const s of a.slides || []) {
		const i = at(s.no);
		if (i < 0) continue;
		const own = (s.findings || []).slice(0, 5).map((x) => make(x, i)).filter((f): f is Finding => !!f);
		own.sort((p, q) => ORDER[p.sev!] - ORDER[q.sev!]);
		slides[i].findings.push(...own);
		// 의도라고 본 규칙 결과 — 지우지 않고 까닭을 달아 둔다. 고치기 요청 · 건수에서는 빠진다
		for (const d of s.dismiss || []) for (const f of slides[i].findings) if (f.kind !== "review" && f.rule === d.rule && !f.ok) f.ok = d.reason?.trim() || "-";
	}
	// 여러 쪽에 걸친 것 — 처음 쪽에 단다
	for (const x of a.deck || []) {
		const nos = (x.slides || []).filter((n) => at(n) >= 0);
		const i = nos.length ? at(nos[0]) : 0;
		if (!slides[i]) continue;
		const f = make(x, i, nos.length > 1 ? `${say("reviewAcross", { v: nos.join(" · ") })} ${x.msg?.trim()}` : undefined);
		if (f) slides[i].findings.push({ ...f, fix: nos.length > 1 ? `(across slides ${nos.join(", ")}) ${f.fix}` : f.fix });
	}
	return { ...r, slides };
}

// ── 돌리기 ──

let current = "";
let stopping = "";
/** 멈춤 — 도는 검토를 끈다. 규칙 점검 결과는 그대로 남는다 */
export const stopReview = () => { if (current) { stopping = current; api.claudeStop(current).catch(() => {}); } };

/** Claude 를 띄워 답을 받아 합친다. note — 진행 한 줄 (몇 쪽을 보는 중인지). 멈추면 null */
export async function runReview(dir: string, deck: Deck, r: AuditReport, per: Node[][], note: (t: string) => void): Promise<AuditReport | null> {
	const s = useSettings.getState().s;
	const turn = "r" + Date.now().toString(36);
	current = turn;
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try {
			const m = JSON.parse(e.payload.line);
			if (m.type === "result") result = m.result || "";
			else if (m.type === "assistant") {
				for (const c of m.message?.content || []) {
					if (c.type !== "tool_use") continue;
					const no = /shots\/(\d+)\.png/.exec(String(c.input?.file_path ?? ""))?.[1];
					note(no ? say("reviewLooking", { n: no, of: deck.slides.length }) : say("reviewReading"));
				}
			}
		} catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	try {
		note(say("reviewStarting"));
		const out = await api.claudeRun({
			turn, dir, mode: "review", system: reviewSystem(s.lang), prompt: reviewPrompt(deck, r, per, houseStyle(s, deck)),
			...engineRun(s), effort: s.claude.effort,
		});
		if (!result) {
			if (stopping === turn) return null;
			throw new Error(out.stderr.trim().split("\n").slice(-2).join(" ") || `Claude exit ${out.code}`);
		}
	} finally {
		un();
		if (current === turn) current = "";
	}
	return mergeReview(r, per, result);
}
