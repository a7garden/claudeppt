// 처음 화면의 눈 — 12월 한 달만 은은하게 내리는 이스터 에그 (2026.12.03 · 사용자).
// 화면 위에 마우스를 받지 않는 캔버스 하나를 깔고 작은 눈송이 몇십 개를 천천히 떨어뜨린다. 카드 · 단추는 그대로 눌린다.
// 움직임 줄이기(prefers-reduced-motion)를 켠 PC 에서는 내리지 않는다. 창을 내리면 requestAnimationFrame 이 멈춰 쉬는 동안 일하지 않는다.
// 눈 색은 바탕 밝기를 보고 고른다 — 어두운 바탕에는 흰 눈, 밝은 바탕에는 옅은 푸른 회색(흰 눈은 흰 바탕에서 보이지 않는다).
import { useEffect, useRef } from "react";

/** 12월인가 — 이 PC 의 날짜로 (1일부터 31일까지) */
export const isSnowSeason = (d = new Date()) => d.getMonth() === 11;

interface Flake { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number }

/** 바탕이 밝은가 — 가장 가까운 불투명한 바탕색의 밝기로 */
function lightBehind(el: HTMLElement | null) {
	for (let n = el; n; n = n.parentElement) {
		const m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
		if (!m || (m.length > 3 && +m[3] === 0)) continue;
		const [r, g, b] = m.map(Number);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
	}
	return !matchMedia("(prefers-color-scheme: dark)").matches;
}

export default function Snow() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const cv = ref.current;
		if (!cv || !isSnowSeason() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const ctx = cv.getContext("2d");
		if (!ctx) return;
		let w = 0, h = 0, raf = 0, last = performance.now();
		let color = "255,255,255";
		const flakes: Flake[] = [];
		const make = (top: boolean): Flake => ({
			x: Math.random() * w,
			y: top ? -10 : Math.random() * h,
			r: 0.8 + Math.random() * 1.8,
			vy: 12 + Math.random() * 22,
			sway: 6 + Math.random() * 14,
			phase: Math.random() * Math.PI * 2,
			a: 0.25 + Math.random() * 0.35,
		});
		const fit = () => {
			const dpr = devicePixelRatio || 1;
			w = cv.clientWidth; h = cv.clientHeight;
			cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			color = lightBehind(cv.parentElement) ? "120,150,190" : "255,255,255";
			// 넓이에 맞춰 수를 정한다 — 큰 창에서도 성기게
			const n = Math.min(90, Math.round((w * h) / 22000));
			while (flakes.length < n) flakes.push(make(false));
			flakes.length = n;
		};
		const tick = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			ctx.clearRect(0, 0, w, h);
			for (const f of flakes) {
				f.y += f.vy * dt;
				f.phase += dt * 0.8;
				if (f.y > h + 10) Object.assign(f, make(true));
				const x = f.x + Math.sin(f.phase) * f.sway;
				ctx.beginPath();
				ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
				ctx.fillStyle = `rgba(${color},${f.a})`;
				ctx.fill();
			}
			raf = requestAnimationFrame(tick);
		};
		const ro = new ResizeObserver(fit);
		ro.observe(cv);
		fit();
		raf = requestAnimationFrame(tick);
		return () => { cancelAnimationFrame(raf); ro.disconnect(); };
	}, []);
	if (!isSnowSeason()) return null;
	return <canvas ref={ref} className="snow" aria-hidden />;
}
