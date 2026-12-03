// 선택 영역 색 — Figma 「Selection colors」 (2026.12.03). 고른 것(없으면 지금 슬라이드)에 쓰인 색을 보이고 한꺼번에 바꾼다.
// 점검 「서식」이 잡은 템플릿 밖 색을 Claude 를 거치지 않고 테마 색으로 묶는 길이다. 색을 세고 바꾸는 일은 슬라이드 창이 한다 (rt.js paintList · swapPaint)
//
// 판의 중심은 「테마 밖 색」이다 — 이 판을 여는 까닭이 대개 그것이라서. 줄마다 가장 가까운 테마 색을 제안해 한 번에 바꾸고,
// 여럿이면 「모두 제안대로」 한 걸음. 테마 색은 아래에 작게 둔다(다른 테마 색으로 옮길 때만 쓴다).
// 줄에 마우스를 올리면 쪽에서 그 색을 쓴 곳에 점선 테가 뜬다 (rt.js paintMark).
// 2026.12.03 : 처음 판은 많이 쓴 차례로 모든 색을 같은 무게로 늘어놓아, 무엇이 테마 밖인지 · 무엇으로 바꿀지를 사용자가 직접 견줘야 했다
//
// 찾기 막대 자리(useFind 「paints」)에 뜬다 — 찾기 · 링크 창과 겹치지 않게
import { useEffect, useMemo, useState } from "react";
import { ask, onFrame, tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { type Fit, fitHex, fitTheme } from "../lib/paintFit";
import { STD, THEME } from "../lib/textMenu";
import { useFind } from "./Find";
import { ColorPanel, themeSwatches, useThemeVars } from "./Ribbon";

/** 쓰인 색 하나 — hex 는 # 없는 대문자 · n 은 쓴 곳의 수 · kinds 는 어디에 쓰였는지 */
export interface Paint { hex: string; alpha: number; n: number; kinds: ("text" | "fill" | "line" | "svg")[] }
/** theme — 테마 변수 → 그려진 색(hex, # 없음). picked — 고른 개체 수 (0 이면 「고른 것」 범위가 없다) */
type Paints = { scope: "sel" | "slide"; picked: number; list: Paint[]; theme: Record<string, string> };

const keyOf = (p: Pick<Paint, "hex" | "alpha">) => p.hex + (p.alpha < 1 ? "/" + p.alpha : "");

/** 변수 이름 → 화면 이름 (강조 · 글자 · 보조 색 1 …) */
function varName(v: string, t: ReturnType<typeof useT>) {
	const k = THEME.find(([x]) => x === v)?.[1];
	return k ? t(k) : /^--c\d$/.test(v) ? `${t("paletteMore")} ${v.slice(3)}` : v;
}

/** 맞춘 색의 이름 — 「강조」 · 옅게 · 짙게 했으면 「강조 12%」 */
const fitName = (f: Fit, t: ReturnType<typeof useT>) => varName(f.v, t) + (f.pct != null ? ` ${f.pct}%` : "");

export function PaintBox({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const vars = useThemeVars();
	const [data, setData] = useState<Paints | null>(null);
	const [whole, setWhole] = useState(false);
	const [open, setOpen] = useState<string | null>(null);

	// 열 때 · 고른 것이 바뀔 때 · 범위를 바꿀 때 다시 센다 (슬라이드 창이 고른 것을 sel 로 알린다). 잇달아 오면 한 번만
	useEffect(() => {
		let on = true, h = 0;
		const take = (m: Partial<Paints>) => { if (on) setData({ scope: m.scope ?? "slide", picked: m.picked ?? 0, list: m.list ?? [], theme: m.theme ?? {} }); };
		const load = () => {
			clearTimeout(h);
			h = window.setTimeout(() => { if (win.current) ask<Paints & { t: string }>(win.current, { t: "paints", whole }, 3000).then(take, () => {}); }, 120);
		};
		load();
		const off = onFrame((m, src) => {
			if (src !== win.current) return;
			// 바꾼 뒤 슬라이드 창이 새 목록을 바로 보낸다
			if (m.t === "paints" && !m.req) take(m as Partial<Paints>);
			else if (m.t === "sel" || m.t === "ready") load();
		});
		return () => { on = false; clearTimeout(h); off(); tell(win.current, { t: "paintHover", key: null }); };
	}, [whole]);
	useEffect(() => { setOpen(null); }, [data?.scope]);

	// 점검과 같은 기준으로 가른다 (paintFit.ts) — 테마 밖은 제안이 있는 것과 없는 것(색상이 너무 다른 것) 모두 위에
	const rows = useMemo(() => (data?.list ?? []).map((p) => ({ p, fit: fitTheme(p.hex, data!.theme) })), [data]);
	const off = rows.filter((r) => !r.fit?.themed), inTheme = rows.filter((r) => r.fit?.themed);
	const fixable = off.filter((r) => r.fit);
	const swap = (pairs: { from: Paint; to: string }[]) => {
		tell(win.current, { t: "cmd", cmd: "paintSwap", v: { whole, pairs: pairs.map((x) => ({ from: { hex: x.from.hex, alpha: x.from.alpha }, to: x.to })) } });
		setOpen(null);
	};
	const hover = (p: Paint | null) => tell(win.current, { t: "paintHover", key: p ? keyOf(p) : null, whole });
	const where = (p: Paint) => `${p.kinds.map((k) => t(`paintKind_${k}` as Key)).join(" · ")} · ${t("paintUses").replace("{n}", String(p.n))}`;
	const picker = (p: Paint) => open === keyOf(p) && (
		<div className="rb-menu paint-pick">
			<ColorPanel current={p.hex} vars={vars} std={STD} theme={themeSwatches(vars, t)} onPick={(c) => swap([{ from: p, to: c }])} close={() => setOpen(null)} />
		</div>
	);
	const Chip = ({ p }: { p: Paint }) => <span className="chip" style={{ background: `#${p.hex}`, opacity: p.alpha }} />;

	return (
		<div className="findbar paintbox" role="dialog" aria-label={t("paintTitle")} onKeyDown={(e) => {
			if (e.key === "Escape") { if (open) setOpen(null); else close(); e.stopPropagation(); }
			e.stopPropagation();
		}}>
			<div className="row head">
				<b>{t("paintTitle")}</b>
				<span className="grow" />
				<button onClick={close} title={`${t("close")} (Esc)`} aria-label={t("close")}>×</button>
			</div>
			{/* 범위 — 고른 것이 있을 때만 고른다. 없으면 이 슬라이드 */}
			{data && (data.picked > 0 ? (
				<div className="seg" role="radiogroup" aria-label={t("paintScope")}>
					<button role="radio" aria-checked={!whole} onClick={() => setWhole(false)}>{t("paintScopeSelN").replace("{n}", String(data.picked))}</button>
					<button role="radio" aria-checked={whole} onClick={() => setWhole(true)}>{t("paintScopeSlide")}</button>
				</div>
			) : <div className="row dim">{t("paintScopeSlide")}</div>)}

			<div className="paint-body" onMouseLeave={() => hover(null)}>
				{data && !rows.length && <p className="dim">{t("paintNone")}</p>}
				{data && rows.length > 0 && (off.length ? (
					<section className="off">
						<h5>{t("paintOff").replace("{n}", String(off.length))}<span className="why">{t("paintOffWhy")}</span></h5>
						<ul>
							{off.map(({ p, fit }) => (
								<li key={keyOf(p)} onMouseEnter={() => hover(p)}>
									<div className="paint-row">
										<Chip p={p} />
										<span className="txt"><span className="hex">#{p.hex}{p.alpha < 1 ? ` · ${Math.round(p.alpha * 100)}%` : ""}</span><span className="where">{where(p)}</span></span>
										{fit ? (
											<button className="to" onClick={() => swap([{ from: p, to: fit.to }])} title={t("paintToHint").replace("{name}", fitName(fit, t))}>
												<span aria-hidden>→</span><span className="chip" style={{ background: `#${fitHex(fit, data.theme)}` }} />{fitName(fit, t)}
											</button>
										) : <span className="none" title={t("paintNoFitHint")}>{t("paintNoFit")}</span>}
										<button className="more" aria-expanded={open === keyOf(p)} onClick={() => setOpen(open === keyOf(p) ? null : keyOf(p))} title={t("paintOther")} aria-label={t("paintOther")}>
											<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5l3 3 3-3" /></svg>
										</button>
									</div>
									{picker(p)}
								</li>
							))}
						</ul>
						{fixable.length > 1 && (
							<button className="all" onClick={() => swap(fixable.map(({ p, fit }) => ({ from: p, to: fit!.to })))}>{t("paintAllTo").replace("{n}", String(fixable.length))}</button>
						)}
					</section>
				) : <p className="ok"><span aria-hidden>✓</span>{t("paintAllTheme")}</p>)}
				{inTheme.length > 0 && (
					<section className="themed">
						<h5>{t("paintThemed")}</h5>
						<ul>
							{inTheme.map(({ p, fit }) => (
								<li key={keyOf(p)} onMouseEnter={() => hover(p)}>
									<button className="paint-row small" aria-expanded={open === keyOf(p)} onClick={() => setOpen(open === keyOf(p) ? null : keyOf(p))} title={t("paintSwapHint").replace("{n}", String(p.n))}>
										<Chip p={p} />
										<span className="name">{fitName(fit!, t)}</span>
										<span className="where">{where(p)}</span>
									</button>
									{picker(p)}
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
			<div className="row meta"><span className="dim">{t("paintFoot")}</span></div>
		</div>
	);
}
