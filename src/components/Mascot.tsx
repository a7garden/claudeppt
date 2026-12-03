// 제목 줄 가운데의 마스코트. 앱 아이콘의 산호빛 도마뱀이다 (2026.12.03).
//   눈은 마우스를 따라가고 가끔 깜빡인다. 누르면 살짝 눌리고 눈웃음을 짓는다.
//   누르면 하는 일: 덱에서는 대화칸을 펴고 요청칸에 커서를 둔다(Ctrl+B 를 몰라도 Claude 에게 바로 말을 건다),
//   처음 화면에서는 새 덱 주제 칸으로 간다.
// 2026.12.03 : 몸을 손으로 그린 SVG 에서 아이콘 그림(눈만 지운 것 · assets/mascot-body.png)으로 바꿨다.
//   원 여러 개로 이은 발가락 · 모서리가 작은 크기에서 울퉁불퉁하게 보였다. 눈만 그림 조각으로 얹어 움직인다.
//   몸 기울기 · 뛰기 · 꼬리 흔들기 · 작업 중 두리번거림도 걷었다. 머리와 손발이 함께 기울어 어색했고, 제목 줄에서 눈에 거슬렸다.
//   작고 단순하게 둔다: 크기 34px 에서 20px 로 · 움직임은 눈 따라가기 · 깜빡임 · 누를 때 눈웃음만.
//   몸 그림은 design/icon-1024.png 의 눈 자리를 몸 색으로 칠하고 내용 상자(41,187 ~ 983,876)로 잘라 96px 로 줄인 것이다.
//   아래 좌표는 그 잘린 그림의 1024 배율 좌표다.
import { useEffect, useRef, useState } from "react";
import body from "../assets/mascot-body.png";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { openTalk } from "./Talk";

const EYE = "#391b10";
const W = 942, H = 689;
/** 눈 (아이콘에서 잰 자리) · 눈이 움직일 수 있는 폭 */
const EYES = [251, 605].map((x) => ({ x, y: 233, w: 67, h: 140 }));
const REACH_X = 46, REACH_Y = 32;

export default function Mascot() {
	const t = useT();
	const deck = useDeck((s) => !!s.deck);
	const busy = useDeck((s) => !!s.running);
	const btn = useRef<HTMLButtonElement>(null);
	const look = useRef<SVGGElement>(null);
	const [blink, setBlink] = useState(false);
	const [happy, setHappy] = useState(false);

	// 눈: 그릴 때마다 React 를 거치지 않고 transform 만 바꾼다(부드러움은 CSS transition). 마우스가 창 밖이면 정면을 본다.
	// 슬라이드 창(iframe) 위에서는 움직임이 이 문서에 오지 않아 마지막 자리를 보고 있다.
	// 도마뱀 자리는 제목 줄이 바뀔 때만 잰다. 마우스가 움직일 때마다 재면, 쪽을 끄는 동안 창 전체가 다시 배치된다.
	useEffect(() => {
		let raf = 0, x = 0, y = 0, away = true;
		let cx = 0, cy = 0, px = Number.NaN, py = Number.NaN;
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
			if (!look.current) return;
			let ex = 0, ey = 0;
			if (!away) {
				const dx = x - cx, dy = y - cy;
				const d = Math.hypot(dx, dy) || 1;
				// 가까우면 덜 굴린다. 바로 위에서는 정면을 보고, 200px 밖이면 끝까지 본다
				const k = Math.min(1, d / 200);
				ex = (dx / d) * REACH_X * k;
				ey = (dy / d) * REACH_Y * k;
			}
			// 같은 자리면 쓰지 않는다. 눈 좌표는 1024 배율이라 1 단위는 화면의 1/47px 이다
			const rx = Math.round(ex), ry = Math.round(ey);
			if (rx === px && ry === py) return;
			px = rx; py = ry;
			look.current.style.transform = `translate(${rx}px, ${ry}px)`;
		};
		const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; away = false; if (!raf) raf = requestAnimationFrame(draw); };
		const leave = (e: MouseEvent) => { if (!e.relatedTarget) { away = true; if (!raf) raf = requestAnimationFrame(draw); } };
		addEventListener("pointermove", move, { passive: true });
		document.addEventListener("mouseout", leave);
		return () => { removeEventListener("pointermove", move); document.removeEventListener("mouseout", leave); removeEventListener("resize", measure); ro.disconnect(); cancelAnimationFrame(raf); };
	}, [deck]);

	// 깜빡임: 3 ~ 7초마다 한 번
	useEffect(() => {
		let timer = 0;
		const next = () => {
			timer = window.setTimeout(() => {
				setBlink(true);
				timer = window.setTimeout(() => { setBlink(false); next(); }, 130);
			}, 3000 + Math.random() * 4000);
		};
		next();
		return () => clearTimeout(timer);
	}, []);

	const poke = () => {
		setHappy(true);
		window.setTimeout(() => setHappy(false), 650);
		if (deck) openTalk();
		else {
			const brief = document.getElementById("brief");
			brief?.scrollIntoView({ block: "nearest" });
			brief?.focus();
		}
	};

	const label = !deck ? t("mascotNew") : busy ? t("mascotBusy") : t("mascotAsk");
	return (
		<button ref={btn} className={"mascot" + (blink && !happy ? " blink" : "")} onClick={poke} title={label} aria-label={label}>
			<svg width="20" height={(20 * H) / W} viewBox={`0 0 ${W} ${H}`} aria-hidden>
				<image href={body} width={W} height={H} />
				<g ref={look} className="m-look">
					{happy ? (
						<g fill="none" stroke={EYE} strokeWidth="38" strokeLinecap="round">
							{EYES.map((e) => <path key={e.x} d={`M${e.x - 4} ${e.y + 96}Q${e.x + e.w / 2} ${e.y - 6} ${e.x + e.w + 4} ${e.y + 96}`} />)}
						</g>
					) : (
						<g className="m-eyes" fill={EYE}>
							{EYES.map((e) => <rect key={e.x} x={e.x} y={e.y} width={e.w} height={e.h} rx={e.w / 2} />)}
						</g>
					)}
				</g>
			</svg>
		</button>
	);
}
