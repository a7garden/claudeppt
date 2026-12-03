// 선택 영역 색 — Figma 「Selection colors」 (2026.12.03). 고른 것(없으면 지금 슬라이드)에 쓰인 색을 많이 쓴 차례로 늘어놓고,
// 한 칸을 눌러 다른 색을 고르면 그 범위에서 그 색을 쓴 곳(글자 · 바탕 · 테두리 · 그림)을 모두 한 걸음으로 바꾼다.
// 점검 「서식」이 잡은 템플릿 밖 색을 Claude 를 거치지 않고 테마 색으로 묶는 길이다. 색을 세고 바꾸는 일은 슬라이드 창이 한다 (rt.js paintList · swapPaint)
//
// 찾기 막대 자리(useFind 「paints」)에 뜬다 — 찾기 · 링크 창과 겹치지 않게
import { useEffect, useRef, useState } from "react";
import { ask, onFrame, tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { STD } from "../lib/textMenu";
import { useFind } from "./Find";
import { ColorPanel, themeSwatches, useThemeVars } from "./Ribbon";

/** 쓰인 색 하나 — hex 는 # 없는 대문자 · n 은 쓴 곳의 수 · kinds 는 어디에 쓰였는지 */
export interface Paint { hex: string; alpha: number; n: number; kinds: ("text" | "fill" | "line" | "svg")[] }
type Paints = { scope: "sel" | "slide"; list: Paint[] };

/** 테마 변수 값 → 그 이름. 색 칸 옆에 「강조」처럼 테마 색 이름을 붙인다 (값이 #RRGGBB 꼴일 때만) */
function themeNames(vars: Record<string, string>, t: ReturnType<typeof useT>) {
	const m = new Map<string, string>();
	const add = (v: string, name: string) => {
		const x = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((vars[v] || "").trim());
		if (!x) return;
		const h = x[1].length === 3 ? [...x[1]].map((c) => c + c).join("") : x[1];
		if (!m.has(h.toUpperCase())) m.set(h.toUpperCase(), name);
	};
	for (const [v, name] of themeSwatches(vars, t)) add(v, name);
	return m;
}

export function PaintBox({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const vars = useThemeVars();
	const [data, setData] = useState<Paints | null>(null);
	const [pick, setPick] = useState<Paint | null>(null);
	const box = useRef<HTMLDivElement>(null);

	// 열 때 · 고른 것이 바뀔 때마다 다시 센다 (슬라이드 창이 고른 것을 sel 로 알린다). 잇달아 오면 한 번만
	useEffect(() => {
		let on = true, h = 0;
		const load = () => {
			clearTimeout(h);
			h = window.setTimeout(() => {
				if (!win.current) return;
				ask<Paints & { t: string }>(win.current, { t: "paints" }, 3000).then((m) => { if (on) setData({ scope: m.scope, list: m.list || [] }); }, () => {});
			}, 120);
		};
		load();
		const off = onFrame((m, src) => {
			if (src !== win.current) return;
			// 바꾼 뒤 슬라이드 창이 새 목록을 바로 보낸다
			if (m.t === "paints" && !m.req) { if (on) setData({ scope: m.scope, list: m.list || [] }); }
			else if (m.t === "sel" || m.t === "ready") load();
		});
		return () => { on = false; clearTimeout(h); off(); };
	}, []);
	useEffect(() => { setPick(null); }, [data?.scope]);

	const names = themeNames(vars, t);
	const swap = (from: Paint, to: string) => {
		tell(win.current, { t: "cmd", cmd: "paintSwap", v: { from: { hex: from.hex, alpha: from.alpha }, to } });
		setPick(null);
	};
	const list = data?.list ?? [];
	return (
		<div ref={box} className="findbar paintbox" role="dialog" aria-label={t("paintTitle")} onKeyDown={(e) => {
			if (e.key === "Escape") { if (pick) setPick(null); else close(); e.stopPropagation(); }
			e.stopPropagation();
		}}>
			<div className="row head">
				<b>{t("paintTitle")}</b>
				<span className="dim">{data ? t(data.scope === "sel" ? "paintScopeSel" : "paintScopeSlide") : ""}</span>
				<span className="grow" />
				<button onClick={close} title={`${t("close")} (Esc)`} aria-label={t("close")}>×</button>
			</div>
			{data && !list.length && <div className="row dim">{t("paintNone")}</div>}
			<ul className="paints" role="list">
				{list.map((p) => {
					const key = p.hex + "/" + p.alpha, on = pick && pick.hex === p.hex && pick.alpha === p.alpha;
					const name = names.get(p.hex);
					return (
						<li key={key}>
							<button className={"paint" + (on ? " on" : "")} aria-expanded={!!on} onClick={() => setPick(on ? null : p)}
								title={t("paintSwapHint").replace("{n}", String(p.n))}>
								<span className="chip" style={{ background: `#${p.hex}`, opacity: p.alpha }} />
								<span className="hex">#{p.hex}{p.alpha < 1 ? ` · ${Math.round(p.alpha * 100)}%` : ""}</span>
								{name && <span className="theme">{name}</span>}
								<span className="grow" />
								<span className="kinds">{p.kinds.map((k) => t(`paintKind_${k}` as Key)).join(" · ")}</span>
								<span className="n">{p.n}</span>
							</button>
							{on && (
								<div className="rb-menu paint-pick">
									<ColorPanel current={p.hex} vars={vars} std={STD} theme={themeSwatches(vars, t)}
										onPick={(c) => swap(p, c)} close={() => setPick(null)} />
								</div>
							)}
						</li>
					);
				})}
			</ul>
			<div className="row meta"><span className="dim">{t("paintFoot")}</span></div>
		</div>
	);
}
