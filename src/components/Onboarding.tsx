// 처음 설정: 처음 설치한 뒤 한 번, 처음 화면 위에 뜨는 대화 상자 (2026.12.04).
// 사용자: 「앱 최초 설치 시 온보딩이 필요하지 않을까 싶어. 설치된 에이전트를 인식하고 … 기본 값을 웹 우선이나 파워포인트 우선 어떤 걸로 할지」.
//   전에는 처음 켜면 처음 화면만 떴고, 에이전트가 없으면 노란 알림 한 줄뿐이었다. 만들 방향은 덱을 만든 뒤 덱 메뉴에서만 바꿨다.
//
// 2026.12.04 : 세 걸음 마법사를 한 화면으로 바꿨다. 정할 것은 에이전트와 만들 방향 둘뿐이고 서로 기다리지 않는데,
//   걸음 표시가 그것을 가렸다. 저장 폴더 · 테마 걸음은 기본값으로 충분해 뺐다(설정 › 일반).
//   - 에이전트   찾은 것이 하나면 이름과 판 한 줄, 여럿이면 찾은 것끼리 고른다. 없으면 설치 안내와 다시 찾기.
//                찾은 에이전트에 Decko 스킬을 깔지 고른다. 「시작하기」를 누를 때 깐다(이미 최신이면 건너뛴다 · cli.rs skill_install)
//   - 만들 방향  같은 슬라이드를 두 방식으로 그린 견본을 나란히 두고 고른다. 글 설명 두 칸으로는 차이가 보이지 않았다
//   「둘러보기로 시작」(기본)은 샘플 덱 「Decko 둘러보기」를 열고, 덱 화면 따라 하기가 이어서 한 번 돈다 (Tour.tsx useFirstTour).
//   샘플이 없으면(영어 화면 · 지운 사용자) 처음 화면 따라 하기를 켠다. 「바로 만들기」는 주제 칸에 초점을 둔다.
//   2026.12.04 : 기본 단추를 「시작하기」(주제 칸)에서 「둘러보기로 시작」으로 바꿨다. 사용자: 「바로 안내부터 보고 시작할 수 있도록」.
//   고른 것은 그 자리에서 설정에 저장한다. 「나중에」 · Esc 로 닫아도 남는다. 닫으면 settings.onboarded 를 켠다.
//   「설정 › 일반 › 처음 설정」의 「다시 보기」가 다시 끈다.
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { api, type Detected, join, type SkillSpot } from "../lib/api";
import { safeName } from "../lib/deck";
import { openAny } from "../lib/flows";
import { seeded } from "../lib/samples";
import { type Key, useT } from "../lib/i18n";
import { type DeckTarget, type Engine, ENGINE_INSTALL, ENGINE_NAME, ENGINES, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { useTour } from "./Tour";

const versionOf = (v: string) => v.match(/\d+\.\d+(?:\.\d+)?/)?.[0] ?? "";
/** 처음 설치 샘플 가운데 둘러보기 덱의 제목 (samples/decko-tour/deck.json) */
const TOUR_DECK = "Decko 둘러보기";

export default function Onboarding() {
	const t = useT();
	const { s, set } = useSettings();
	const agent = useAgents();
	const close = () => set((x) => ({ ...x, onboarded: true }));
	const make = () => {
		agent.installSkills();
		close();
		// 대화 상자가 내려간 뒤 주제 칸으로. 처음 화면은 그대로 떠 있어 다시 그리기를 기다린다
		setTimeout(() => document.getElementById("brief")?.focus(), 60);
	};
	const tour = async () => {
		agent.installSkills();
		close();
		// 샘플은 처음 화면이 덱 목록을 읽은 뒤에 깐다(samples.ts). 둘러보기 덱이 마지막이라 다 깔릴 때까지 기다린다. 저장 폴더가 느려도 8초까지만
		await Promise.race([seeded, new Promise((r) => setTimeout(r, 8000))]);
		const dir = join(s.library, safeName(TOUR_DECK));
		// openAny 가 여는 중 표시와 실패 알림을 맡는다. 못 열면 따라 하기는 다음에 처음 여는 덱에서 돈다 (settings.toured 가 그대로)
		if (await api.exists(dir, "deck.json").catch(() => false)) await openAny(dir);
		// 열린 덱의 따라 하기는 App 이 켠다(useFirstTour). 샘플이 없으면 처음 화면 따라 하기. 켤 때 지금 화면에서 비출 자리를 찾으므로 대화 상자가 내려간 뒤에
		else setTimeout(() => useTour.getState().start(), 60);
	};
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const k = (e: KeyboardEvent) => {
			if (e.key === "Escape") { e.preventDefault(); close(); return; }
			// Tab 은 대화 상자 안에서 돈다. 밖으로 나가면 뒤의 주제 칸에 글을 써 새 덱이 만들어졌다 (2026.12.04)
			if (e.key !== "Tab" || !box.current) return;
			const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")];
			const at = all.indexOf(document.activeElement as HTMLElement);
			const to = at < 0 ? 0 : e.shiftKey ? (at === 0 ? all.length - 1 : -1) : (at === all.length - 1 ? 0 : -1);
			if (to >= 0) { e.preventDefault(); all[to]?.focus(); }
		};
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, []);
	return (
		<>
			<div className="settings-scrim" aria-hidden />
			<div className="onboard" role="dialog" aria-modal="true" aria-labelledby="onb-h" ref={box}>
				<header>
					<div>
						<h2 id="onb-h">{t("onbHead")}</h2>
						<p>{t("onbLead")}</p>
					</div>
					<div className="seg onb-lang" role="group" aria-label={t("language")}>
						{(["ko", "en"] as const).map((v) => <button key={v} aria-pressed={s.lang === v} onClick={() => set((x) => ({ ...x, lang: v }))}>{v === "ko" ? "한국어" : "English"}</button>)}
					</div>
				</header>
				<section className="onb-sec" aria-labelledby="onb-agent">
					<h3 id="onb-agent">{t("agent")}</h3>
					<AgentPick a={agent} />
				</section>
				<section className="onb-sec" aria-labelledby="onb-target">
					<h3 id="onb-target">{t("targetHead")}</h3>
					<TargetPick value={s.target} onPick={(target) => set((x) => ({ ...x, target }))} />
				</section>
				<footer>
					<button className="ghost" onClick={close}>{t("onbLater")}</button>
					<span />
					<button className="ghost" onClick={make}>{t("onbMake")}</button>
					<button className="send" autoFocus onClick={() => void tour()}>{t("onbTourStart")}</button>
				</footer>
			</div>
		</>
	);
}

/** 에이전트 찾기 · 고르기 · 스킬. 대화 상자가 떠 있는 동안 한 번 찾고, 「다시 찾기」로 다시 */
function useAgents() {
	const { s, set } = useSettings();
	const c = s.claude;
	const pathOf = (x: Engine) => (x === "claude" ? c.path : c[x].path);
	// 없는 키는 찾는 중, null 은 이 PC 에 없음
	const [found, setFound] = useState<Partial<Record<Engine, Detected | null>>>({});
	const [spots, setSpots] = useState<SkillSpot[]>([]);
	const [skills, setSkills] = useState(true);
	// 사람이 직접 고르면 찾은 결과로 바꾸지 않는다
	const picked = useRef(false);
	// 찾기가 끝나면 풀리는 약속: 찾기 전에 「시작하기」를 누르면 스킬 깔 자리가 아직 비어 조용히 건너뛰었다 (2026.12.04)
	const ready = useRef<Promise<{ have: Engine[]; spots: SkillSpot[] }>>(undefined);
	const scan = () => {
		setFound({});
		const detects = ENGINES.map((x) => api.claudeDetect(pathOf(x), x).then((d) => d, () => null).then((d) => { setFound((f) => ({ ...f, [x]: d })); return d ? x : null; }));
		const list = api.skillList(s.remote.skillDirs).then((v) => v, () => [] as SkillSpot[]).then((v) => { setSpots(v); return v; });
		ready.current = Promise.all([Promise.all(detects), list]).then(([d, spots]) => ({ have: d.filter((x): x is Engine => !!x), spots }));
	};
	useEffect(scan, []);
	const settled = ENGINES.every((x) => found[x] !== undefined);
	const have = ENGINES.filter((x) => found[x]);
	// 고른 엔진(처음엔 Claude Code)이 없고 다른 것이 있으면 찾은 첫 엔진으로
	useEffect(() => {
		if (!settled || picked.current || found[c.engine] || !have.length) return;
		set((x) => ({ ...x, claude: { ...x.claude, engine: have[0] } }));
	}, [settled]);
	const pick = (engine: Engine) => { picked.current = true; set((x) => ({ ...x, claude: { ...x.claude, engine } })); };
	// 스킬을 깔 자리: 이 PC 에 있는 에이전트의 자리 가운데 최신이 아닌 것
	const todoOf = (spots: SkillSpot[], have: Engine[]) => spots.filter((x) => x.agent && have.includes(x.agent as Engine) && !x.current);
	const todo = todoOf(spots, have);
	// 대화 상자가 닫힌 뒤에도 찾기가 끝나기를 기다려 깐다
	const installSkills = () => {
		if (!skills) return;
		const notify = useDeck.getState().notify;
		(async () => {
			const r = await ready.current;
			if (r) for (const x of todoOf(r.spots, r.have)) await api.skillInstall(x.dir);
		})().catch((e) => notify(String(e), "err"));
	};
	return { found, settled, have, engine: c.engine, pick, scan, todo, spots, skills, setSkills, installSkills };
}

function AgentPick({ a }: { a: ReturnType<typeof useAgents> }) {
	const t = useT();
	const ver = (x: Engine) => versionOf(a.found[x]?.version ?? "");
	if (!a.settled) return <p className="onb-status">{t("onbScanning")}</p>;
	if (!a.have.length) {
		return (
			<div className="onb-none" role="alert">
				<p>{t("onbNoAgent")}</p>
				<div className="onb-links">
					{ENGINES.map((x) => <button key={x} className="link" onClick={() => void openUrl(ENGINE_INSTALL[x]).catch(() => {})}>{ENGINE_NAME[x]} ↗</button>)}
					<span />
					<button className="ghost" onClick={a.scan}>{t("onbRescan")}</button>
				</div>
			</div>
		);
	}
	const skilled = a.spots.some((x) => x.agent && a.have.includes(x.agent as Engine) && x.current);
	return (
		<div className="onb-agent">
			{/* 찾은 것이 하나면 고를 것이 없다. 이름과 판만 보인다 */}
			{a.have.length === 1
				? <p className="onb-status ok"><b>{ENGINE_NAME[a.have[0]]}</b><span className="mono">{ver(a.have[0])}</span><span>{t("onbFound")}</span></p>
				: (
					<div className="seg onb-engines" role="radiogroup" aria-label={t("agentUse")} onKeyDown={arrows(a.have, a.engine, a.pick)}>
						{a.have.map((x) => (
							<button key={x} role="radio" aria-checked={a.engine === x} tabIndex={a.engine === x ? 0 : -1} onClick={() => a.pick(x)}>
								{ENGINE_NAME[x]}<span className="mono">{ver(x)}</span>
							</button>
						))}
					</div>
				)}
			{a.todo.length > 0 && (
				<label className="onb-check">
					<input type="checkbox" checked={a.skills} onChange={(e) => a.setSkills(e.target.checked)} />
					<span>
						{t("onbSkill").replace("{names}", [...new Set(a.todo.map((x) => ENGINE_NAME[x.agent as Engine]))].join(" · "))}
						<span className="note">{t("onbSkillNote")}</span>
					</span>
				</label>
			)}
			{!a.todo.length && skilled && <p className="note">{t("onbSkillDone")}</p>}
		</div>
	);
}

/** 라디오 묶음의 화살표: 묶음은 Tab 한 자리이고 ←→↑↓ 로 옆 것을 고른다 (2026.12.04 · 설정 › 에이전트와 같다) */
function arrows<T>(list: readonly T[], cur: T, pick: (v: T) => void) {
	return (e: React.KeyboardEvent<HTMLElement>) => {
		const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
		if (!d || !list.length) return;
		e.preventDefault();
		const i = (Math.max(0, list.indexOf(cur)) + d + list.length) % list.length;
		pick(list[i]);
		// 고른 단추로 초점을 옮긴다. 다시 그린 뒤라야 tabIndex 가 맞는다
		const group = e.currentTarget;
		requestAnimationFrame(() => group.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus());
	};
}

/** 만들 방향: 같은 슬라이드를 두 방식으로 그린 견본. 무엇이 달라지는지를 그림으로 먼저 보이고, 아래 두 줄로 PPTX 에서 어떻게 되는지 · 언제 맞는지 */
function TargetPick({ value, onPick }: { value: DeckTarget; onPick: (v: DeckTarget) => void }) {
	const t = useT();
	const list: { v: DeckTarget; label: Key; does: Key; fit: Key }[] = [
		{ v: "pptx", label: "targetPptx", does: "onbPptxDo", fit: "onbPptxFit" },
		{ v: "web", label: "targetWeb", does: "onbWebDo", fit: "onbWebFit" },
	];
	return (
		<div className="onb-targets" role="radiogroup" aria-label={t("targetHead")} onKeyDown={arrows(list.map((x) => x.v), value, onPick)}>
			{list.map((x) => (
				<button key={x.v} className="onb-target" role="radio" aria-checked={value === x.v} tabIndex={value === x.v ? 0 : -1} onClick={() => onPick(x.v)}>
					{/* 고르면 다시 그려 움직임을 처음부터 보인다 */}
					<Demo key={x.v + (value === x.v)} web={x.v === "web"} />
					<span className="cap">
						<b><span className="r" />{t(x.label)}</b>
						<span>{t(x.does)}</span>
						<span className="fit">{t(x.fit)}</span>
					</span>
				</button>
			))}
		</div>
	);
}

/** 견본 슬라이드: 지역별 매출 막대 셋. PowerPoint 쪽은 납작한 색과 고칠 수 있는 글상자 테두리, 웹 쪽은 그라데이션 바탕과 자라는 막대 */
function Demo({ web }: { web: boolean }) {
	const t = useT();
	const names = t("onbDemoBars").split(",");
	const vals = [42, 28, 19];
	return (
		<span className={"onb-demo" + (web ? " web" : "")} aria-hidden>
			<span className="hd">
				<span className={"tt" + (web ? "" : " sel")}>{t("onbDemoTitle")}</span>
				<span className="st">{t("onbDemoSub")}</span>
			</span>
			<span className="bars">
				{vals.map((v, i) => (
					<span key={i} className="bar">
						<span className="n">{v}</span>
						<span className="b" style={{ height: `${(v / 42) * 78}%`, animationDelay: `${i * 0.12}s` }} />
						<span className="l">{names[i]}</span>
					</span>
				))}
			</span>
		</span>
	);
}
