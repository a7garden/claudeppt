// 보는 사람 화면 — 다른 모니터에 띄운 창(audience.rs)의 화면. 발표자 보기(주 창 Show.tsx)가 보내는 사건대로 지금 쪽만 꽉 차게 그린다 (2026.12.01)
//   받는 사건 audience   {t:"slide", id, size, slide, from, dir}  쪽이 바뀌었다 — from 이 있으면 그 위로 전환을 그린다
//                        {t:"anim", shown, play}                  애니메이션 묶음 (rt.js anim 과 같은 뜻)
//                        {t:"trig", x, y}                         트리거 개체를 눌렀다 (rt.js triggerAt)
//                        {t:"ended", on}                          쇼의 끝 화면
//                        {t:"tools", strokes, on, screen, zoom}   쇼 중 도구 — 지금 쪽의 잉크 · 잉크 보임 · 검은/흰 화면 · 확대 (ShowTools.tsx)
//                        {t:"laser", p}                           레이저 포인터 자리 (쪽 px · 없으면 null)
//   보내는 사건 audience-ready (뜨자마자 · 주 창이 지금 상태를 다시 보낸다) · audience-key {d | esc} (이 창에서 누른 키 · 누르기)
// 앱 명령은 부르지 않는다 — 이 창에는 권한이 없다 (capabilities/audience.json)
import { emit, listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { drawsTransition, type SlideRef } from "../lib/deck";
import type { Stroke } from "../lib/ink";
import { ask, tell } from "../lib/frames";
import { useDeck } from "../lib/store";
import { trClass, useMorph } from "./TransitionFx";
import { InkSvg } from "./ShowTools";
import { SlideFrame } from "./Workspace";

export type AudienceMsg =
	| { t: "slide"; id: string; size: { w: number; h: number }; slide: SlideRef; rev: number; from: SlideRef | null; fromRev: number; dir: 1 | -1 }
	| { t: "anim"; shown: number; play: boolean }
	| { t: "trig"; x: number; y: number }
	| { t: "ended"; on: boolean }
	| { t: "tools"; strokes: Stroke[]; on: boolean; screen: "black" | "white" | null; zoom: [number, number] | null }
	| { t: "laser"; p: [number, number] | null };

export default function Audience() {
	const [st, setSt] = useState<Extract<AudienceMsg, { t: "slide" }> | null>(null);
	const [ended, setEnded] = useState(false);
	const [box, setBox] = useState({ w: innerWidth, h: innerHeight });
	const [tr, setTr] = useState(false);
	const [tools, setTools] = useState<Extract<AudienceMsg, { t: "tools" }> | null>(null);
	// 지금 쪽의 슬라이드 창 · 마지막으로 받은 묶음 수 — 창이 늦게 읽히면 읽힌 뒤 그 상태로 맞춘다
	const win = useRef<Window | null>(null);
	const shown = useRef(0);
	// 새 쪽 창이 다 그려질 때까지(rt.js settle) 마지막으로 보이던 쪽을 그대로 둔다 (2026.12.03 · 발표자 보기 Show.tsx 와 같다).
	// 전에는 쪽이 바뀌자마자 앞 쪽 층을 걷어 새 문서가 그려지기 전의 흰 바탕이 번쩍였다. ready — 다 그려져 보인 쪽 (지금 쪽이 아니면 그 층을 남긴다)
	const [ready, setReady] = useState<{ r: SlideRef; rev: number } | null>(null);
	const cur = useRef<string | null>(null);
	useEffect(() => {
		const un = listen<AudienceMsg>("audience", ({ payload: m }) => {
			if (m.t === "slide") {
				useDeck.setState({ id: m.id });
				win.current = null;
				shown.current = m.dir > 0 ? 0 : 9999;
				cur.current = m.slide.id;
				setEnded(false);
				setSt(m);
				setTr(!!(m.from && drawsTransition(m.slide.transition)));
			} else if (m.t === "anim") {
				shown.current = m.shown;
				tell(win.current, { t: "anim", shown: m.shown, play: m.play });
			} else if (m.t === "trig") tell(win.current, { t: "triggerAt", x: m.x, y: m.y });
			else if (m.t === "ended") setEnded(m.on);
			else if (m.t === "tools") setTools(m);
		});
		void emit("audience-ready");
		const r = () => setBox({ w: innerWidth, h: innerHeight });
		addEventListener("resize", r);
		const k = (e: KeyboardEvent) => {
			const d = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key) ? -1 : 0;
			if (e.key === "Escape") void emit("audience-key", { esc: true });
			else if (d) void emit("audience-key", { d });
			else return;
			e.preventDefault();
		};
		addEventListener("keydown", k);
		return () => { void un.then((f) => f()); removeEventListener("resize", r); removeEventListener("keydown", k); };
	}, []);
	// 형태 변환 — 발표자 보기와 같이 두 쪽의 창이 뜨면 맞춘 뒤 그린다
	const morphOn = tr && !!st?.from && st.slide.transition?.kind === "morph";
	const morph = useMorph(morphOn, st?.from?.id ?? null, st?.slide.id ?? "", st?.slide.transition?.dur ?? 2);
	const waiting = !!st && ready?.r.id !== st.slide.id;
	// 답이 없어도 2초 뒤에는 보인다
	useEffect(() => {
		if (!st) return;
		const m = st, h = setTimeout(() => { if (cur.current === m.slide.id) setReady({ r: m.slide, rev: m.rev }); }, 2000);
		return () => clearTimeout(h);
	}, [st?.slide.id]);
	// 전환이 끝나면 앞 쪽을 걷는다. 새 쪽이 다 그려진 뒤에 시작하므로 시간도 그때부터 잰다
	useEffect(() => {
		if (!tr || !st?.slide.transition || (waiting && !morphOn) || (morphOn && !morph.run)) return;
		const id = setTimeout(() => setTr(false), st.slide.transition.dur * 1000 + 60);
		return () => clearTimeout(id);
	}, [tr, st, morph.run, waiting]);
	if (!st) return <div className="show audience" />;
	const s = Math.min(box.w / st.size.w, box.h / st.size.h);
	const w = st.size.w * s, h = st.size.h * s;
	const t = st.slide.transition;
	// 앞에 깔 층: 전환 중이면 앞 쪽, 아니면 기다리는 동안 마지막으로 보이던 쪽. 지금 쪽과 같은 쪽이면 하나만 (같은 key 가 둘 서지 않게)
	const under = tr && st.from ? { r: st.from, rev: st.fromRev } : waiting ? ready : null;
	const layers = (under && under.r.id !== st.slide.id ? [under] : []).concat([{ r: st.slide, rev: st.rev }]);
	return (
		<div className="show audience" onClick={() => void emit("audience-key", { d: 1 })} onContextMenu={(e) => { e.preventDefault(); void emit("audience-key", { d: -1 }); }}>
			{ended
				? null
				: <div className={"show-sheet" + (waiting && tr && !morphOn ? " tr-wait" : "")} style={{ width: w, height: h, left: (box.w - w) / 2, top: (box.h - h) / 2, ...(tr && t ? { "--tr": `${t.dur}s` } as React.CSSProperties : {}) }}>
					<div className="show-zoom" style={tools?.zoom ? { transformOrigin: `${(tools.zoom[0] / st.size.w) * 100}% ${(tools.zoom[1] / st.size.h) * 100}%`, transform: "scale(2)" } : undefined}>
					{layers.map(({ r, rev }) => (
						<div key={r.id} className={"show-layer" + (tr && t ? trClass(t, r === st.slide, !!st.from, morph.run) : "") + (r === st.slide && waiting && !tr ? " show-wait" : "")}>
							<SlideFrame file={r.file} rev={rev} w={st.size.w} h={st.size.h} width={w}
								onPlay={(fw) => {
									morph.register(r.id, fw);
									if (r !== st.slide) return void tell(fw, { t: "anim", shown: 9999 });
									win.current = fw;
									tell(fw, { t: "anim", shown: shown.current, play: false });
									const m = st;
									void ask(fw, { t: "settle" }, 1500).catch(() => {}).then(() => { if (cur.current === m.slide.id) setReady({ r: m.slide, rev: m.rev }); });
								}} />
						</div>
					))}
					<div className="show-cover" />
					{tools?.on !== false && <div className="show-ink"><InkSvg w={st.size.w} h={st.size.h} strokes={tools?.strokes || []} /></div>}
					<AudienceLaser w={st.size.w} h={st.size.h} />
					</div>
				</div>}
			{tools?.screen && <div className={"show-screen " + tools.screen} />}
		</div>
	);
}

/** 레이저 점만 따로 그린다. 자리를 받을 때마다 쪽 창까지 다시 그리지 않게 */
function AudienceLaser({ w, h }: { w: number; h: number }) {
	const [laser, setLaser] = useState<[number, number] | null>(null);
	useEffect(() => {
		const un = listen<AudienceMsg>("audience", ({ payload: m }) => { if (m.t === "laser") setLaser(m.p); });
		return () => { void un.then((f) => f()); };
	}, []);
	if (!laser) return null;
	return <div className="show-ink"><InkSvg w={w} h={h} strokes={[]} laser={laser} /></div>;
}
