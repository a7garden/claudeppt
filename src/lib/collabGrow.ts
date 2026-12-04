// 공유 중 답이 흐를 때 턴을 통째로 다시 보내지 않는다 (2026.12.04).
// 호스트는 지난번에 올린 턴과 견주어, 답 · 생각 글이 뒤에만 붙었으면 그 조각만 올린다.
// 도구가 늘거나 답이 다시 쓰이면 턴을 통째로. 서버는 조각을 쌓아 둔 턴에 붙이고, 새로 붙는 사람은 통째로 받는다.

import type { Turn } from "./store";
import type { Step } from "./trail";

/** 이미 있는 턴에 붙는 조각. session · by 는 그 턴이 누구 것인지라 거르는 데 쓴다 (collab.rs pool_view · limit_view) */
export interface TurnGrow {
	id: string;
	session?: string;
	by?: string;
	replyAdd?: string;
	thinkAdd?: string;
	tokens?: number | null;
	stepEnd?: number | null;
	status?: Turn["status"];
	phase?: string | null;
	cost?: number | null;
	error?: string | null;
	startedAt?: number;
	endedAt?: number | null;
}

/** 지난 턴과 지금 턴. 빈 객체면 올릴 것이 없다. put 이면 통째, grow 이면 조각 */
export function turnPatch(prev: Turn | undefined, next: Turn): { put?: Turn; grow?: TurnGrow } {
	if (!prev || !sameShell(prev, next) || !next.reply.startsWith(prev.reply)) return { put: next };
	const trail = trailGrow(prev.trail, next.trail);
	if (trail === false) return { put: next };
	const grow: TurnGrow = { id: next.id };
	if (next.session) grow.session = next.session;
	if (next.by) grow.by = next.by;
	const add = next.reply.slice(prev.reply.length);
	if (add) grow.replyAdd = add;
	if (trail) Object.assign(grow, trail);
	if (prev.status !== next.status) grow.status = next.status;
	if (prev.phase !== next.phase) grow.phase = next.phase ?? null;
	if (prev.cost !== next.cost) grow.cost = next.cost ?? null;
	if (prev.error !== next.error) grow.error = next.error ?? null;
	if (prev.startedAt !== next.startedAt && next.startedAt != null) grow.startedAt = next.startedAt;
	if (prev.endedAt !== next.endedAt) grow.endedAt = next.endedAt ?? null;
	return changed(grow) ? { grow } : {};
}

/** 보는 사람이 조각을 자기 턴 뒤에 붙인다. 없는 턴에는 붙이지 않는다 — 앞부분을 못 받은 답이 조각만으로 생기지 않게 */
export function applyGrow(t: Turn, g: TurnGrow): Turn {
	let trail = t.trail;
	if (trail?.length && (g.thinkAdd || "tokens" in g || "stepEnd" in g)) {
		const i = trail.length - 1;
		let s = trail[i];
		if (g.thinkAdd && s.k === "think") s = { ...s, text: s.text + g.thinkAdd };
		if ("tokens" in g && s.k === "think") s = { ...s, tokens: g.tokens == null ? undefined : g.tokens };
		if ("stepEnd" in g) s = { ...s, end: g.stepEnd ?? undefined };
		trail = [...trail.slice(0, i), s];
	}
	const next: Turn = { ...t, reply: g.replyAdd ? t.reply + g.replyAdd : t.reply, trail };
	if (g.status) next.status = g.status;
	if ("phase" in g) next.phase = g.phase ?? undefined;
	if ("cost" in g) next.cost = g.cost == null ? undefined : g.cost;
	if ("error" in g) next.error = g.error ?? undefined;
	if (g.startedAt != null) next.startedAt = g.startedAt;
	if ("endedAt" in g) next.endedAt = g.endedAt ?? undefined;
	return next;
}

/** 답 글자 말고, 바뀌면 턴을 통째로 보낼 것. 같은 객체면 안 바뀐 것이다 */
function sameShell(a: Turn, b: Turn): boolean {
	return a.id === b.id && a.at === b.at && a.request === b.request && a.pins === b.pins
		&& a.mentions === b.mentions && a.versionMentions === b.versionMentions && a.attach === b.attach
		&& a.tools === b.tools && a.by === b.by && a.session === b.session && a.runner === b.runner
		&& a.version === b.version && a.held === b.held;
}

interface TrailDelta {
	thinkAdd?: string;
	tokens?: number | null;
	stepEnd?: number | null;
}

/** 생각 글이 뒤에 붙었거나 마지막 단계가 닫혔으면 그 차이. 단계가 늘거나 앞 단계가 바뀌면 false (턴을 통째로) */
function trailGrow(a: Step[] | undefined, b: Step[] | undefined): TrailDelta | null | false {
	if (a === b) return null;
	if (!a || !b || a.length !== b.length) return false;
	for (let i = 0; i < a.length - 1; i++) if (a[i] !== b[i]) return false;
	const x = a[a.length - 1];
	const y = b[b.length - 1];
	if (!x || !y) return false;
	if (x === y) return null;
	if (x.k !== y.k || x.at !== y.at) return false;
	if (x.k === "think" && y.k === "think") {
		if (!y.text.startsWith(x.text)) return false;
		const out: TrailDelta = {};
		const add = y.text.slice(x.text.length);
		if (add) out.thinkAdd = add;
		if (y.tokens !== x.tokens) out.tokens = y.tokens ?? null;
		if (y.end !== x.end) out.stepEnd = y.end ?? null;
		return out.thinkAdd || "tokens" in out || "stepEnd" in out ? out : null;
	}
	if (JSON.stringify(withoutEnd(x)) !== JSON.stringify(withoutEnd(y))) return false;
	if (x.end === y.end) return null;
	return { stepEnd: y.end ?? null };
}

function withoutEnd(s: Step): Omit<Step, "end"> {
	const { end, ...rest } = s;
	void end;
	return rest;
}

function changed(g: TurnGrow): boolean {
	return g.replyAdd != null || g.thinkAdd != null || "tokens" in g || "stepEnd" in g
		|| g.status != null || "phase" in g || "cost" in g || "error" in g || g.startedAt != null || "endedAt" in g;
}
