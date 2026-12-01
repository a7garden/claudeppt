// 옆으로 넘치는 띠의 스크롤 — 리본 도구 줄이 쓴다 (2026.12.01)
// 기본 스크롤바는 화살표 단추가 달린 회색 막대가 도구 줄 아래 10px 를 늘 먹고, 묶음 이름 위를 덮었다.
// 기본 막대는 숨기고(자리를 먹지 않는다) 그 위에 얇은 막대를 띄운다. 막대는 마우스를 올렸거나 굴리는 동안만 보이고, 끌어서 옮길 수 있다.
// 넘친 쪽 가장자리에는 흐려지는 띠와 화살표를 두어 「더 있다」를 알린다. 누르면 한 화면의 2/3 씩 민다. 세로 휠은 옆으로 민다(onWheel 은 부르는 쪽).
import { type HTMLAttributes, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

interface View { over: boolean; start: number; size: number; atStart: boolean; atEnd: boolean }
const NONE: View = { over: false, start: 0, size: 1, atStart: true, atEnd: true };

export function HScroll({ children, className, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	const [v, setV] = useState<View>(NONE);
	// 굴리는 중 — 마우스가 밖에 있어도(터치패드 · 탭을 바꿔 맨 앞으로 돌아갈 때) 막대를 잠깐 보인다
	const [moving, setMoving] = useState(false);
	const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
	const measure = () => {
		const el = box.current;
		if (!el) return;
		const { scrollLeft: l, scrollWidth: w, clientWidth: c } = el;
		const over = w > c + 1;
		const n = over ? { over, start: l / w, size: c / w, atStart: l <= 1, atEnd: l + c >= w - 1 } : NONE;
		// 같으면 그대로 — 그리기마다 재므로 새 값을 넣으면 끝없이 다시 그린다
		setV((o) => (o.over === n.over && o.start === n.start && o.size === n.size && o.atStart === n.atStart && o.atEnd === n.atEnd ? o : n));
	};
	useLayoutEffect(measure);
	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		// 탭을 바꾸면 안쪽 내용 폭이 바뀐다 — 안쪽 첫 겹도 지켜본다
		const mo = new MutationObserver(() => { for (const c of el.children) ro.observe(c); measure(); });
		mo.observe(el, { childList: true });
		for (const c of el.children) ro.observe(c);
		return () => { ro.disconnect(); mo.disconnect(); clearTimeout(idle.current); };
	}, []);
	const onScroll = () => {
		measure();
		setMoving(true);
		clearTimeout(idle.current);
		idle.current = setTimeout(() => setMoving(false), 700);
	};
	const nudge = (d: 1 | -1) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.66, behavior: "smooth" });
	// 막대 끌기 — 막대가 움직인 비율만큼 내용을 민다
	const drag = (e: React.PointerEvent<HTMLDivElement>) => {
		const el = box.current;
		if (!el) return;
		e.preventDefault();
		const bar = e.currentTarget;
		bar.setPointerCapture(e.pointerId);
		const x0 = e.clientX;
		const l0 = el.scrollLeft;
		const k = el.scrollWidth / el.clientWidth;
		const move = (m: PointerEvent) => { el.scrollLeft = l0 + (m.clientX - x0) * k; };
		const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up); };
		bar.addEventListener("pointermove", move);
		bar.addEventListener("pointerup", up);
		bar.addEventListener("pointercancel", up);
	};
	return (
		<div className={"hs" + (v.over ? " over" : "") + (moving ? " moving" : "")}>
			<div ref={box} className={"hs-box " + (className || "")} {...rest} onScroll={onScroll}>{children}</div>
			{v.over && !v.atStart && (
				<button className="hs-edge l" tabIndex={-1} aria-hidden onClick={() => nudge(-1)}>
					<svg width="10" height="10" viewBox="0 0 10 10"><path d="M6.5 2 3.5 5l3 3" /></svg>
				</button>
			)}
			{v.over && !v.atEnd && (
				<button className="hs-edge r" tabIndex={-1} aria-hidden onClick={() => nudge(1)}>
					<svg width="10" height="10" viewBox="0 0 10 10"><path d="M3.5 2l3 3-3 3" /></svg>
				</button>
			)}
			{v.over && (
				<div className="hs-track" aria-hidden>
					<div className="hs-thumb" style={{ left: `${v.start * 100}%`, width: `${v.size * 100}%` }} onPointerDown={drag} />
				</div>
			)}
		</div>
	);
}
