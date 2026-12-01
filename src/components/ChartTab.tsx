// 차트 — 리본 「삽입 › 차트」 와, 차트를 고르면 서는 「차트 디자인」 탭 (PowerPoint 와 같은 자리 · 2026.12.01)
// 값은 차트 상자의 data-chart 속성에 있다(chart.ts). 여기서는 슬라이드 창(rt.js chartCmd)에 넣기 · 고치기를 보낸다.
//
// 목차
//   CHART_ICON     차트 종류 그림 (세로 막대 · 가로 막대 · 꺾은선 · 원형 · 영역)
//   ChartInsert    「삽입 › 일러스트레이션 › 차트」 — 종류를 고르면 예제 값으로 쪽 가운데에 넣고 「차트 디자인」 탭으로 간다
//   ChartTab       「차트 디자인」 — 차트 종류 변경 · 데이터 편집 · 차트 요소(제목 · 범례 · 데이터 레이블)
//   DataEditor     데이터 편집 표 — 행은 항목, 열은 계열. PowerPoint 는 엑셀 창을 띄우지만 여기서는 리본 아래 작은 표로 고친다
import { useState } from "react";
import { CHART_TYPES, type ChartSpec, type ChartType, sampleChart } from "../lib/chart";
import type { Key } from "../lib/i18n";
import { openMenu } from "./ContextMenu";
import { Big, Col, type Ctx, Field, Grp, Icon, Pop, useRibbon } from "./Ribbon";

export const CHART_ICON: Record<ChartType, React.ReactNode> = {
	col: <><path d="M2.5 13.5h11" /><rect x="3.5" y="7" width="2" height="6.5" /><rect x="7" y="4" width="2" height="9.5" /><rect x="10.5" y="9" width="2" height="4.5" /></>,
	bar: <><path d="M2.5 2.5v11" /><rect x="2.5" y="3.5" width="6.5" height="2" /><rect x="2.5" y="7" width="10" height="2" /><rect x="2.5" y="10.5" width="4.5" height="2" /></>,
	line: <><path d="M2.5 13.5h11M2.5 2.5v11" /><path d="M3.5 11l3-4 2.5 2 4-5" /></>,
	pie: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5V8l4.5 3" /></>,
	area: <><path d="M2.5 13.5h11" /><path d="M2.5 13.5V9l3.5-3 3 2.5 4.5-4v9z" /></>,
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
								send("chart", { insert: sampleChart(k) });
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

/** 「차트 디자인」 — 고른 차트가 있을 때만 선다 */
export function ChartTab({ t, info, send }: Ctx) {
	const spec = info?.chart;
	if (!spec) return null;
	const put = (next: Partial<ChartSpec>) => send("chart", { spec: { ...spec, ...next } });
	return (
		<>
			<Grp label={t("rbChartTypeGrp")}>
				<Big icon={<Icon>{CHART_ICON[spec.type]}</Icon>} label={t("rbChartType")}
					menu={(e) => openMenu(e, CHART_TYPES.map((k) => ({ label: t(`ch_${k}` as Key), checked: spec.type === k, run: () => put({ type: k }) })))} />
			</Grp>
			<Grp label={t("rbDataGrp")}>
				<Pop label={t("rbChartData")} big={t("rbChartData")} icon={<Icon><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M2 6h12M6 2.5v11M2 9.5h12" /></Icon>}>
					{(close) => <DataEditor t={t} spec={spec} onApply={(s) => { put(s); close(); }} onCancel={close} />}
				</Pop>
			</Grp>
			<Grp label={t("rbChartElems")} stack>
				<Col>
					<label className="rb-check"><input type="checkbox" checked={spec.legend} onChange={(e) => put({ legend: e.target.checked })} />{t("rbLegend")}</label>
					<label className="rb-check"><input type="checkbox" checked={spec.labels} onChange={(e) => put({ labels: e.target.checked })} />{t("rbDataLabels")}</label>
				</Col>
				<label className="rb-dim" title={t("rbChartTitle")}>
					<span>{t("rbChartTitle")}</span>
					<Field className="font" value={spec.title} commit={(v) => { if (v !== spec.title) put({ title: v.trim() }); }} label={t("rbChartTitle")} placeholder={t("rbChartTitleNone")} />
				</label>
			</Grp>
		</>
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
