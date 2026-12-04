// 처음 설정: 처음 설치한 뒤 한 번, 처음 화면 위에 뜨는 세 걸음 대화 상자 (2026.12.04).
// 사용자: 「앱 최초 설치 시 온보딩이 필요하지 않을까 싶어. 설치된 에이전트를 인식하고 … 기본 값을 웹 우선이나 파워포인트 우선 어떤 걸로 할지」.
//   전에는 처음 켜면 처음 화면만 떴고, 에이전트가 없으면 노란 알림 한 줄뿐이었다. 만들 방향은 덱을 만든 뒤 덱 메뉴에서만 바꿨다.
//
//   1 에이전트   이 PC 에서 찾은 Claude Code · Codex CLI · Gemini CLI 와 판. 앱 안 요청을 맡길 것을 고르고, 찾은 에이전트에 Decko 스킬을 깔지 정한다
//   2 만들 방향  새 덱의 기본값 (settings.target). 설정 › 일반에서 바꾸고, 새 덱마다 처음 화면에서 고른다
//   3 저장 폴더  덱이 쌓일 폴더와 테마
//
//   고른 것은 그 자리에서 설정에 저장한다. 「나중에」로 닫아도 그때까지 고른 것은 남는다.
//   마치거나 「나중에」를 누르면 settings.onboarded 를 켠다. 「설정 › 일반 › 처음 설정」의 「다시 보기」가 다시 끈다.
//   스킬은 1 걸음을 넘길 때 깐다. 이미 최신이면 건너뛴다 (cli.rs skill_install)
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { api, type Detected, type SkillSpot } from "../lib/api";
import { type Key, useT } from "../lib/i18n";
import { type DeckTarget, type Engine, ENGINE_INSTALL, ENGINE_NAME, ENGINES, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { useTour } from "./Tour";

const STEPS: { title: Key; body: Key }[] = [
	{ title: "onbAgentT", body: "onbAgentB" },
	{ title: "onbTargetT", body: "onbTargetB" },
	{ title: "onbLibT", body: "libraryNote" },
];

const versionOf = (v: string) => v.match(/\d+\.\d+(?:\.\d+)?/)?.[0] ?? "";

export default function Onboarding() {
	const t = useT();
	const { s, set } = useSettings();
	const [step, setStep] = useState(0);
	const done = (tour = false) => {
		set((x) => ({ ...x, onboarded: true }));
		// 대화 상자가 내려간 뒤에 따라 하기를 켠다. 켤 때 지금 화면에서 비출 자리를 찾는다 (Tour.tsx stepsNow)
		if (tour) setTimeout(() => useTour.getState().start(), 60);
	};
	const agent = useAgents();
	const next = () => {
		if (step === 0) agent.installSkills();
		if (step < STEPS.length - 1) setStep(step + 1);
		else done();
	};
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); done(); } };
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, []);
	const box = useRef<HTMLDivElement>(null);
	// 걸음을 넘기면 초점을 대화 상자 안으로. 화면 읽기 프로그램이 새 걸음 제목부터 읽게
	useEffect(() => { box.current?.querySelector<HTMLElement>("h2")?.focus(); }, [step]);
	const last = step === STEPS.length - 1;
	return (
		<>
			<div className="settings-scrim" aria-hidden />
			<div className="onboard" role="dialog" aria-modal="true" aria-label={t("onboardTitle")} ref={box}>
				<header>
					<span className="onb-kicker">{t("onboardTitle")}</span>
					<ol className="onb-dots" aria-label={t("tourOf").replace("{i}", String(step + 1)).replace("{n}", String(STEPS.length))}>
						{STEPS.map((x, i) => <li key={x.title} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>{t(x.title)}</li>)}
					</ol>
					<div className="seg onb-lang" role="group" aria-label={t("language")}>
						{(["ko", "en"] as const).map((v) => <button key={v} aria-pressed={s.lang === v} onClick={() => set((x) => ({ ...x, lang: v }))}>{v === "ko" ? "한국어" : "English"}</button>)}
					</div>
				</header>
				<section className="onb-body">
					<h2 tabIndex={-1}>{t(STEPS[step].title)}</h2>
					<p className="onb-lead">{t(STEPS[step].body)}</p>
					{step === 0 && <AgentStep a={agent} />}
					{step === 1 && <TargetStep value={s.target} onPick={(target) => set((x) => ({ ...x, target }))} />}
					{step === 2 && <LibraryStep />}
				</section>
				<footer>
					<button className="ghost" onClick={() => done()}>{t("onbLater")}</button>
					<span />
					{step > 0 && <button className="ghost" onClick={() => setStep(step - 1)}>{t("tourPrev")}</button>}
					{last && <button className="ghost" onClick={() => done(true)}>{t("onbTour")}</button>}
					<button className="send" onClick={next}>{last ? t("onbStart") : t("tourNext")}</button>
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
	const scan = () => {
		setFound({});
		for (const x of ENGINES) api.claudeDetect(pathOf(x), x).then((d) => setFound((f) => ({ ...f, [x]: d })), () => setFound((f) => ({ ...f, [x]: null })));
		api.skillList(s.remote.skillDirs).then(setSpots, () => setSpots([]));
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
	const todo = spots.filter((x) => x.agent && have.includes(x.agent as Engine) && !x.current);
	const installSkills = () => {
		if (!skills || !todo.length) return;
		const notify = useDeck.getState().notify;
		(async () => { for (const x of todo) await api.skillInstall(x.dir); })().catch((e) => notify(String(e), "err"));
	};
	return { found, settled, have, engine: c.engine, pick, scan, todo, spots, skills, setSkills, installSkills };
}

function AgentStep({ a }: { a: ReturnType<typeof useAgents> }) {
	const t = useT();
	const skilled = a.spots.some((x) => x.agent && a.have.includes(x.agent as Engine) && x.current);
	return (
		<>
			<div className="providers onb-agents" role="radiogroup" aria-label={t("agentUse")}>
				{ENGINES.map((x) => {
					const d = a.found[x];
					return (
						<div key={x} className="onb-agent">
							<button className="provider" role="radio" aria-checked={a.engine === x} aria-pressed={a.engine === x} onClick={() => a.pick(x)}>
								<span className="r" /><span>{ENGINE_NAME[x]}</span>
								<span className={"st" + (d ? " ok" : "")}>{d === undefined ? "…" : d ? versionOf(d.version) || t("detected") : t("engineNotFound")}</span>
							</button>
							{d === null && <button className="link" onClick={() => void openUrl(ENGINE_INSTALL[x]).catch(() => {})}>{t("claudeInstall")} ↗</button>}
						</div>
					);
				})}
			</div>
			{a.settled && !a.have.length && (
				<p className="note warn onb-note">{t("onbNoAgent")} <button className="link" onClick={a.scan}>{t("onbRescan")}</button></p>
			)}
			{a.todo.length > 0 && (
				<label className="onb-check">
					<input type="checkbox" checked={a.skills} onChange={(e) => a.setSkills(e.target.checked)} />
					<span>
						<b>{t("onbSkill").replace("{names}", [...new Set(a.todo.map((x) => ENGINE_NAME[x.agent as Engine]))].join(" · "))}</b>
						<span className="note">{t("onbSkillNote")}</span>
					</span>
				</label>
			)}
			{!a.todo.length && skilled && <p className="note ok onb-note">{t("onbSkillDone")}</p>}
		</>
	);
}

/** 만들 방향: 두 갈래를 나란히. 무엇이 달라지는지를 한 줄씩 */
function TargetStep({ value, onPick }: { value: DeckTarget; onPick: (v: DeckTarget) => void }) {
	const t = useT();
	const list: { v: DeckTarget; label: Key; hint: Key; fit: Key }[] = [
		{ v: "pptx", label: "targetPptx", hint: "targetPptxHint", fit: "onbPptxFit" },
		{ v: "web", label: "targetWeb", hint: "targetWebHint", fit: "onbWebFit" },
	];
	return (
		<>
			<div className="onb-choices" role="radiogroup" aria-label={t("targetHead")}>
				{list.map((x) => (
					<button key={x.v} className="onb-choice" role="radio" aria-checked={value === x.v} onClick={() => onPick(x.v)}>
						<span className="r" />
						<b>{t(x.label)}</b>
						<span>{t(x.hint)}</span>
						<span className="fit">{t(x.fit)}</span>
					</button>
				))}
			</div>
			<p className="note onb-note">{t("targetDefaultNote")}</p>
		</>
	);
}

function LibraryStep() {
	const t = useT();
	const { s, set } = useSettings();
	return (
		<div className="onb-rows">
			<div className="onb-row">
				<span className="k">{t("libraryDir")}</span>
				<span className="mono onb-path" title={s.library}>{s.library}</span>
				<button className="ghost" onClick={async () => { const p = await open({ directory: true, defaultPath: s.library }); if (typeof p === "string") set((x) => ({ ...x, library: p })); }}>{t("change")}</button>
			</div>
			<div className="onb-row">
				<span className="k">{t("theme")}</span>
				<div className="seg" role="group">
					{(["system", "dark", "light"] as const).map((v) => (
						<button key={v} aria-pressed={s.theme === v} onClick={() => set((x) => ({ ...x, theme: v }))}>{t(v === "system" ? "themeSystem" : v === "dark" ? "themeDark" : "themeLight")}</button>
					))}
				</div>
			</div>
		</div>
	);
}
