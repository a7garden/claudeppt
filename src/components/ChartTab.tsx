// 차트 — 리본 「삽입 › 차트」 와, 차트를 고르면 서는 「차트 디자인」 탭 (PowerPoint 와 같은 자리 · 2026.12.01)
// 값은 차트 상자의 data-chart 속성에 있다(chart.ts). 여기서는 슬라이드 창(rt.js chartCmd)에 넣기 · 고치기를 보낸다.
//
// 목차
//   CHART_ICON     차트 종류 그림 (세로 막대 · 가로 막대 · 꺾은선 · 원형 · 영역)
//   ChartInsert    「삽입 › 일러스트레이션 › 차트」 — 종류를 고르면 예제 값으로 쪽 가운데에 넣고 「차트 디자인」 탭으로 간다
//   ChartTab       「차트 디자인」 — 차트 요소 추가 · 색 변경 · 차트 스타일 · 계열 색 · 데이터 편집
//                  · 차트 종류 변경(누적 · 100% 누적 · 콤보 포함) · 차트 제목 · 축 제목
//   ElemsPanel     「차트 요소 추가」 판 — 축(최소 · 최대 · 주 단위) · 범례 · 데이터 레이블 · 눈금선 · 오차 막대 · 추세선 (2026.12.02)
//   StyleTile      차트 스타일 갤러리의 작은 그림 (배경 · 눈금선 · 레이블 · 막대 간격 · 테두리)
//   DataEditor     데이터 편집 표 — 행은 항목, 열은 계열. PowerPoint 는 엑셀 창을 띄우지만 여기서는 리본 아래 작은 표로 고친다
import { useState } from "react";
import {
	canAxis, canErr, canTrend, CHART_STYLES, CHART_TYPES, type ChartPalette, type ChartSpec, type ChartStack, type ChartStyle, type ChartType, compactChart, ERR_DEFAULT, ERR_TYPES,
	type ErrType, isRound, type LabelPos, type LegendPos, sampleChart, styleOf, TREND_TYPES, type TrendType,
} from "../lib/chart";
import type { Key } from "../lib/i18n";
import { openMenu } from "./ContextMenu";
import { Big, ColorPop, type Ctx, Field, Grp, Icon, Pop, useRibbon } from "./Ribbon";

export const CHART_ICON: Record<ChartType, React.ReactNode> = {
	col: <><path d="M2.5 13.5h11" /><rect x="3.5" y="7" width="2" height="6.5" /><rect x="7" y="4" width="2" height="9.5" /><rect x="10.5" y="9" width="2" height="4.5" /></>,
	bar: <><path d="M2.5 2.5v11" /><rect x="2.5" y="3.5" width="6.5" height="2" /><rect x="2.5" y="7" width="10" height="2" /><rect x="2.5" y="10.5" width="4.5" height="2" /></>,
	line: <><path d="M2.5 13.5h11M2.5 2.5v11" /><path d="M3.5 11l3-4 2.5 2 4-5" /></>,
	pie: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5V8l4.5 3" /></>,
	area: <><path d="M2.5 13.5h11" /><path d="M2.5 13.5V9l3.5-3 3 2.5 4.5-4v9z" /></>,
	doughnut: <><circle cx="8" cy="8" r="5.5" /><circle cx="8" cy="8" r="2.5" /><path d="M8 2.5v3M10.2 9.3l2.6 1.6" /></>,
	scatter: <><path d="M2.5 13.5h11M2.5 2.5v11" /><circle cx="5.5" cy="10" r=".9" /><circle cx="8" cy="6.5" r=".9" /><circle cx="10.5" cy="8.5" r=".9" /><circle cx="12" cy="4.5" r=".9" /></>,
};

/** 「삽입 › 차트」 — PowerPoint 는 「차트 삽입」 창에서 종류를 고른다. 여기서는 단추 아래 목록에서 */
export function ChartInsert({ t, send, onDone, toSelect }: Ctx & { toSelect: () => void }) {
	return (
		<Pop label={t("rbChartInsert")} big={t("rbChart")} icon={<Icon>{CHART_ICON.col}</Icon>}>
			{(close) => (
				<>
					<h4>{t("rbChartInsert")}</h4>
					<span className="rb-tiles ch-ins">
						{CHART_TYPES.map((k) => (
							<button key={k} className="rb-tile" title={t(`ch_${k}` as Key)} onClick={() => {
								toSelect();
								send("chart", { insert: compactChart(sampleChart(k)) });
								// PowerPoint 처럼 넣고 나면 차트 디자인 탭 — 고른 것이 차트가 되면 그 탭이 선다
								useRibbon.getState().setTab("chart");
								close();
								onDone();
							}}>
								<Icon>{CHART_ICON[k]}</Icon><span>{t(`ch_${k}` as Key)}</span>
							</button>
						))}
					</span>
				</>
			)}
		</Pop>
	);
}

/** 「차트 디자인」 — 고른 차트가 있을 때만 선다. PowerPoint 와 같은 차례: 차트 레이아웃(차트 요소) · 차트 스타일(색 변경 · 계열 색) · 데이터 · 종류 */
export function ChartTab({ t, info, send, vars }: Ctx) {
	const spec = info?.chart;
	if (!spec) return null;
	const put = (next: Partial<ChartSpec>) => send("chart", { spec: compactChart({ ...spec, ...next }) });
	const round = isRound(spec.type);
	const n = round ? spec.cats.length : spec.series.length;
	const names = round ? spec.cats : spec.series.map((s) => s.name);
	// 종류 변경 — PowerPoint 「차트 종류 변경」의 하위 종류(묶은 · 누적 · 100% 누적 · 콤보)까지 한 목록에
	const kinds: { label: string; on: boolean; next: Partial<ChartSpec> }[] = [
		...CHART_TYPES.map((k) => ({ label: t(`ch_${k}` as Key), on: spec.type === k && spec.stack === "none" && !spec.combo, next: { type: k, stack: "none" as const, combo: false } })),
		...(["col", "bar", "area"] as ChartType[]).flatMap((k) => (["stacked", "percent"] as ChartStack[]).map((st) => ({
			label: `${t(`ch_${k}` as Key)} · ${t(st === "stacked" ? "chStacked" : "chPercent")}`, on: spec.type === k && spec.stack === st, next: { type: k, stack: st, combo: false },
		}))),
		{ label: t("chCombo"), on: spec.combo, next: { type: "col" as const, stack: "none" as const, combo: true } },
	];
	return (
		<>
			<Grp label={t("chLayout")}>
				{/* PowerPoint 는 「차트 요소 추가」 아래 하위 메뉴들 · 「기타 … 옵션」 창이다. 값 칸(축 범위 · 오차량)이 있어 판 하나에 모았다 */}
				<Pop label={t("chElems")} big={t("chElems")} icon={<Icon><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M4.5 11V8M7.5 11V5.5M10.5 11V7M11 2.5v-1M11 1.5h3" /></Icon>} className="ch-elems-menu">
					{() => <ElemsPanel t={t} spec={spec} put={put} />}
				</Pop>
			</Grp>
			<Grp label={t("chStyle")}>
				<Big icon={<Icon><circle cx="5.5" cy="6" r="2.5" /><circle cx="10.5" cy="6" r="2.5" /><circle cx="8" cy="10.5" r="2.5" /></Icon>} label={t("chColors")}
					menu={(e) => openMenu(e, (["theme", "mono", "gray"] as ChartPalette[]).map((p) => ({ label: t(`chPal_${p}` as Key), checked: spec.palette === p && !spec.colors.some(Boolean), run: () => put({ palette: p, colors: [] }) })))} />
				{/* 차트 스타일 — 고르면 배경 · 눈금선 · 레이블 · 막대 간격 · 테두리가 한 벌로 바뀐다 (PowerPoint 「차트 스타일」 갤러리) */}
				<Pop label={t("chStyles")} big={t("chStyles")} icon={<Icon><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M4.5 11V8M7 11V6M9.5 11V8.5M12 11V5" /></Icon>} className="ch-styles-menu">
					{(close) => (
						<>
							<h4>{t("chStyles")}</h4>
							<span className="rb-tiles ch-styles">
								{CHART_STYLES.map((st, i) => (
									<button key={i} className="rb-tile" aria-selected={spec.style === i + 1} title={`${t("chStyleN")} ${i + 1}`} aria-label={`${t("chStyleN")} ${i + 1}`}
										onClick={() => { put(styleOf(i + 1)); close(); }}>
										<StyleTile st={st} />
									</button>
								))}
							</span>
						</>
					)}
				</Pop>
				<Pop label={t("chSeriesColor")} big={t("chSeriesColor")} icon={<Icon><path d="M3 13l1.5-4.5 6-6 3 3-6 6zM9 4l3 3" /></Icon>} className="ch-colors-menu">
					{(close) => (
						<div className="ch-colors">
							{names.slice(0, n).map((nm, i) => (
								<div key={i} className="ch-color-row">
									<span>{nm}</span>
									<ColorPop label={`${t("chSeriesColor")} · ${nm}`} current={spec.colors[i] ?? null} disabled={false} vars={vars}
										onPick={(c) => { const cs = Array.from({ length: n }, (_, k) => spec.colors[k] ?? null); cs[i] = c.startsWith("#") ? c : `#${c}`; put({ colors: cs }); }}
										onNone={() => { const cs = Array.from({ length: n }, (_, k) => spec.colors[k] ?? null); cs[i] = null; put({ colors: cs }); }}>
										<i className="ch-swatch" style={{ background: spec.colors[i] ?? "transparent" }} />
									</ColorPop>
								</div>
							))}
							<button className="wide" onClick={() => { put({ colors: [] }); close(); }}>{t("chColorsReset")}</button>
						</div>
					)}
				</Pop>
			</Grp>
			<Grp label={t("rbDataGrp")}>
				<Pop label={t("rbChartData")} big={t("rbChartData")} icon={<Icon><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M2 6h12M6 2.5v11M2 9.5h12" /></Icon>}>
					{(close) => <DataEditor t={t} spec={spec} onApply={(s) => { put(s); close(); }} onCancel={close} />}
				</Pop>
			</Grp>
			<Grp label={t("rbChartTypeGrp")}>
				<Big icon={<Icon>{CHART_ICON[spec.type]}</Icon>} label={t("rbChartType")}
					menu={(e) => openMenu(e, kinds.map((k) => ({ label: k.label, checked: k.on, run: () => put(k.next), disabled: !!k.next.combo && spec.series.length < 2 })))} />
			</Grp>
			<Grp label={t("rbChartElems")} stack>
				<label className="rb-dim" title={t("rbChartTitle")}>
					<span>{t("rbChartTitle")}</span>
					<Field className="font" value={spec.title} commit={(v) => { if (v !== spec.title) put({ title: v.trim() }); }} label={t("rbChartTitle")} placeholder={t("rbChartTitleNone")} />
				</label>
				{!round && (
					<span className="rb-line">
						<label className="rb-dim" title={t("chCatTitle")}>
							<span>{t("chCatTitle")}</span>
							<Field className="ch-axis" value={spec.catTitle} commit={(v) => { if (v.trim() !== spec.catTitle) put({ catTitle: v.trim() }); }} label={t("chCatTitle")} placeholder={t("chNone")} />
						</label>
						<label className="rb-dim" title={t("chValTitle")}>
							<span>{t("chValTitle")}</span>
							<Field className="ch-axis" value={spec.valTitle} commit={(v) => { if (v.trim() !== spec.valTitle) put({ valTitle: v.trim() }); }} label={t("chValTitle")} placeholder={t("chNone")} />
						</label>
					</span>
				)}
			</Grp>
		</>
	);
}

/** 「차트 요소 추가」 판 — PowerPoint 하위 메뉴의 차례(축 · 데이터 레이블 · 오차 막대 · 눈금선 · 범례 · 추세선)를 세 칸으로.
 *  누르면 바로 입히고 판은 열어 둔다 — 여러 요소를 잇달아 켜는 일이 잦다 */
function ElemsPanel({ t, spec, put }: { t: Ctx["t"]; spec: ChartSpec; put: (next: Partial<ChartSpec>) => void }) {
	const round = isRound(spec.type);
	const row = (key: string, label: string, on: boolean, run: () => void, disabled = false) => (
		<button key={key} className="rb-menu-row ch-row" role="menuitemradio" aria-checked={on} disabled={disabled} onClick={run}><span className="chk">{on ? "✓" : ""}</span>{label}</button>
	);
	// 숫자 칸 — 비우면 자동(null). 숫자가 아니면 그대로 둔다
	const numField = (label: string, value: number | null, set: (v: number | null) => void, disabled: boolean) => (
		<label className="ch-num">
			<span>{label}</span>
			<Field className="ch-axis" mono value={value === null ? "" : String(value)} label={label} placeholder={t("chAuto")} disabled={disabled}
				commit={(v) => { const x = v.trim() === "" ? null : parseFloat(v.replace(/,/g, "")); if (x === null || Number.isFinite(x)) set(x); }} />
		</label>
	);
	const axis = canAxis(spec), trendOk = canTrend(spec), errOk = canErr(spec);
	const labelOn = (p: LabelPos) => spec.labels && (spec.labelPos === p || (spec.labelPos === "auto" && p === (spec.stack !== "none" ? "ctr" : "out")));
	return (
		<div className="ch-elems">
			<section>
				<h4>{t("chAxis")}</h4>
				{numField(t("chMin"), spec.valMin, (v) => put({ valMin: v }), !axis)}
				{numField(t("chMax"), spec.valMax, (v) => put({ valMax: v }), !axis)}
				{numField(t("chUnit"), spec.valUnit, (v) => put({ valUnit: v !== null && v > 0 ? v : null }), !axis)}
				<h4>{t("rbDataLabels")}</h4>
				{row("ln", t("chNone"), !spec.labels, () => put({ labels: false }))}
				{(["ctr", "in", "out"] as LabelPos[]).map((p) => row(`l${p}`, t(`chLabel_${p}` as Key), labelOn(p), () => put({ labels: true, labelPos: p }), round))}
				<h4>{t("chGridlines")}</h4>
				{row("g", t("chGrid"), spec.grid, () => put({ grid: !spec.grid }), round)}
			</section>
			<section>
				<h4>{t("rbLegend")}</h4>
				{row("pn", t("chNone"), !spec.legend, () => put({ legend: false }))}
				{(["r", "t", "l", "b"] as LegendPos[]).map((p) => row(`p${p}`, t(`chPos_${p}` as Key), spec.legend && spec.legendPos === p, () => put({ legend: true, legendPos: p })))}
				<h4>{t("chErrBars")}</h4>
				{row("en", t("chNone"), spec.err === "none", () => put({ err: "none" }), !errOk)}
				{ERR_TYPES.map((k) => row(`e${k}`, t(`chErr_${k}` as Key), spec.err === k, () => put({ err: k, errVal: null }), !errOk))}
				{spec.err !== "none" && spec.err !== "stdErr" && numField(t(spec.err === "percent" ? "chErrPct" : spec.err === "stdDev" ? "chErrSd" : "chErrFixed"), spec.errVal ?? ERR_DEFAULT[spec.err as Exclude<ErrType, "none">],
					(v) => put({ errVal: v !== null && v > 0 ? v : null }), !errOk)}
			</section>
			<section>
				<h4>{t("chTrend")}</h4>
				{row("tn", t("chNone"), spec.trend === "none", () => put({ trend: "none" }), !trendOk)}
				{TREND_TYPES.map((k) => row(`t${k}`, t(`chTrend_${k}` as Key), spec.trend === k, () => put({ trend: k as TrendType }), !trendOk))}
				{spec.trend !== "none" && spec.series.length > 1 && (
					<>
						<h4>{t("chTrendSeries")}</h4>
						{row("sa", t("chAllSeries"), spec.trendSer < 0, () => put({ trendSer: -1 }), !trendOk)}
						{spec.series.map((s, i) => row(`s${i}`, s.name, spec.trendSer === i, () => put({ trendSer: i }), !trendOk))}
					</>
				)}
			</section>
		</div>
	);
}

/** 차트 스타일 미리 보기 — 막대 셋 · 계열 둘. 색은 앱 강조색 · 회색으로만 (모양 차이만 보이면 된다).
 *  바탕은 앱 색이 아니라 쪽 종이(흰색) 위의 모양 그대로 — 어두운 앱에서 「배경 없음」 과 「어두운 바탕」 이 같아 보이지 않게 */
function StyleTile({ st }: { st: ChartStyle }) {
	const dark = st.bg === "dark";
	const ink = dark ? "#fff" : "#595959";
	// 항목 칸 17px 에 막대 둘 — 간격 너비(%)는 막대 하나 너비에 대한 비율 (rt.js 와 같은 셈)
	const gap = st.gap ?? 150, bw = 17 / (2 + gap / 100);
	const vals = [[0.6, 0.4], [0.8, 0.5], [0.5, 0.7]];
	// 색은 style 로 — SVG 속성 값에는 CSS 변수를 쓸 수 없다. 획은 리본 SVG 기본(currentColor)을 끈다
	return (
		<svg width="64" height="44" viewBox="0 0 64 44" aria-hidden="true">
			<rect x=".5" y=".5" width="63" height="43" rx="2" style={{ fill: dark ? "#2b2b2b" : st.bg === "soft" ? "#e9e9e9" : "#fff", stroke: st.border ? ink : "none", strokeOpacity: 0.7 }} />
			{st.grid && [12, 20, 28].map((y) => <path key={y} d={`M6 ${y}H58`} style={{ stroke: ink, strokeOpacity: 0.35, strokeWidth: 0.6 }} />)}
			{vals.map((hs, k) => hs.map((v, si) => {
				const x = 7 + k * 17 + (17 - bw * 2) / 2 + bw * si, hh = v * 24;
				return (
					<g key={`${k}${si}`}>
						<rect x={x} y={36 - hh} width={bw} height={hh} style={{ fill: si ? "#a5a5a5" : "var(--accent)", stroke: "none" }} />
						{st.labels && <path d={`M${x + bw / 2 - 1.5} ${36 - hh - 3}h3`} style={{ stroke: ink, strokeWidth: 1.2 }} />}
					</g>
				);
			}))}
			<path d="M6 36H58" style={{ stroke: ink, strokeOpacity: 0.6, strokeWidth: 0.6 }} />
		</svg>
	);
}

/** 데이터 편집 — 칸을 고치고 「적용」. 빈 값 · 글은 0 으로 본다 (chart.ts chartOf) */
export function DataEditor({ t, spec, onApply, onCancel }: { t: Ctx["t"]; spec: ChartSpec; onApply: (s: Pick<ChartSpec, "cats" | "series">) => void; onCancel: () => void }) {
	const [cats, setCats] = useState(spec.cats);
	const [names, setNames] = useState(spec.series.map((s) => s.name));
	// 값은 글로 들고 있다 — 고치는 중의 「-」 · 「1.」 이 숫자로 바뀌며 지워지지 않게
	const [vals, setVals] = useState(spec.series.map((s) => s.values.map(String)));
	const pie = spec.type === "pie";
	const set = (si: number, k: number, v: string) => setVals((x) => x.map((row, i) => (i === si ? row.map((c, j) => (j === k ? v : c)) : row)));
	const addCat = () => { setCats((c) => [...c, `${t("rbCategory")} ${c.length + 1}`]); setVals((x) => x.map((row) => [...row, "0"])); };
	const addSeries = () => { setNames((n) => [...n, `${t("rbSeries")} ${n.length + 1}`]); setVals((x) => [...x, cats.map(() => "0")]); };
	const dropCat = (k: number) => { if (cats.length < 2) return; setCats((c) => c.filter((_, j) => j !== k)); setVals((x) => x.map((row) => row.filter((_, j) => j !== k))); };
	const dropSeries = (si: number) => { if (names.length < 2) return; setNames((n) => n.filter((_, i) => i !== si)); setVals((x) => x.filter((_, i) => i !== si)); };
	const apply = () => onApply({
		cats: cats.map((c) => c.trim()),
		series: names.map((n, si) => ({ name: n.trim(), values: vals[si].map((v) => { const x = parseFloat(v.replace(/,/g, "")); return Number.isFinite(x) ? x : 0; }) })),
	});
	return (
		<div className="ch-data" onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) apply(); }}>
			<h4>{t("rbChartData")}{pie ? ` · ${t("rbPieOne")}` : ""}</h4>
			<div className="ch-grid">
				<table>
					<thead>
						<tr>
							<th />
							{names.map((n, si) => (
								<th key={si}>
									<input value={n} aria-label={`${t("rbSeries")} ${si + 1}`} onChange={(e) => setNames((x) => x.map((v, i) => (i === si ? e.target.value : v)))} />
									{names.length > 1 && <button className="x" onClick={() => dropSeries(si)} title={t("rbRemove")} aria-label={t("rbRemove")}>×</button>}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{cats.map((c, k) => (
							<tr key={k}>
								<th>
									<input value={c} aria-label={`${t("rbCategory")} ${k + 1}`} onChange={(e) => setCats((x) => x.map((v, j) => (j === k ? e.target.value : v)))} />
									{cats.length > 1 && <button className="x" onClick={() => dropCat(k)} title={t("rbRemove")} aria-label={t("rbRemove")}>×</button>}
								</th>
								{names.map((_, si) => (
									<td key={si}><input className="mono" inputMode="decimal" value={vals[si][k]} aria-label={`${names[si]} · ${c}`} onChange={(e) => set(si, k, e.target.value)} /></td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<div className="ch-acts">
				<button onClick={addCat}>+ {t("rbCategory")}</button>
				<button onClick={addSeries}>+ {t("rbSeries")}</button>
				<span className="grow" />
				<button onClick={onCancel}>{t("cancel")}</button>
				<button className="send" onClick={apply} title="Ctrl+Enter">{t("rbApply")}</button>
			</div>
		</div>
	);
}
