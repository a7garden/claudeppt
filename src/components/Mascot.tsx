// 제목 줄 가운데의 마스코트. 앱 아이콘의 산호빛 도마뱀(design/icon-1024.png)을 SVG 로 다시 그렸다 (2026.12.03).
//   눈은 마우스를 따라가고 가끔 깜빡인다. 올리면 한 번 뛰고 꼬리를 흔든다. 누르면 몸을 움찔하고 눈웃음을 짓는다.
//   누르면 하는 일: 덱에서는 대화칸을 펴고 요청칸에 커서를 둔다(Ctrl+B 를 몰라도 Claude 에게 바로 말을 건다),
//   처음 화면에서는 새 덱 주제 칸으로 간다.
//   Claude 가 작업 중이면 몸을 들썩이며 두리번거린다. 대화칸을 접어 두어도 일하는 중인지 제목 줄에서 보인다.
//   png 가 아니라 그림 조각으로 둔 까닭: 눈 · 꼬리 · 몸을 따로 움직여야 한다.
import { useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { openTalk } from "./Talk";

const EYE = "#391b10";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Mascot() {
	const t = useT();
	const deck = useDeck((s) => !!s.deck);
	const busy = useDeck((s) => !!s.running);
	const btn = useRef<HTMLButtonElement>(null);
	const look = useRef<SVGGElement>(null);
	const lean = useRef<SVGGElement>(null);
	const squash = useRef<SVGGElement>(null);
	const [blink, setBlink] = useState(false);
	const [happy, setHappy] = useState(false);

	// 눈 · 몸 기울기: 그릴 때마다 React 를 거치지 않고 transform 만 바꾼다. 마우스가 창 밖이면 정면을 본다.
	// 슬라이드 창(iframe) 위에서는 움직임이 이 문서에 오지 않아 마지막 자리를 보고 있다.
	// 도마뱀 자리는 제목 줄이 바뀔 때만 잰다. 마우스가 움직일 때마다 재면, 쪽을 끄는 동안 창 전체가 다시 배치된다.
	useEffect(() => {
		let raf = 0, x = 0, y = 0, away = true;
		let cx = 0, cy = 0, px = Number.NaN, py = Number.NaN, pt = Number.NaN;
		const b = btn.current;
		const measure = () => {
			if (!b) return;
			const r = b.getBoundingClientRect();
			cx = r.left + r.width / 2;
			cy = r.top + r.height / 2;
		};
		measure();
		const ro = new ResizeObserver(measure);
		if (b) ro.observe(b);
		const center = b?.parentElement;
		if (center) ro.observe(center);
		const bar = b?.closest(".titlebar");
		if (bar && bar !== center) ro.observe(bar);
		addEventListener("resize", measure);
		const draw = () => {
			raf = 0;
			if (!look.current || !lean.current) return;
			let ex = 0, ey = 0, tilt = 0;
			if (!away) {
				const dx = x - cx, dy = y - cy;
				const d = Math.hypot(dx, dy) || 1;
				// 바로 위에 있으면 덜 굴린다. 멀리 있는 것을 볼 때만 눈이 끝까지 간다
				const k = Math.min(1, d / 140);
				ex = (dx / d) * 5.5 * k;
				ey = (dy / d) * 4.5 * k;
				tilt = Math.max(-1, Math.min(1, dx / 500)) * 7;
			}
			const rx = Math.round(ex * 20) / 20, ry = Math.round(ey * 20) / 20, rt = Math.round(tilt * 20) / 20;
			if (rx === px && ry === py && rt === pt) return;
			px = rx; py = ry; pt = rt;
			look.current.style.transform = `translate(${rx}px, ${ry}px)`;
			lean.current.style.transform = `rotate(${rt}deg)`;
		};
		const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; away = false; if (!raf) raf = requestAnimationFrame(draw); };
		const leave = (e: MouseEvent) => { if (!e.relatedTarget) { away = true; if (!raf) raf = requestAnimationFrame(draw); } };
		addEventListener("pointermove", move, { passive: true });
		document.addEventListener("mouseout", leave);
		return () => { removeEventListener("pointermove", move); document.removeEventListener("mouseout", leave); removeEventListener("resize", measure); ro.disconnect(); cancelAnimationFrame(raf); };
	}, [deck]);

	// 깜빡임: 2.5 ~ 6초마다 한 번, 가끔은 두 번
	useEffect(() => {
		let timer = 0;
		const next = () => {
			timer = window.setTimeout(() => {
				setBlink(true);
				timer = window.setTimeout(() => {
					setBlink(false);
					if (Math.random() < 0.25) timer = window.setTimeout(() => { setBlink(true); timer = window.setTimeout(() => { setBlink(false); next(); }, 110); }, 160);
					else next();
				}, 120);
			}, 2500 + Math.random() * 3500);
		};
		next();
		return () => clearTimeout(timer);
	}, []);

	const poke = () => {
		setHappy(true);
		window.setTimeout(() => setHappy(false), 700);
		if (!still()) squash.current?.animate(
			[{ transform: "scale(1, 1)" }, { transform: "scale(1.14, 0.84)" }, { transform: "scale(0.94, 1.1)" }, { transform: "scale(1, 1)" }],
			{ duration: 380, easing: "ease-out" },
		);
		if (deck) openTalk();
		else {
			const brief = document.getElementById("brief");
			brief?.scrollIntoView({ block: "nearest" });
			brief?.focus();
		}
	};

	const label = !deck ? t("mascotNew") : busy ? t("mascotBusy") : t("mascotAsk");
	return (
		<button ref={btn} className={"mascot" + (busy ? " busy" : "") + (blink && !happy ? " blink" : "")} onClick={poke} title={label} aria-label={label}>
			<svg className="m-svg" width="34" height="26" viewBox="2 14 96 74" aria-hidden>
				<g ref={lean} className="m-lean">
					<g ref={squash} className="m-squash">
						<g className="m-tail"><path d="M83 74C89 75 93 71 95 66.5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></g>
						<g fill="currentColor">
							<ellipse cx="19" cy="76.5" rx="8" ry="4.5" /><circle cx="11.5" cy="78" r="4.3" /><circle cx="18.5" cy="82" r="4" /><circle cx="25.5" cy="80" r="3.9" />
							<ellipse cx="76" cy="77" rx="8" ry="4.5" /><circle cx="68.5" cy="80" r="3.9" /><circle cx="75.5" cy="82" r="4" /><circle cx="82.5" cy="78.5" r="4.2" />
							<path d="M50 26C55 26 58 25 60 23C66 17 79 17 83 27L85 33C90 40 93 47 93 55C93 64 89 71 85 74C78 79 62 80 50 80C38 80 22 79 15 74C11 71 7 64 7 55C7 47 10 40 15 33L17 27C21 17 34 17 40 23C42 25 45 26 50 26Z" />
						</g>
						<g ref={look} className="m-look">
							<g className="m-scan">
								{happy ? (
									<g fill="none" stroke={EYE} strokeWidth="4" strokeLinecap="round">
										<path d="M27 51Q31.7 42 36.4 51" /><path d="M62 51Q66.7 42 71.4 51" />
									</g>
								) : (
									<g className="m-eyes" fill={EYE}>
										<rect x="27.5" y="40" width="8.4" height="16" rx="4.2" /><rect x="62.5" y="40" width="8.4" height="16" rx="4.2" />
									</g>
								)}
							</g>
						</g>
					</g>
				</g>
			</svg>
		</button>
	);
}
