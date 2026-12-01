// 화면 전환을 그리는 데 슬라이드 쇼(Show.tsx)와 보는 사람 화면(Audience.tsx)이 함께 쓰는 것 (2026.12.01)
//
// 목차
//   trClass    전환 · 방향 → 쇼 겹(show-layer)의 class. 들어오는 쪽 · 나가는 쪽을 가른다 (app.css tr-*)
//   useMorph   형태 변환 — 두 쪽의 슬라이드 창이 다 뜨면 앞 쪽에서 개체 자리 · 모양을 재어(rt.js morphInfo) 새 쪽에 넘기고(morphIn),
//              새 쪽 안에서 맞은 개체를 앞 자리에서 제자리로 움직인다. 앞 쪽은 맞은 개체를 숨기고 바탕 없이 위에서 흐려진다(morphOut)
//
// 형태 변환을 앱 화면이 아니라 새 쪽의 슬라이드 창 안에서 그리는 까닭: 슬라이드 창은 이름 없는 출처(sandbox)라 앱이 그 안의 요소를
// 꺼내 오거나 복제할 수 없다. 재는 것 · 움직이는 것 모두 런타임(rt.js)이 하고, 앱은 잰 값만 건넨다
import { useEffect, useRef, useState } from "react";
import { type Transition, trDir } from "../lib/deck";
import { ask, tell } from "../lib/frames";

/** 쇼 겹의 class — incoming 이면 들어오는 쪽. 앞 쪽이 없는(쇼를 연 첫 쪽) 형태 변환은 밝기 변화로 */
export function trClass(tr: Transition | undefined, incoming: boolean, hasFrom: boolean, morphRun = true): string {
	if (!tr) return "";
	if (tr.kind === "morph") {
		if (!hasFrom) return incoming ? " tr-morph-fade" : "";
		return incoming ? (morphRun ? "" : " morph-wait") : morphRun ? " tr-morph-out" : "";
	}
	const d = trDir(tr);
	const dir = d ? ` d-${d}` : "";
	// 나가는 쪽이 움직여 새 쪽을 드러내는 것은 나가는 쪽이 위에 서야 한다
	const top = !incoming && (tr.kind === "uncover" || (tr.kind === "split" && d?.endsWith("-in"))) ? " top" : "";
	return ` tr-${tr.kind}${incoming ? "" : "-out"}${dir}${top}`;
}

/** 형태 변환 — on 이면 두 쪽(fromId · toId)의 창이 register 로 다 들어오는 대로 맞추기 시작한다. run 이 true 가 되면 그리기 시작이다.
 *  창이 늦게 뜨거나 런타임이 답하지 않아도 쇼가 멈추지 않게, 2.5초 뒤에는 맞추지 않고 그냥 넘어간다(밝기 변화처럼 보인다) */
export function useMorph(on: boolean, fromId: string | null, toId: string, dur: number) {
	const wins = useRef(new Map<string, Window>());
	// 시작한 짝 · 그리기 시작한 짝 — 「앞 쪽>새 쪽」 열쇠로 둔다. 불리언 하나로 두면 형태 변환이 켜지는 첫 그림에서
	// 앞 짝의 값(true)이 남아 아직 안 뜬 새 쪽이 한 번 보였다 (2026.12.01 기록으로 잡음)
	const key = on ? `${fromId}>${toId}` : "";
	const started = useRef("");
	const [ran, setRan] = useState("");
	const start = async (force: boolean) => {
		if (!on || started.current === key) return;
		const a = fromId ? wins.current.get(fromId) : undefined, b = wins.current.get(toId);
		if (!force && (!a || !b)) return;
		started.current = key;
		if (a && b) {
			try {
				const info = await ask<{ items: unknown[] }>(a, { t: "morphInfo" }, 1500);
				const r = await ask<{ keys: string[] }>(b, { t: "morphIn", items: info.items, dur }, 1500);
				tell(a, { t: "morphOut", keys: r.keys });
			} catch {}
		}
		setRan(key);
	};
	useEffect(() => {
		if (!on) return;
		void start(false);
		const id = setTimeout(() => void start(true), 2500);
		return () => clearTimeout(id);
	}, [key]);
	return {
		run: !on || ran === key,
		/** 쇼 겹의 슬라이드 창이 떴다 — 형태 변환을 기다리는 중이면 맞추기를 해 본다 */
		register: (id: string, win: Window) => { wins.current.set(id, win); if (on) void start(false); },
	};
}
