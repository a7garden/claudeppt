// 앱 안 묻기 상자 (2026.12.04 · 사용자: 홈으로 · 창 닫기를 물을 때 Windows 창 말고 앱 안 창으로).
//   Windows 기본 메시지 창은 앱과 결이 다르고 단추 이름도 길게 잘렸다. 앱 화면 위에 가운데 상자를 띄워 같은 일을 한다.
//   askIn 은 고른 단추의 id 를, 취소(Esc · 바깥 누르기 · 취소 단추)면 null 을 돌려준다. 한 번에 하나만 띄우고, 새로 물으면 앞의 것은 취소로 끝낸다.
import { useEffect, useRef } from "react";
import { create } from "zustand";

/** danger: 되돌릴 수 없는 일(영구 삭제) — 붉은 단추 */
export type AskBtn = { id: string; label: string; primary?: boolean; danger?: boolean };
type Q = { title: string; text: string; buttons: AskBtn[]; cancel: string; done: (id: string | null) => void };

const useAsk = create<{ q: Q | null }>(() => ({ q: null }));

export function askIn(title: string, text: string, buttons: AskBtn[], cancel: string): Promise<string | null> {
	return new Promise((done) => {
		useAsk.getState().q?.done(null);
		useAsk.setState({ q: { title, text, buttons, cancel, done } });
	});
}

export default function AskBox() {
	const q = useAsk((s) => s.q);
	const first = useRef<HTMLButtonElement>(null);
	useEffect(() => { if (q) first.current?.focus(); }, [q]);
	if (!q) return null;
	const end = (id: string | null) => { useAsk.setState({ q: null }); q.done(id); };
	return (
		<div className="ask-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) end(null); }}
			onKeyDown={(e) => { if (e.key === "Escape") end(null); e.stopPropagation(); }}>
			<div className="ask-dlg" role="alertdialog" aria-modal="true" aria-labelledby="ask-title" aria-describedby="ask-text">
				<h3 id="ask-title">{q.title}</h3>
				<p id="ask-text">{q.text}</p>
				<div className="ask-acts">
					{/* 처음 고르는 자리는 취소 — Enter 한 번으로 도는 일을 멈추지 않게 */}
					<button ref={first} onClick={() => end(null)}>{q.cancel}</button>
					{q.buttons.map((b) => <button key={b.id} className={b.danger ? "send danger" : b.primary ? "send" : undefined} onClick={() => end(b.id)}>{b.label}</button>)}
				</div>
			</div>
		</div>
	);
}
