// 처음 화면의 눈 — 12월 한 달만 은은하게 내리는 이스터 에그 (2026.12.03 · 사용자).
// 화면 위에 마우스를 받지 않는 캔버스 하나를 깔고 작은 눈송이 몇십 개를 천천히 떨어뜨린다. 카드 · 단추는 그대로 눌린다.
// 움직임 줄이기(prefers-reduced-motion)를 켠 PC 에서는 내리지 않는다. 창을 내리면 requestAnimationFrame 이 멈춰 쉬는 동안 일하지 않는다.
// 어두운 테마에서만 내린다 — 밝은 테마에서는 눈이 잘 보이지 않고 화면이 지저분해 보인다 (사용자 · 2026.12.03). 테마를 바꾸면 바로 따른다(App.tsx useTheme 의 data-theme).
import { useEffect, useRef, useState } from "react";

/** 12월인가 — 이 PC 의 날짜로 (1일부터 31일까지) */
export const isSnowSeason = (d = new Date()) => d.getMonth() === 11;

interface Flake { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number }

/** 지금 어두운 테마인가 — <html data-theme> 를 지켜본다 (Mascot.tsx 의 머리 위 눈도 쓴다) */
export function useDark() {
	const read = () => document.documentElement.dataset.theme === "dark";
	const [dark, setDark] = useState(read);
	useEffect(() => {
		const mo = new MutationObserver(() => setDark(read()));
		mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
		return () => mo.disconnect();
	}, []);
	return dark;
}

export default function Snow() {
	const dark = useDark();
	return isSnowSeason() && dark ? <Flakes /> : null;
}

function Flakes() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const cv = ref.current;
		if (!cv || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const ctx = cv.getContext("2d");
		if (!ctx) return;
		let w = 0, h = 0, raf = 0, last = performance.now();
		const flakes: Flake[] = [];
		const make = (top: boolean): Flake => ({
			x: Math.random() * w,
			y: top ? -10 : Math.random() * h,
			r: 0.8 + Math.random() * 1.8,
			vy: 12 + Math.random() * 22,
			sway: 6 + Math.random() * 14,
			phase: Math.random() * Math.PI * 2,
			a: [0.3, 0.4, 0.5, 0.58][Math.floor(Math.random() * 4)],
		});
		const fit = () => {
			const dpr = devicePixelRatio || 1;
			w = cv.clientWidth; h = cv.clientHeight;
			cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			// 넓이에 맞춰 수를 정한다 — 큰 창에서도 성기게
			const n = Math.min(90, Math.round((w * h) / 22000));
			while (flakes.length < n) flakes.push(make(false));
			flakes.length = n;
		};
		// 같은 밝기끼리 모아 한 번에 칠한다. 눈송이마다 색을 바꾸면 처음 화면이 내내 바빠진다
		const bands = [0.3, 0.4, 0.5, 0.58];
		const tick = (now: number) => {
			raf = 0;
			if (document.hidden) return;
			const dt = (now - last) / 1000;
			// 천천히 내리는 눈은 초당 서른 장이면 충분하다. 카드 그림 굽기와 프레임을 다투지 않게
			if (dt < 0.032) { raf = requestAnimationFrame(tick); return; }
			last = now;
			const step = Math.min(0.05, dt);
			for (const f of flakes) {
				f.y += f.vy * step;
				f.phase += step * 0.8;
				if (f.y > h + 10) Object.assign(f, make(true));
			}
			ctx.clearRect(0, 0, w, h);
			ctx.fillStyle = "#fff";
			for (const a of bands) {
				ctx.globalAlpha = a;
				ctx.beginPath();
				for (const f of flakes) {
					if (f.a !== a) continue;
					const x = f.x + Math.sin(f.phase) * f.sway;
					ctx.moveTo(x + f.r, f.y);
					ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
				}
				ctx.fill();
			}
			ctx.globalAlpha = 1;
			raf = requestAnimationFrame(tick);
		};
		const wake = () => { if (!document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
		const ro = new ResizeObserver(fit);
		ro.observe(cv);
		fit();
		const begin = () => wake();
		const idle = typeof requestIdleCallback === "function"
			? requestIdleCallback(begin, { timeout: 700 })
			: window.setTimeout(begin, 400);
		document.addEventListener("visibilitychange", wake);
		return () => {
			if (typeof requestIdleCallback === "function" && typeof idle === "number") cancelIdleCallback(idle);
			else clearTimeout(idle as number);
			document.removeEventListener("visibilitychange", wake);
			cancelAnimationFrame(raf);
			ro.disconnect();
		};
	}, []);
	return <canvas ref={ref} className="snow" aria-hidden />;
}
