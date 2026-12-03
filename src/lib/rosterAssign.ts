// 담당의 원본을 하나로 (2026.12.03) : 명부에서 「담당 슬라이드만」인 사람의 담당은 명부(trust.rs Person.slides)가, 나머지 사람의 담당은 .claudeppt/assign.json 이 정한다.
// 화면 · 공유가 보는 store.assign 은 둘을 합친 것이다. 전에는 assign.json 하나였고, 명부의 담당과 손으로 맞춰야 해서 둘이 어긋났다:
// 실시간 공유는 assign.json 으로 막고 사본의 제안은 명부로 막아, 같은 사람이 링크로 오면 되고 파일로 오면 막혔다.
//
//   mergeAssign   파일 몫 + 명부 몫 → 화면이 보는 담당 (명부 사람 이름은 파일 몫에서 지운다 : 명부가 이긴다)
//   splitAssign   슬라이드 하나의 담당을 바꾼 것 → 파일에 쓸 것 + 명부에서 바꿀 사람 · 슬라이드
//
// 명부 사람은 이름으로 담당을 받는다. 공유에서 그 사람의 기기 이름은 명부 이름으로 맞춘다 (collab.rs name_from_roster)

export type Assign = Record<string, string[]>;
/** 명부에서 담당이 권한이 되는 사람 : 「담당 슬라이드만」 권한. 나(이 PC)는 넣지 않는다 */
export interface RosterAssigned { id: string; name: string; slides: string[] }

export function mergeAssign(file: Assign, people: RosterAssigned[]): Assign {
	const names = new Set(people.map((p) => p.name));
	const out: Assign = {};
	for (const [id, ns] of Object.entries(file)) {
		const keep = ns.filter((n) => !names.has(n));
		if (keep.length) out[id] = keep;
	}
	for (const p of people) {
		for (const id of p.slides) out[id] = [...(out[id] ?? []), p.name];
	}
	return out;
}

/** slideId 의 담당을 names 로 바꾼다. 명부 사람은 그 사람의 슬라이드 목록이 바뀔 때만 changes 에 든다 */
export function splitAssign(slideId: string, names: string[], file: Assign, people: RosterAssigned[]): { file: Assign; changes: { id: string; slides: string[] }[] } {
	const roster = new Set(people.map((p) => p.name));
	const next: Assign = { ...file };
	const rest = names.filter((n) => !roster.has(n));
	if (rest.length) next[slideId] = rest;
	else delete next[slideId];
	const changes: { id: string; slides: string[] }[] = [];
	for (const p of people) {
		const has = p.slides.includes(slideId);
		const want = names.includes(p.name);
		if (has === want) continue;
		changes.push({ id: p.id, slides: want ? [...p.slides, slideId] : p.slides.filter((s) => s !== slideId) });
	}
	return { file: next, changes };
}
