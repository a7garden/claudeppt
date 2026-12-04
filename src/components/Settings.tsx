// 설정 — 창 가운데 대화 상자(PowerPoint 「옵션」 꼴 · 2026.12.01 오른쪽 서랍에서 바꿨다). 왼쪽 낱말 머리로 갈래를 고르고, 오른쪽은 「이름 · 값」 줄.
// 갈래: 일반 · 템플릿(덱을 만드는 스타일 한 벌) · 에이전트(앱 안 요청을 처리할 CLI) · 이미지 · 추가 기능(Extensions.tsx) · 에이전트 스킬(앱 밖 에이전트의 스킬 · CLI) · 업데이트
// 2026.11.24 : 「도형」 탭을 「템플릿」으로 바꿨다 — 한 벌만 고치던 것을 이름 붙여 여러 벌 두고, 덱마다 어느 것으로 만들었는지 남겨 같은 스타일을 다시 낸다.
//              Claude 탭의 「프롬프트」 · 「추가 지침」 칸은 없앴다 (prompt.ts 머리말).
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { ask, open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Detected, type EngineModel, type RemoteInfo, type SkillSpot, type Tool } from "../lib/api";
import { type Key, useT } from "../lib/i18n";
import { withOld } from "../lib/legacy";
import { themeCss, themeVars } from "../lib/deck";
import fontUrl from "pretendard/dist/web/variable/woff2/PretendardVariable.woff2?url";
import { type Engine, ENGINE_INSTALL, ENGINE_NAME, ENGINES, type EngineCli, type ImageProvider, LEVELS, type Level, type Template, BASIC, templateId, useSettings } from "../lib/settings";
import { freshPresets, sampleIdOf, sampleText } from "../lib/presets";
import { editTemplateLayouts, startNew } from "../lib/flows";
import { addPreset, addTemplateFromPath, freeName, saveTemplateFile, TEMPLATE_EXT } from "../lib/templates";
import { useDeck } from "../lib/store";
import { stopHost } from "../lib/collab";
import { SharePanel } from "./Collab";
import { ColorSuggest } from "./ColorSuggest";
import { ExtSettings } from "./Extensions";
import { below, openMenu } from "./ContextMenu";
import { Cover, coverBox } from "./TplPick";
import { templateBase } from "../lib/formats";
import { UsageRows } from "./Usage";
import { useUpdate } from "../lib/updater";

export type SettingsTab = Tab;
type Tab = "general" | "templates" | "agent" | "image" | "addins" | "connect" | "collab" | "update";

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
	return (
		<div className="seg" role="group">
			{options.map((o) => <button key={String(o.v)} aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.label}</button>)}
		</div>
	);
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
	return <div className="row"><div className="k">{k}</div><div className="v">{children}</div></div>;
}

/** 모델 드롭다운의 「직접 입력」 — 모델 이름과 겹치지 않는 값 */
const CUSTOM = "\u0000custom";
/** 「2.1.0 (Claude Code)」 · 「codex-cli 0.153.4」 → 판 번호만 */
const versionOf = (v: string) => v.match(/\d+\.\d+(?:\.\d+)?/)?.[0] ?? "";
/** 집 폴더는 ~ 로 — 줄이 짧아지고 끝(어느 프로그램인지)이 읽힌다 */
const homeShort = (p: string) => p.replace(/^[A-Za-z]:[\\/]Users[\\/][^\\/]+/i, "~").replace(/\\/g, "/");

export default function Settings({ onClose, tab: first = "general" }: { onClose: () => void; tab?: Tab }) {
	const t = useT();
	const [tab, setTab] = useState<Tab>(first);
	// 바깥을 누르면 닫는다 — 내보내기 · 릴리즈 팝업과 같게. 2026.11.26 : 설정만 바깥을 눌러도 남아 있다는 요청.
	// 제목 줄의 설정 단추(누르면 닫혔다 바로 다시 열린다) · 떠 있는 메뉴 · 팝업(본문 밖에 그려진다)은 바깥으로 치지 않는다
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const k = (e: MouseEvent) => {
			const el = e.target as Element;
			// .xd-back : 「추가 기능」 갈래가 여는 승인 · 만들기 창 (Extensions.tsx). 그 창을 누를 때 설정이 닫히면 창의 일이 끊긴다
			if (ref.current?.contains(el) || el.closest?.(".ctxmenu, .pop, .xd-back, [data-settings-toggle]")) return;
			onClose();
		};
		addEventListener("mousedown", k);
		return () => removeEventListener("mousedown", k);
	}, [onClose]);
	const tabs: Tab[] = ["general", "templates", "agent", "image", "addins", "connect", "collab", "update"];
	const names: Record<Tab, Key> = { general: "general", templates: "templates", agent: "agent", image: "image", addins: "addins", connect: "agentSkills", collab: "collab", update: "update" };
	return (
		<>
		<div className="settings-scrim" aria-hidden />
		<div className="settings" role="dialog" aria-modal="true" aria-label={t("settings")} ref={ref}>
			<nav>
				{tabs.map((x) => <button key={x} className={tab === x ? "on" : ""} onClick={() => setTab(x)}>{t(names[x])}</button>)}
				<button className="close" onClick={onClose}>{t("close")} <span className="mono" style={{ fontSize: 10 }}>Esc</span></button>
			</nav>
			{/* 템플릿은 목록 · 편집 칸이 저마다 굴러야 해서 갈래 칸 전체가 굴리지 않는다 (2026.12.02) */}
			<div className={"pane" + (tab === "templates" ? " fill" : "")}>
				<h3>{t(names[tab])}</h3>
				{tab === "general" && <General />}
				{tab === "templates" && <Templates onClose={onClose} />}
				{tab === "agent" && <Agent />}
				{tab === "image" && <Images />}
				{tab === "addins" && <ExtSettings />}
				{tab === "connect" && <Connect />}
				{tab === "collab" && <Collab />}
				{tab === "update" && <Update />}
			</div>
		</div>
		</>
	);
}

function General() {
	const t = useT();
	const { s, set } = useSettings();
	return (
		<>
			<Row k={t("language")}><Seg value={s.lang} options={[{ v: "ko", label: "한국어" }, { v: "en", label: "English" }]} onChange={(lang) => set((x) => ({ ...x, lang }))} /></Row>
			<Row k={t("theme")}><Seg value={s.theme} options={[{ v: "system", label: t("themeSystem") }, { v: "dark", label: t("themeDark") }, { v: "light", label: t("themeLight") }]} onChange={(theme) => set((x) => ({ ...x, theme }))} /></Row>
			<Row k={t("libraryDir")}>
				<span className="mono" style={{ fontSize: 12, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={s.library}>{s.library}</span>
				<button className="ghost" onClick={() => api.reveal(s.library)}>{t("folder")} ↗</button>
				<button className="ghost" onClick={async () => { const p = await open({ directory: true, defaultPath: s.library }); if (typeof p === "string") set((x) => ({ ...x, library: p })); }}>{t("change")}</button>
			</Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("libraryNote")}</span></Row>
			{/* 2026.12.04 : 새 덱의 만들 방향 기본값. 처음 화면에서 새 덱마다 바꾸고, 만든 덱은 덱 메뉴에서 바꾼다 */}
			<Row k={t("targetDefaultK")}>
				<Seg value={s.target} options={[{ v: "pptx", label: t("targetPptx") }, { v: "web", label: t("targetWeb") }]} onChange={(target) => set((x) => ({ ...x, target }))} />
			</Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t(s.target === "web" ? "targetWebHint" : "targetPptxHint")}. {t("targetDefaultNote")}</span></Row>
			<Row k={t("onboardK")}>
				<button className="ghost" onClick={() => set((x) => ({ ...x, onboarded: false, toured: false }))}>{t("onboardAgain")}</button>
			</Row>
		</>
	);
}

/** 에이전트 — 앱 안 요청(대화 · 점검 검토 · 글꼴 찾기 · 색 제안 …)을 처리할 CLI (engine.rs 머리말).
 *  경로 · 모델은 에이전트마다 따로 둔다. 추론 강도 · 격리는 함께 쓴다 (Gemini CLI 에는 추론 강도 인자가 없어 감춘다).
 *  2026.12.02 : 「Claude」 탭을 「에이전트」로 바꿨다. Codex CLI · Gemini CLI 도 돌리게 되어 이름이 맞지 않았고,
 *    찾은 실행 파일은 비어 있는 「경로」 칸 옆의 작은 판 번호로만 보였으며, Claude 말고는 모델 이름을 손으로 쳐야 했다.
 *    - 맨 위 목록이 에이전트마다 이 PC 에서 찾았는지와 판을 보이고, 거기서 고른다
 *    - 실행 파일 줄은 찾은 경로를 그대로 보인다. 다른 파일을 쓸 때만 「찾아보기」
 *    - 모델은 드롭다운 — Codex 는 그 CLI 가 받아 둔 목록(engine.rs models). 목록에 없는 이름은 「직접 입력」 */
function Agent() {
	const t = useT();
	const { s, set } = useSettings();
	const c = s.claude;
	const e = c.engine;
	const put = (p: Partial<typeof c>) => set((x) => ({ ...x, claude: { ...x.claude, ...p } }));
	const cliOf = (x: Engine) => (x === "claude" ? { path: c.path, model: c.model } : c[x]);
	const cli = cliOf(e);
	const putCli = (p: Partial<EngineCli>) => (e === "claude" ? put(p) : e === "codex" ? put({ codex: { ...c.codex, ...p } }) : put({ gemini: { ...c.gemini, ...p } }));
	// 에이전트마다 찾은 실행 파일 — 없는 키는 찾는 중, null 은 이 PC 에 없음
	const [found, setFound] = useState<Partial<Record<Engine, Detected | null>>>({});
	const paths = ENGINES.map((x) => cliOf(x).path).join("\n");
	useEffect(() => {
		setFound({});
		for (const x of ENGINES) api.claudeDetect(cliOf(x).path, x).then((d) => setFound((f) => ({ ...f, [x]: d })), () => setFound((f) => ({ ...f, [x]: null })));
	}, [paths]);
	const [models, setModels] = useState<EngineModel[]>([]);
	// 「직접 입력」을 고른 뒤 — 칸이 비어 있어도 드롭다운이 「기본 모델」로 돌아가지 않게
	const [typing, setTyping] = useState(false);
	useEffect(() => { setModels([]); setTyping(false); api.engineModels(e).then(setModels, () => {}); }, [e]);
	const f = found[e];
	const name = ENGINE_NAME[e];
	const model = models.find((m) => m.id === cli.model);
	const custom = typing || (!!cli.model && !model);
	// Codex 는 모델마다 받는 추론 강도가 다르다. max 는 Codex 에 없어 engine.rs 가 xhigh 로 바꾸므로 내지 않는다
	const efforts = ["low", "medium", "high", "xhigh", ...(e === "claude" ? ["max"] : [])].filter((v) => !model?.efforts?.length || model.efforts.includes(v));
	const browse = async () => {
		const p = await open({ title: name, defaultPath: f?.path, filters: [{ name, extensions: ["exe", "cmd", "bat", "js", "mjs"] }] });
		if (typeof p === "string") putCli({ path: p });
	};
	return (
		<>
			<div className="row" style={{ alignItems: "start" }}>
				<div className="k" style={{ paddingTop: 8 }}>{t("agentUse")}</div>
				<div className="v">
					<div className="providers" role="radiogroup" aria-label={t("agentUse")}>
						{ENGINES.map((x) => {
							const d = found[x];
							return (
								<button key={x} className="provider" role="radio" aria-checked={e === x} aria-pressed={e === x} onClick={() => put({ engine: x })}>
									<span className="r" /><span>{ENGINE_NAME[x]}</span>
									<span className={"st" + (d ? " ok" : "")}>{d === undefined ? "…" : d ? versionOf(d.version) || t("detected") : t("engineNotFound")}</span>
								</button>
							);
						})}
					</div>
				</div>
			</div>
			<Row k={t("exePath")}>
				{f
					? <span className="mono agent-exe" title={f.path}>{homeShort(f.path)}</span>
					: <span className="note agent-exe">{f === undefined ? "…" : t("noEngine").replace("{name}", name)}</span>}
				{f && <span className="note">{cli.path ? t("exeCustom") : t("exeAuto")}</span>}
				{cli.path && <button className="ghost" onClick={() => putCli({ path: "" })}>{t("exeReset")}</button>}
				<button className="ghost" onClick={() => void browse()}>{t("exeBrowse")}</button>
				{f === null && <button className="ghost" onClick={() => void openUrl(ENGINE_INSTALL[e]).catch(() => {})}>{t("claudeInstall")} ↗</button>}
			</Row>
			<Row k={t("model")}>
				<select className="field agent-model" value={custom ? CUSTOM : cli.model} aria-label={t("model")} onChange={(ev) => {
					const v = ev.target.value;
					setTyping(v === CUSTOM);
					if (v !== CUSTOM) putCli({ model: v });
				}}>
					<option value="">{t("modelDefault")}</option>
					{models.map((m) => <option key={m.id} value={m.id}>{m.name.toLowerCase() === m.id ? m.name : `${m.name} · ${m.id}`}</option>)}
					<option value={CUSTOM}>{t("modelCustom")}</option>
				</select>
				{custom && <input className="field mono" style={{ fontSize: 12 }} autoFocus={typing} placeholder={t("modelCustomPh")} value={cli.model} onChange={(ev) => putCli({ model: ev.target.value.trim() })} aria-label={t("modelCustom")} />}
			</Row>
			{e !== "gemini" && (
				<Row k={t("effort")}>
					<Seg value={c.effort} options={[{ v: "", label: t("auto") }, ...efforts.map((v) => ({ v, label: v }))]} onChange={(effort) => put({ effort })} />
				</Row>
			)}
			{/* 2026.12.01 : 늘 격리였던 것을 고를 수 있게 했다. 끄면 대화 요청이 내 CLAUDE.md · 스킬 · MCP 를 쓴다 (claude.rs 머리말) */}
			<Row k={t("isolation")}>
				<Seg value={c.isolated ? "on" : "off"} options={[{ v: "on", label: t("isolationOn") }, { v: "off", label: e === "claude" ? t("isolationOff") : t("engineOwnSettings").replace("{name}", name.split(" ")[0]) }]} onChange={(v) => put({ isolated: v === "on" })} />
			</Row>
			<Row k=""><span className={"note" + (c.isolated ? " ok" : "")} style={{ whiteSpace: "normal" }}>{t(e === "claude" ? (c.isolated ? "isolationOnNote" : "isolationOffNote") : e === "codex" ? (c.isolated ? "codexIsolatedNote" : "codexOwnNote") : (c.isolated ? "geminiIsolatedNote" : "geminiOwnNote"))}</span></Row>
			{e !== "claude" && <Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("engineOtherNote")}</span></Row>}
			{/* 2026.12.03 : 고친 뒤 점검 (audit.ts selfCheck). 턴마다 쪽을 그려 재고 가끔 한 번 더 돌아 사용량이 늘 수 있어 끌 수 있게 둔다 */}
			<Row k={t("selfCheck")}>
				<Seg value={c.selfCheck ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => put({ selfCheck: !!v })} />
			</Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("selfCheckNote")}</span></Row>
			{/* 2026.12.03 : 작업 중 그려 보기 (mcp.rs). 그림 값만큼 사용량이 늘어 끌 수 있게 둔다. Gemini 에는 붙지 않는다 */}
			{e !== "gemini" && (
				<>
					<Row k={t("agentTools")}>
						<Seg value={c.tools ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => put({ tools: !!v })} />
					</Row>
					<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("agentToolsNote")}</span></Row>
				</>
			)}
			{/* 2026.12.03 : 웹 찾기. 기본 끔: 덱 내용이 검색어로 나가고, 웹 글에 숨은 지시가 섞여 들 수 있다 (claude.rs 머리말) */}
			<Row k={t("agentWeb")}>
				<Seg value={c.web ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => put({ web: !!v })} />
			</Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("agentWebNote")}</span></Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("styleInTemplate")}</span></Row>
			{e === "claude" && <UsageRows Row={Row} />}
		</>
	);
}

function Images() {
	const t = useT();
	const { s, set } = useSettings();
	const im = s.image;
	const put = (p: Partial<typeof im>) => set((x) => ({ ...x, image: { ...x.image, ...p } }));
	const [tools, setTools] = useState<Tool[] | null>(null);
	useEffect(() => { api.toolsDetect().then(setTools, () => setTools([])); }, []);
	const tool = (n: string) => tools?.find((x) => x.name === n);
	const list: { v: ImageProvider; label: Key; st: string; ok: boolean }[] = [
		{ v: "svg", label: "svg", st: "Claude", ok: true },
		{ v: "codex-cli", label: "codexCli", st: tools ? (tool("codex")?.path ? tool("codex")!.version.replace(/^codex-cli\s*/, "") || t("detected") : t("missing")) : "…", ok: !!tool("codex")?.path },
		{ v: "gemini-cli", label: "geminiCli", st: tools ? (tool("gemini")?.path ? tool("gemini")!.version || t("detected") : t("missing")) : "…", ok: !!tool("gemini")?.path },
		{ v: "openai", label: "openaiApi", st: im.openaiKey ? "key" : "", ok: !!im.openaiKey },
		{ v: "gemini", label: "geminiApi", st: im.geminiKey ? "key" : "", ok: !!im.geminiKey },
	];
	return (
		<>
			<div className="row" style={{ alignItems: "start" }}>
				<div className="k" style={{ paddingTop: 8 }}>{t("provider")}</div>
				<div className="v">
					<div className="providers">
						{list.map((p) => (
							<div key={p.v}>
								<button className="provider" aria-pressed={im.provider === p.v} onClick={() => put({ provider: p.v })} style={{ width: "100%" }}>
									<span className="r" /><span>{t(p.label)}</span><span className={"st" + (p.ok ? " ok" : "")}>{p.st}</span>
								</button>
								{im.provider === p.v && p.v === "openai" && (
									<div className="provider-extra">
										<input className="field mono" type="password" placeholder={t("apiKey")} value={im.openaiKey} onChange={(e) => put({ openaiKey: e.target.value })} />
										<input className="field mono" placeholder={t("model")} value={im.openaiModel} onChange={(e) => put({ openaiModel: e.target.value })} />
									</div>
								)}
								{im.provider === p.v && p.v === "gemini" && (
									<div className="provider-extra">
										<input className="field mono" type="password" placeholder={t("apiKey")} value={im.geminiKey} onChange={(e) => put({ geminiKey: e.target.value })} />
										<input className="field mono" placeholder={t("model")} value={im.geminiModel} onChange={(e) => put({ geminiModel: e.target.value })} />
									</div>
								)}
							</div>
						))}
					</div>
				</div>
			</div>
			{im.provider !== "svg" && <Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("imageStyleInTemplate")}</span></Row>}
		</>
	);
}

const FONTS = ["Pretendard", "Malgun Gothic", "Noto Sans KR", "KoPubWorld돋움체 Medium", "Nanum Gothic", "Segoe UI"];

/** 템플릿 — 왼쪽은 템플릿 목록(고르기 · 새로 만들기), 오른쪽은 고른 템플릿 한 벌의 편집.
 *  2026.12.01 : 입력란 열다섯 줄을 위에서 아래로 늘어놓던 것을 다시 짰다. 삭제가 이름 칸 옆(내보내기와 나란히)에 있었고,
 *    목록 · 「복제」 · 「파일에서」 · 끌어 놓기 안내가 한 덩어리로 섞였으며, 바꾼 결과(견본)는 한참 아래에 있어 고치면서 볼 수 없었다.
 *    - 복제 · 내보내기 · 삭제는 목록 줄의 ⋯(오른쪽 클릭)로 — 그 템플릿 하나에 하는 일이다.
 *      새로 만들기(복제 · 파일 · 열린 덱에서)는 목록 위 「새 템플릿」 한 곳에서 고른다.
 *    - 머리: 이름(바로 고친다) · 새 덱에 쓰는지 · 열린 덱에 적용.
 *  2026.12.02 : 위쪽 표지 갤러리(한 줄 가로 넘김)를 왼쪽 세로 목록으로 바꿨다. 템플릿이 늘면 표지 몇 개만 보였고,
 *    마우스 휠은 세로로만 굴러 옆 표지로 넘어가지 않았다. 목록은 편집 칸과 따로 세로로 굴리고, 많으면 이름으로 찾고, ↑↓ 로 옮긴다.
 *    편집 칸은 머리(이름 · 견본 · 적용)를 붙박고 아래 묶음만 굴린다 — 무엇을 고치든 견본이 보인다.
 *    묶음의 줄은 모두 같은 이름 칸 · 값 칸에 맞췄다. 글자 위계 · 지침 칸만 제 격자를 따로 써서 줄이 어긋나 보였다.
 *  덱을 열어 두면 그 템플릿부터 보인다. 템플릿을 고쳐도 열린 덱은 「적용」을 눌러야 바뀐다 (theme.css 를 다시 쓴다) */
function Templates({ onClose }: { onClose: () => void }) {
	const t = useT();
	const { s, set } = useSettings();
	const deck = useDeck((x) => x.deck);
	const dir = useDeck((x) => x.dir);
	const notify = useDeck((x) => x.notify);
	const [edit, setEdit] = useState(() => (deck?.template && s.templates.some((x) => x.id === deck.template) ? deck.template : s.template));
	// 샘플 템플릿(presets.ts)은 누르면 미리 보기만 한다 — 「내 템플릿에 추가」를 누르거나 한 칸이라도 고치면 설정에 들어가 처음 화면에도 보인다 (2026.12.02).
	//   눌러 보기만 해도 들어가던 때는 둘러본 것이 모두 처음 화면 템플릿 줄에 쌓였다. 고치면 복사본으로 옮겨 가(put) 고치던 칸이 이어서 그 복사본을 고친다
	const recs = freshPresets(s);
	const peek = recs.find((x) => x.id === edit);
	const sh = peek || s.templates.find((x) => x.id === edit) || s.templates[0];
	const nameRef = useRef<HTMLInputElement>(null);
	// 샘플을 고치면 샘플 자리에 그대로 저장한다 — 내 템플릿에 복사하지 않는다(사용자 · 2026.12.03). 원본은 「원래대로」
	const put = (p: Partial<Template>) => peek ? set((x) => ({ ...x, sampleEdits: { ...x.sampleEdits, [peek.id]: { ...(x.sampleEdits?.[peek.id] || {}), ...p } } })) : set((x) => ({ ...x, templates: x.templates.map((y) => (y.id === sh.id ? { ...y, ...p } : y)) }));
	// 이 샘플에서 들인 내 템플릿 — 있으면 「내 템플릿에 추가」 대신 그 템플릿으로 「새로 만들기」
	const owned = peek ? s.templates.find((x) => sampleIdOf(x.id) === peek.id) : undefined;
	const newDeck = async (id: string) => {
		onClose();
		try { await startNew("", id); } catch (e) { notify(String(e), "err"); }
	};
	const add = (from: Template, name: string) => {
		const n: Template = { ...from, id: templateId(), name };
		set((x) => ({ ...x, templates: [...x.templates, n] }));
		setEdit(n.id);
		return n;
	};
	// 레이아웃 고치기 — 설정을 닫고 그 템플릿의 편집용 덱을 슬라이드 마스터로 연다 (flows.ts editTemplateLayouts · 2026.12.03).
	//   원본 그대로 들인 PPTX 템플릿은 새 덱을 원본 파일에서 짓기 때문에, 고친 레이아웃이 쓰이지 않아 내지 않는다
	const editLayouts = async (id: string) => {
		onClose();
		try { await editTemplateLayouts(id); } catch (e) { notify(String(e), "err"); }
	};
	// 지우기 전에 묻는다 — 되살릴 길이 없다 (2026.11.27 : 한 번 누르면 바로 사라졌다)
	const remove = async (x: Template) => {
		if (s.templates.length < 2) return;
		if (!(await ask(t("tplDeleteAsk").replace("{name}", x.name), { title: t("delete"), kind: "warning", okLabel: t("delete"), cancelLabel: t("cancel") }))) return;
		const rest = s.templates.filter((y) => y.id !== x.id);
		set((v) => ({ ...v, templates: rest, template: v.template === x.id ? rest[0].id : v.template }));
		if (x.id === sh.id) setEdit(rest[0].id);
	};
	const fromDeck = async () => {
		if (!deck) return;
		try {
			add({ ...sh, ...themeVars(await api.readText(dir, "theme.css")), guide: "", imageStyle: "" }, deck.title);
		} catch (e) { notify(String(e), "err"); }
	};
	const addFile = async () => {
		const p = await open({ filters: [{ name: t("templates"), extensions: withOld([TEMPLATE_EXT, "pptx", "potx"]) }] });
		if (typeof p !== "string") return;
		try { const n = await addTemplateFromPath(p); setEdit(n.id); notify(`${t("tplAdded")} · ${n.name}`); }
		catch (e) { notify(String(e), "err"); }
	};
	const exportFile = async (x: Template) => {
		const p = await save({ defaultPath: `${x.name}.${TEMPLATE_EXT}`, filters: [{ name: t("templates"), extensions: [TEMPLATE_EXT] }] });
		if (p) await saveTemplateFile(x, p).then(() => notify(p.split(/[\\/]/).pop()!), (e) => notify(String(e), "err"));
	};
	const useForNew = (id: string) => set((x) => ({ ...x, template: id }));
	const putLevel = (l: Level, p: Partial<Template["scale"][Level]>) => put({ scale: { ...sh.scale, [l]: { ...sh.scale[l], ...p } } });
	const lvName: Record<Level, Key> = { display: "lvDisplay", title: "lvTitle", subtitle: "lvSubtitle", body: "lvBody", caption: "lvCaption" };
	const applyToDeck = async () => {
		if (!deck) return;
		// theme.css 는 :root 변수만 바꾸고, deck.json 에 템플릿을 남긴다 — 다음 턴부터 이 템플릿의 지침이 실린다 (prompt.ts)
		try {
			await useDeck.getState().applyTheme(sh);
			notify(`${sh.name} → ${deck.title}`);
		} catch (e) { notify(String(e), "err"); }
	};
	// 표지의 ⋯ · 오른쪽 클릭 — 그 템플릿 하나에 하는 일. 지우기는 줄을 띄워 맨 아래에 둔다
	const tileMenu = (e: React.MouseEvent | MouseEvent, x: Template) => {
		setEdit(x.id);
		openMenu(e, [
			{ label: t("rename"), run: () => requestAnimationFrame(() => { nameRef.current?.focus(); nameRef.current?.select(); }) },
			{ label: t("duplicateTemplate"), run: () => add(x, `${x.name} 2`) },
			{ label: t("useForNew"), run: () => useForNew(x.id), checked: x.id === s.template, disabled: x.id === s.template },
			...(x.original ? [] : [{ label: t("tplEditLayouts"), run: () => void editLayouts(x.id) }]),
			{ label: t("tplExport"), run: () => void exportFile(x) },
			"-",
			{ label: t("delete"), run: () => void remove(x), danger: true, disabled: s.templates.length < 2 },
		]);
	};
	// 직접 만들기 — 기본 값(BASIC)에서 빈 템플릿 하나를 새로 짓고, 바로 레이아웃 만들기(슬라이드 마스터)로 넘어간다 (2026.12.03).
	//   전에는 지금 고른 템플릿 복제 · 파일 · 열린 덱뿐이라, 처음부터 만들려면 아무거나 복제해 하나하나 되돌려야 했다.
	//   이름 칸에 초점만 주던 때는 레이아웃을 만들 길이 설정 안에 없어, 덱을 하나 만들어 마스터 보기에서 「템플릿으로 저장」해야 했다 (사용자)
	const blank = () => {
		const { layoutList: _l, layouts: _ls, master: _m, starter: _st, from: _f, ...base } = BASIC;
		const n = add({ ...base, scale: structuredClone(BASIC.scale), palette: [...BASIC.palette] }, freeName(t("tplBlankName")));
		void editLayouts(n.id);
	};
	const newMenu = (e: React.MouseEvent | MouseEvent) => openMenu(e, [
		{ label: t("tplBlank"), run: blank },
		{ label: `${t("duplicateTemplate")} · ${sh.name}`, run: () => add(sh, `${sh.name} 2`) },
		{ label: `${t("tplFromFile")}…`, kbd: "PPTX · POTX", run: () => void addFile() },
		...(deck ? [{ label: t("templateFromDeck"), run: () => void fromDeck() }] : []),
	]);
	const isDef = sh.id === s.template;
	const onDeck = deck?.template === sh.id;
	// 목록 — 내 템플릿, 그 아래 아직 들이지 않은 샘플 (presets.ts · 처음 화면에는 내지 않는다). 여럿이면 이름으로 거른다
	const [q, setQ] = useState("");
	const listRef = useRef<HTMLDivElement>(null);
	const hit = (x: Template) => !q.trim() || x.name.toLowerCase().includes(q.trim().toLowerCase());
	const mine = s.templates.filter(hit);
	const samples = recs.filter(hit);
	const order = [...mine, ...samples];
	const focusPicked = () => requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
	// 고른 줄이 목록 밖에 있으면 보이게 — 열린 덱의 템플릿부터 보일 때 · ↑↓ 로 옮길 때
	useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [edit]);
	const step = (ev: React.KeyboardEvent) => {
		if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
		ev.preventDefault();
		const i = order.findIndex((x) => x.id === sh.id);
		const n = order[Math.max(0, Math.min(order.length - 1, i + (ev.key === "ArrowDown" ? 1 : -1)))];
		if (n) { setEdit(n.id); focusPicked(); }
	};
	const item = (x: Template, sample: boolean) => {
		const meta = sample ? "" : [x.id === s.template ? t("forNewDecks") : "", deck?.template === x.id ? t("thisDeck") : ""].filter(Boolean).join(" · ");
		return (
			<div key={x.id} role="option" aria-selected={x.id === sh.id} tabIndex={x.id === sh.id ? 0 : -1} className={"tpl-item" + (sample ? " rec" : "")}
				onClick={() => setEdit(x.id)} onContextMenu={sample ? undefined : (e) => tileMenu(e, x)}
				title={sample ? `${x.name}\n${t("tplRecHint")}` : x.from ? `${x.name}\n${t("tplFrom")} ${x.from}` : x.name}>
				{/* 크기를 정한 템플릿(카드뉴스 · 세로)은 16:9 칸 가운데에 제 비율로 (2026.12.04) */}
				<span className="tpl-thumb" aria-hidden><span className="tpl-tile"><Cover tpl={x} title={sampleText(x.id, s.lang)?.title ?? t("tplSampleTitle")} box={x.size ? coverBox(x.size, { w: 184, h: 104 }) : undefined} /></span></span>
				<span className="txt">
					<span className="nm">{x.name || t("untitled")}</span>
					{meta && <span className="meta">{meta}</span>}
				</span>
				{!sample && (
					<button className="more" tabIndex={-1} onClick={(e) => { e.stopPropagation(); tileMenu(below(e.currentTarget), x); }} aria-label={`${x.name} · ${t("tplMore")}`} title={t("tplMore")}>
						<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><circle cx="3.5" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="12.5" cy="8" r="1.3" /></svg>
					</button>
				)}
			</div>
		);
	};
	return (
		<div className="tpl-mgr">
			<div className="tpl-list">
				<button className="ghost tpl-new" onClick={(e) => newMenu(below(e.currentTarget))} title={t("tplDropHint")}>+ {t("tplNew")}</button>
				{s.templates.length + recs.length > 8 && (
					<input className="field tpl-find" type="search" placeholder={t("tplFind")} value={q} aria-label={t("tplFind")} onChange={(e) => setQ(e.target.value)}
						onKeyDown={(e) => { if (e.key === "ArrowDown" && order[0]) { e.preventDefault(); setEdit(order[0].id); focusPicked(); } }} />
				)}
				<div className="tpl-items" role="listbox" aria-label={t("templates")} ref={listRef} onKeyDown={step}>
					<div className="tpl-group" role="presentation">{t("tplMine")}<span>{s.templates.length}</span></div>
					{mine.map((x) => item(x, false))}
					{samples.length > 0 && <div className="tpl-group" role="presentation">{t("tplSample")}</div>}
					{samples.map((x) => item(x, true))}
					{!order.length && <p className="note tpl-none">{t("tplNoMatch")}</p>}
				</div>
			</div>

			<div className="tpl-detail">
				{/* 머리는 하나로 둔다 — 샘플 템플릿을 미리 보다 이름을 치면 첫 글자에 내 템플릿으로 들어가는데, 머리를 갈아 끼우면 이름 칸이 새로 그려져 커서가 빠진다 */}
				<div className="tpl-top">
					<div className="tpl-id">
						<input ref={nameRef} className="tpl-name" value={sh.name} placeholder={t("untitled")} onChange={(e) => put({ name: e.target.value })} aria-label={t("name")} spellCheck={false} />
						<div className="tpl-state">
							{/* 샘플 안내 글은 뺐다(사용자 · 2026.12.03) — 샘플인 것은 목록의 「샘플」 묶음이 말해 준다 */}
							{/* 샘플도 「새 덱에 쓰기」 — 기본 템플릿은 내 템플릿 중 하나여야 하므로, 들인 것이 있으면 그것을 · 없으면 들여서 쓴다 (2026.12.03) */}
							{peek ? (owned && owned.id === s.template
								? <span className="on">{t("tplNewUses")}</span>
								: <button onClick={() => useForNew(owned?.id ?? addPreset(peek).id)} title={owned ? t("tplRecUseOwned").replace("{name}", owned.name) : t("tplRecUseAdd")}>{t("useForNew")}</button>)
								: isDef ? <span className="on">{t("tplNewUses")}</span> : <button onClick={() => useForNew(sh.id)}>{t("useForNew")}</button>}
						</div>
						{/* 큰 단추 한 줄 — 샘플을 고쳤으면 그 오른쪽에 「원래대로」 (사용자 · 2026.12.03) */}
						<div className="tpl-acts">
							{peek ? (owned
								? <button className="tpl-apply" onClick={() => void newDeck(owned.id)} title={t("tplRecOwned").replace("{name}", owned.name)}>{t("tplNewDeck")}</button>
								: <button className="tpl-apply" onClick={() => setEdit(addPreset(peek).id)}>{t("tplRecAdd")}</button>)
								// 내 템플릿도 고르면 바로 그 템플릿으로 새로 만든다 — 샘플에서 들인 것만 되던 것을 모든 내 템플릿으로 (2026.12.03). 열린 덱이 있으면 「적용」이 곁에
								: <>
									<button className="tpl-apply" onClick={() => void newDeck(sh.id)} title={t("tplNewDeckHint")}>{t("tplNewDeck")}</button>
									{deck && <button className="tpl-reset" onClick={applyToDeck} title={deck.title}>{onDeck ? t("tplReapply") : t("applyToDeck")}</button>}
								</>}
							{peek && s.sampleEdits?.[peek.id] && <button className="tpl-reset" onClick={() => set((x) => { const { [peek.id]: _, ...rest } = x.sampleEdits || {}; return { ...x, sampleEdits: rest }; })} title={t("tplRecResetHint")}>{t("tplRecReset")}</button>}
						</div>
					</div>
					<div className="tpl-side" title={t("tplPreviewNote")} aria-label={t("tplPreview")}>{sh.original ? <span className="specimen orig"><Cover tpl={sh} title={sh.name} /></span> : <Specimen sh={sh} />}</div>
				</div>
				{!!sh.starter?.length && <StarterStrip sh={sh} />}

				<div className="tpl-form">
					<section>
						<h4>{t("font")}</h4>
						<Row k={t("lvBody")}>
							<input className="field" list="tpl-fonts" value={sh.font} onChange={(e) => put({ font: e.target.value })} aria-label={`${t("font")} · ${t("lvBody")}`} />
						</Row>
						<Row k={t("tplHeadShort")}>
							<input className="field" list="tpl-fonts" value={sh.headFont} placeholder={t("sameAsBody")} onChange={(e) => put({ headFont: e.target.value })} aria-label={t("headFont")} />
						</Row>
						<datalist id="tpl-fonts">{FONTS.map((f) => <option key={f} value={f} />)}</datalist>
					</section>
					<section>
						<h4>{t("palette")}</h4>
						<Row k={t("tplBaseColors")}>
							{(["ink", "paper", "accent"] as const).map((k) => (
								<label key={k} className="tpl-color">
									<span className="swatch" style={{ background: sh[k] }}><input type="color" value={sh[k]} onChange={(e) => put({ [k]: e.target.value.toUpperCase() })} aria-label={t(k)} /></span>
									<span className="note">{t(k)}</span>
								</label>
							))}
						</Row>
						<Row k={t("paletteMore")}>
							{/* 2026.11.30 : 색마다 × 로 지운다. 전에는 「−」(이름은 「이 색 삭제」인데 마지막 색을 지웠다) · 우클릭(보이지 않는다)뿐이었다 */}
							{sh.palette.map((c, i) => (
								<span key={i} className="swatch-x">
									<span className="swatch" style={{ background: c }} title={`--c${i + 1} ${c}`}>
										<input type="color" value={c} onChange={(e) => put({ palette: sh.palette.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)) })} aria-label={`--c${i + 1}`} />
									</span>
									<button onClick={() => put({ palette: sh.palette.filter((_, j) => j !== i) })} title={`${t("removeColor")} (${c})`} aria-label={`${t("removeColor")} --c${i + 1}`}>×</button>
								</span>
							))}
							{sh.palette.length < 6 && <button className="swatch add" onClick={() => put({ palette: [...sh.palette, sh.accent] })} title={t("addColor")} aria-label={t("addColor")}>+</button>}
						</Row>
						<ColorSuggest sh={sh} put={put} />
					</section>
					<section>
						<h4>{t("typeScale")}</h4>
						{LEVELS.map((l) => (
							<Row key={l} k={t(lvName[l])}>
								<input className="field mono tpl-num" type="number" min={8} max={200} value={sh.scale[l].size} onChange={(e) => +e.target.value > 0 && putLevel(l, { size: +e.target.value })} aria-label={`${t(lvName[l])} px`} />
								<span className="note">px</span>
								<select className="field tpl-weight" value={sh.scale[l].weight} onChange={(e) => putLevel(l, { weight: +e.target.value })} aria-label={t(lvName[l])}>
									{[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
								</select>
								<span className="tpl-eg" style={{ fontFamily: `"${(l === "body" || l === "caption" ? sh.font : sh.headFont || sh.font)}", "Malgun Gothic", sans-serif`, fontWeight: sh.scale[l].weight, fontSize: Math.min(26, Math.max(11, sh.scale[l].size * 0.4)) }}>가나다</span>
							</Row>
						))}
					</section>
					<section>
						<h4>{t("tplShape")}</h4>
						<Row k={t("margin")}><div className="range"><input type="range" min={0} max={160} step={4} value={sh.margin} onChange={(e) => put({ margin: +e.target.value })} /><span>{sh.margin}px</span></div></Row>
						<Row k={t("radius")}><div className="range"><input type="range" min={0} max={32} value={sh.radius} onChange={(e) => put({ radius: +e.target.value })} /><span>{sh.radius}px</span></div></Row>
						<Row k={t("stroke")}><div className="range"><input type="range" min={0.5} max={4} step={0.5} value={sh.stroke} onChange={(e) => put({ stroke: +e.target.value })} /><span>{sh.stroke}px</span></div></Row>
						<Row k={t("shadow")}><Seg value={sh.shadow} options={[{ v: "none", label: t("none") }, { v: "soft", label: t("soft") }]} onChange={(shadow) => put({ shadow })} /></Row>
						<Row k={t("iconStyle")}><Seg value={sh.icon} options={[{ v: "line", label: t("line") }, { v: "solid", label: t("solid") }]} onChange={(icon) => put({ icon })} /></Row>
					</section>
					<section>
						<h4>{t("tplClaude")}</h4>
						<Row k={t("guide")}>
							<textarea className="field" rows={5} placeholder={t("guideHint")} value={sh.guide} onChange={(e) => put({ guide: e.target.value })} aria-label={t("guide")} />
							<span className="note">{t("tplClaudeLead")}</span>
						</Row>
						<Row k={t("imageStyle")}>
							<input className="field" placeholder="flat editorial illustration, muted palette" value={sh.imageStyle} onChange={(e) => put({ imageStyle: e.target.value })} aria-label={t("imageStyle")} />
							{s.image.provider === "svg" && <span className="note">{t("imageStyleSvg")}</span>}
						</Row>
					</section>
				</div>
			</div>
		</div>
	);
}

/** 견본 쪽 — 이 템플릿으로 만든 슬라이드 한 장을 실제 크기(1280×720)로 그려 줄인다. 글자 크기 · 여백 · 모서리 · 선 · 그림자가 실제 비율 그대로 보인다.
 *  2026.12.01 : 「Aa 가나 123」 과 빈 상자 셋이던 것을 바꿨다 — 글자 위계 · 여백을 고쳐도 견본이 따라 바뀌지 않았다 */
/** 시작 쪽 미리보기 — 이 템플릿으로 새로 만들면 깔리는 쪽들을 작게 늘어놓는다 (starters.ts · 2026.12.03).
 *  쪽 HTML 을 지금 템플릿 값의 theme.css 와 함께 그려, 색 · 글꼴 · 여백을 고치면 바로 따라 바뀌는 것을 보인다 */
function StarterStrip({ sh }: { sh: Template }) {
	const t = useT();
	// 템플릿을 그린 쪽 크기로 (카드뉴스 · 세로 샘플 · 2026.12.04). 16:9 칸에 넣으면 아래가 잘렸다. 높이 90 에 맞춰 줄인다
	const page = templateBase(sh);
	const css = useMemo(() => themeCss(sh, page).replace(`url("assets/fonts/PretendardVariable.woff2")`, `url("${new URL(fontUrl, location.href).href}")`), [sh]);
	const list = sh.starter!;
	const k = 90 / page.h, fw = Math.round(page.w * k);
	return (
		<div className="tpl-starter">
			<div className="hd">{t("tplStarter").replace("{n}", String(list.length))}</div>
			<div className="row">
				{list.map((p, i) => (
					<figure key={i} title={p.title} style={{ width: Math.max(fw, 64) }}>
						<span className="frame" style={{ width: fw }}><iframe sandbox="" tabIndex={-1} aria-hidden style={{ width: page.w, height: page.h, transform: `scale(${k})` }} srcDoc={`<!doctype html><meta charset="utf-8"><style>${css}\nbody{overflow:hidden}</style>${p.html}`} /></span>
						<figcaption>{i + 1}. {p.title}</figcaption>
					</figure>
				))}
			</div>
		</div>
	);
}

function Specimen({ sh }: { sh: Template }) {
	const t = useT();
	// 포트폴리오 같은 샘플은 그 발표다운 견본 글로 (presets.ts sampleText)
	const own = sampleText(sh.id, useSettings((x) => x.s.lang));
	const sw = sh.stroke;
	const head = `"${sh.headFont || sh.font}", "Malgun Gothic", sans-serif`;
	const body = `"${sh.font}", "Malgun Gothic", sans-serif`;
	const soft = `color-mix(in srgb, ${sh.ink} 16%, ${sh.paper})`;
	const lv = (l: Level) => ({ fontSize: sh.scale[l].size, fontWeight: sh.scale[l].weight });
	const icon = (d: string) => sh.icon === "line"
		? <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={sh.accent} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
		: <svg width="40" height="40" viewBox="0 0 24 24" fill={sh.accent}><path d={d} /></svg>;
	const bars = [0.55, 0.8, 0.65, 0.95, 0.72, 0.6];
	const colors = sh.palette.length ? sh.palette : [sh.accent];
	// 템플릿을 그린 쪽 크기 그대로 (카드뉴스 1080 · 세로 720×1280 · 2026.12.04). 가로는 폭 192, 세로는 높이 240 에 맞춰 줄인다
	const page = templateBase(sh), r = page.w / page.h;
	const boxW = r >= 1 ? 192 : Math.round(240 * r);
	const keys: Key[] = ["tplSampleLine1", "tplSampleLine2", "tplSampleLine3"];
	const lines: [string, string][] = (["M4 12h16M12 4v16", "M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M5 19V9m7 10V5m7 14v-7"] as const).map((d, i) => [own ? own.lines[i] : t(keys[i]), d]);
	return (
		<div className="specimen" aria-hidden style={{ width: boxW, aspectRatio: `${page.w} / ${page.h}` }}>
			<div className="sp-page" style={{ background: sh.paper, color: sh.ink, fontFamily: body, padding: sh.margin, width: page.w, height: page.h, transform: `scale(${boxW / page.w})` }}>
				<div style={{ width: 56, height: 8, borderRadius: 4, background: sh.accent, marginBottom: 24 }} />
				<div style={{ ...lv("title"), fontFamily: head, lineHeight: 1.2, letterSpacing: "-0.01em" }}>{own?.title ?? t("tplSampleTitle")}</div>
				<div className="sp-cols" style={{ marginTop: 40, gap: Math.max(24, sh.margin * 0.5) }}>
					<div style={{ ...lv("body"), lineHeight: 1.5 }}>
						{lines.map(([text, d]) => <div key={d} className="sp-li">{icon(d)}<span>{text}</span></div>)}
					</div>
					<div className="sp-card" style={{ borderRadius: sh.radius, border: `${sw}px solid ${soft}`, boxShadow: sh.shadow === "soft" ? "0 12px 32px rgba(0,0,0,.12)" : "none" }}>
						<div className="sp-bars">
							{bars.map((h, i) => <i key={i} style={{ height: `${h * 100}%`, borderRadius: Math.min(sh.radius, 8) / 2, background: colors[i % colors.length] }} />)}
						</div>
						<div style={{ ...lv("caption"), marginTop: 14, opacity: 0.65 }}>{own?.cap ?? t("tplSampleCap")}</div>
					</div>
				</div>
			</div>
		</div>
	);
}

/** 에이전트 스킬 — 앱 밖 에이전트(Claude Code · Codex CLI · Gemini CLI …)가 스킬 「decko」와 CLI 로 이 앱을 부린다 (control.rs · cli.rs · remote.ts).
 *  2026.12.02 : 「Claude Code 연결」을 바꿨다. 스킬이 Claude Code 자리에만 깔렸고, 사용법 글 · CLI 경로가 설정 줄에 붙어 있었다.
 *    에이전트마다 자기 스킬 폴더를 읽으므로 줄마다 설치 · 업데이트 · 삭제한다. 목록에 없는 에이전트는 그 스킬 폴더를 더한다.
 *  스킬은 실행 파일에 담겨 있어 앱을 새 판으로 올리면 깔린 스킬과 어긋난다 — 2026.12.02 부터 앱이 뜰 때 저절로 맞춘다 (control.rs refresh_skills).
 *  다른 자리에 둔 앱이 깐 스킬은 그대로 두므로 그때만 줄의 「업데이트」를 누른다 */
function Connect() {
	const t = useT();
	const { s, set } = useSettings();
	const notify = useDeck((x) => x.notify);
	const [info, setInfo] = useState<RemoteInfo | null>(null);
	const [spots, setSpots] = useState<SkillSpot[] | null>(null);
	const [busy, setBusy] = useState(false);
	// 이 PC 에 있는 엔진 — 없는 엔진 줄은 흐리게 두고 「모두 설치」에서 뺀다
	const [has, setHas] = useState<Partial<Record<Engine, boolean>>>({});
	const extra = s.remote.skillDirs;
	const load = () => api.remoteInfo().then(setInfo, () => {});
	const loadSpots = () => api.skillList(extra).then(setSpots, () => setSpots([]));
	useEffect(() => {
		load();
		// 바깥 명령이 끝날 때마다 최근 명령을 다시 읽는다
		const un = listen("remote-log", () => load());
		return () => { un.then((f) => f()); };
	}, []);
	useEffect(() => { load(); }, [s.remote.enabled]);
	useEffect(() => { loadSpots(); }, [extra.join("\n")]);
	useEffect(() => {
		for (const e of ENGINES) {
			const p = e === "claude" ? s.claude.path : s.claude[e].path;
			api.claudeDetect(p, e).then((d) => setHas((h) => ({ ...h, [e]: !!d })), () => setHas((h) => ({ ...h, [e]: false })));
		}
	}, []);
	const run = async (f: () => Promise<unknown>) => {
		setBusy(true);
		try { await f(); } catch (e) { notify(String(e), "err"); }
		finally { setBusy(false); await loadSpots(); }
	};
	const nameOf = (x: SkillSpot) => (x.agent ? ENGINE_NAME[x.agent as Engine] ?? x.agent : x.dir.replace(/[\\/]decko$/i, "").split(/[\\/]/).slice(-2).join("/"));
	// 집 폴더는 ~ 로 — 줄이 짧아지고 어느 에이전트 자리인지 끝이 읽힌다
	const home = info?.control.match(/^([A-Za-z]:[\\/]Users[\\/][^\\/]+)/i)?.[1];
	const short = (d: string) => (home && d.toLowerCase().startsWith(home.toLowerCase()) ? "~" + d.slice(home.length) : d).replace(/\\/g, "/");
	const wanted = (x: SkillSpot) => !x.agent || x.installed || has[x.agent as Engine];
	const todo = (spots ?? []).filter((x) => wanted(x) && !x.current);
	const addDir = async () => {
		const p = await open({ directory: true, title: t("skillAddDir") });
		if (typeof p !== "string") return;
		// 고른 것이 스킬 모음 폴더면 그 안에 decko 를 만든다. decko 폴더 자신을 골랐으면 그대로
		const dir = /[\\/]decko$/i.test(p) ? p : p.replace(/[\\/]+$/, "") + "\\decko";
		if ((spots ?? []).some((x) => x.dir.toLowerCase() === dir.toLowerCase())) return;
		set((x) => ({ ...x, remote: { ...x.remote, skillDirs: [...x.remote.skillDirs, dir] } }));
		await run(() => api.skillInstall(dir));
	};
	const menu = (e: React.MouseEvent | MouseEvent, x: SkillSpot) => openMenu(e, [
		{ label: t("openFolder"), run: () => void api.reveal(x.dir), disabled: !x.installed },
		"-",
		{ label: t("skillRemove"), danger: true, disabled: !x.installed, run: () => void run(() => api.skillRemove(x.dir)) },
		...(x.agent ? [] : [{ label: t("skillForget"), run: () => set((v) => ({ ...v, remote: { ...v.remote, skillDirs: v.remote.skillDirs.filter((d) => d !== x.dir) } })) }]),
	]);
	if (!info || !spots) return null;
	return (
		<>
			<div className="skill-spots" role="list" aria-label={t("skill")}>
				{spots.map((x) => {
					const missing = !!x.agent && has[x.agent as Engine] === false;
					return (
						<div key={x.dir} role="listitem" className={"skill-spot" + (missing && !x.installed ? " off" : "")} onContextMenu={(e) => menu(e, x)}>
							<div className="who">
								<b>{nameOf(x)}</b>
								<span className="mono" title={x.dir}>{short(x.dir)}</span>
							</div>
							<span className={"st" + (x.current ? " ok" : x.installed ? " stale" : "")} title={x.installed && !x.current && x.linked ? `${x.linked} → ${x.exe}` : undefined}>
								{x.current ? t("skillCurrent") : x.installed ? t("skillStale") : missing ? t("skillNoAgent") : t("skillMissing")}
							</span>
							{!x.current && <button className={x.installed ? "send" : "ghost"} disabled={busy} onClick={() => run(() => api.skillInstall(x.dir))}>{x.installed ? t("skillUpdate") : t("install")}</button>}
							<button className="more" aria-label={`${nameOf(x)} · ${t("deckMenu")}`} title={t("deckMenu")} onClick={(e) => menu(below(e.currentTarget), x)}>⋯</button>
						</div>
					);
				})}
				<div className="skill-foot">
					<button className="link" onClick={addDir} disabled={busy}>+ {t("skillAddDir")}</button>
					{todo.length > 1 && <button className="ghost" disabled={busy} onClick={() => run(async () => { for (const x of todo) await api.skillInstall(x.dir); })}>{t("skillAll").replace("{n}", String(todo.length))}</button>}
				</div>
			</div>
			<p className="note skill-note">{t("skillAutoNote")}</p>
			<Row k={t("remoteControl")}>
				<Seg value={s.remote.enabled ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => set((x) => ({ ...x, remote: { ...x.remote, enabled: !!v } }))} />
				<span className={"note" + (s.remote.enabled ? " mono" : "")}>{s.remote.enabled ? `127.0.0.1:${info.port}` : t("remoteOffNote")}</span>
			</Row>
			<div className="row" style={{ alignItems: "start" }}>
				<div className="k">{t("recentCli")}</div>
				<div className="v" style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
					{!info.recent.length && <span className="note">{t("noRecent")}</span>}
					{[...info.recent].reverse().slice(0, 12).map((r, i) => (
						<div key={i} style={{ display: "grid", gridTemplateColumns: "62px 60px 1fr auto", gap: 8, alignItems: "baseline", fontSize: 12 }} title={r.error || r.dir}>
							<span className="mono" style={{ color: "var(--faint)" }}>{r.at}</span>
							<span className="mono">{r.cmd}</span>
							<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: r.ok ? "var(--dim)" : "var(--err)" }}>{r.ok ? r.dir.split(/[\\/]/).pop() || r.dir : r.error}</span>
							<span className="mono" style={{ color: "var(--faint)" }}>{r.ms < 1000 ? `${r.ms}ms` : `${(r.ms / 1000).toFixed(1)}s`}</span>
						</div>
					))}
				</div>
			</div>
		</>
	);
}

/** 협업 — 꺼져 있으면(기본) 전처럼 대화 세션 하나 · 이름 없이 돈다. 켜면 팀원 세션과 보낸 사람 이름 */
function Collab() {
	const t = useT();
	const { s, set } = useSettings();
	return (
		<>
			<Row k={t("collabUse")}><Seg value={s.collab.on ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => {
				set((x) => ({ ...x, collab: { ...x.collab, on: !!v } }));
				// 끄면 열어 둔 같이 보기도 닫는다 — 꺼진 뒤에도 브라우저가 붙어 있으면 안 된다
				if (!v) stopHost().catch(() => {});
			}} /><span className="note" style={{ whiteSpace: "normal" }}>{t("collabUseHint")}</span></Row>
			<Row k={t("myName")}><input className="field" style={{ maxWidth: 200 }} placeholder={t("myNamePh")} value={s.me} onChange={(e) => set((x) => ({ ...x, me: e.target.value }))} /></Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("myNameNote")}</span></Row>
			{/* 공유 — 제목 줄 「공유」와 같은 것. 덱이 없어도 켤 수 있다(켜 둔 뒤 연 덱이 공유된다) */}
			<Row k={t("shareBtn")}><div className="share share-set"><SharePanel bare /></div></Row>
			<Row k=""><span className="note" style={{ whiteSpace: "normal" }}>{t("shareWhere")}</span></Row>
		</>
	);
}

function Update() {
	const t = useT();
	const { s, set } = useSettings();
	const u = useUpdate();
	const [ver, setVer] = useState("");
	useEffect(() => { getVersion().then(setVer); }, []);
	return (
		<>
			<Row k={t("autoCheck")}><Seg value={s.update.auto ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => set((x) => ({ ...x, update: { ...x.update, auto: !!v } }))} /></Row>
			<Row k={t("autoInstall")}><Seg value={s.update.install ? 1 : 0} options={[{ v: 1, label: t("remoteOn") }, { v: 0, label: t("remoteOff") }]} onChange={(v) => set((x) => ({ ...x, update: { ...x.update, install: !!v } }))} /><span className="note" style={{ whiteSpace: "normal" }}>{t("autoInstallHint")}</span></Row>
			{/* 2026.11.30 : 「버전」 줄과 「확인」 줄(이름 칸도 단추도 「확인」)을 하나로. 지금 판 옆에서 새 판을 찾는다 */}
			<Row k={t("version")}>
				<span className="mono">{ver}</span>
				<button className="ghost" onClick={() => u.run()} disabled={u.phase === "checking" || u.phase === "downloading"}>{t("check")}</button>
				{u.phase === "latest" && <span className="note ok">{t("latest")}</span>}
				{u.phase === "checking" && <span className="note">…</span>}
				{(u.phase === "available" || u.phase === "ready") && <><span className="mono">{u.version}</span><button className="send" onClick={u.install}>{t("install")}</button></>}
				{u.phase === "ready" && <span className="note">{t("updateQueued")}</span>}
				{u.phase === "downloading" && <span className="mono">{Math.round(u.progress * 100)}%</span>}
				{u.phase === "installing" && <span className="note">{t("updateInstalling")}</span>}
				{u.phase === "error" && <span className="note" style={{ color: "var(--err)", whiteSpace: "normal" }}>{u.error}</span>}
			</Row>
			{u.notes && <Row k={t("updateNotes")}><span style={{ whiteSpace: "pre-wrap" }}>{u.notes}</span></Row>}
		</>
	);
}
