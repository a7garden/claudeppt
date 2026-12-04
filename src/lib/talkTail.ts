/** 대화 목록에서 한 번에 그리는 턴 수. 덱을 열거나 새 대화를 열 때 지난 대화를 한꺼번에 만들지 않는다 (2026.12.03) */
export const TALK_PAGE = 24;

/** 끝에서 shown 개만. 그보다 앞에 도는 중 · 대기 중인 턴이 있으면 그 턴부터 그린다 */
export function talkTail<T extends { status?: string }>(turns: T[], shown: number): { tail: T[]; hidden: number } {
	const keep = Math.max(0, shown);
	if (turns.length <= keep) return { tail: turns, hidden: 0 };
	let from = turns.length - keep;
	for (let i = 0; i < from; i++) {
		const s = turns[i].status;
		if (s === "running" || s === "queued") { from = i; break; }
	}
	return { tail: turns.slice(from), hidden: from };
}

/** 위로 끌어 이전 대화에 닿았는지. 내용이 칸보다 짧으면 단추가 아래에 붙어 있어도 아직 끌어 올린 것이 아니다 */
export function nearTalkTop(scrollTop: number, scrollHeight: number, clientHeight: number) {
	return scrollTop < 48 && scrollHeight > clientHeight + 8;
}
