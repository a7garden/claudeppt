// 추가 기능 화면: 리본 「추가 기능」 탭 · 설정 「추가 기능」 · 권한 승인 창 · 추가 기능이 띄우는 입력 창 · Claude 로 만들기 창.
// 꼴 · 상태는 lib/extensions.ts, 실행은 lib/extHost.ts 에 있다.
//
// 목차
//   AddinsTab      리본 탭: 가져오기 · 만들기 · 관리, 그리고 켜 둔 추가 기능마다 묶음 하나(명령마다 단추)
//   ExtSettings    설정 갈래: 설치한 것 목록 · 켜고 끄기 · 권한 · Claude 로 고치기 · 파일로 내보내기 · 폴더 · 제거
//   ExtLayer       앱 맨 위에 한 번 놓는다: 승인 창 · 입력 창 · 만들기 창
//
// 2026.12.01 : 처음 만들었다. 이름은 Office 의 「추가 기능」을 따른다 (코드 안 이름은 extension)
import { ask, open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { appCmd } from "../lib/appCmd";
import { activeExts, type AuthorRun, createWithClaude, EXT_FILE, type Ext, finishAuthoring, type FormField, hasCode, installFile, loadExtensions, type Manifest, missingGrants, removeExtension, reviseWithClaude, setEnabled, useExt, useExtDialog, useExtMaker } from "../lib/extensions";
import { runCommand } from "../lib/extHost";
import { type Key, tNow, useT } from "../lib/i18n";
import { withOld } from "../lib/legacy";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";
import { Big, type Ctx, Grp, Icon } from "./Ribbon";

const DOCS = "https://github.com/deckoparty/decko/blob/main/docs/extensions.md";
/** 명령에 그림을 주지 않았을 때: 퍼즐 조각 */
const PIECE = "M3 4.5h3a1.5 1.5 0 1 1 3 0h3v3a1.5 1.5 0 1 1 0 3v3H9a1.5 1.5 0 1 0-3 0H3v-3a1.5 1.5 0 1 0 0-3z";

const notify = (text: string, kind: "ok" | "err" = "ok") => useDeck.getState().notify(text, kind);

/** 파일을 골라 설치한다: 리본 · 설정이 함께 쓴다. 끌어 놓기는 DropZone 이 installFile 을 바로 부른다 */
export async function pickAndInstall() {
	const p = await open({ multiple: false, filters: [{ name: tNow("extFile"), extensions: withOld([EXT_FILE]) }] });
	if (typeof p === "string") await installPath(p);
}
export async function installPath(p: string) {
	try {
		if (!useExt.getState().loaded) await loadExtensions();
		const m = await installFile(p);
		if (m) notify(`${tNow("extInstalled")} · ${m.name}`);
	} catch (e) { notify(`${p.split(/[\\/]/).pop()} · ${String(e)}`, "err"); }
}

function useExtensions() {
	const items = useExt((s) => s.items);
	const st = useExt((s) => s.st);
	const loaded = useExt((s) => s.loaded);
	useEffect(() => { if (!loaded && !remote) loadExtensions().catch((e) => console.error("추가 기능", e)); }, [loaded]);
	return { items, st, loaded };
}

// ── 리본 ──

export function AddinsTab({ t }: Pick<Ctx, "t">) {
	const { items, st } = useExtensions();
	const on = activeExts(items, st);
	return (
		<>
			<Grp label={t("addins")}>
				<Big icon={<Icon d="M8 2.5v8m-3.5-3.5L8 10.5 11.5 7M3 13.5h10" />} label={t("extGet")} title={t("extGetHint")} onClick={() => void pickAndInstall()} />
				<Big icon={<Icon d="M8 3v10M3 8h10" />} label={t("extMake")} title={t("extMakeHint")} onClick={() => useExtMaker.setState({ ext: null })} />
				<Big icon={<Icon><circle cx="8" cy="8" r="2" /><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4L5 11M11 5l1.4-1.4" /></Icon>} label={t("extManage")} title={t("extManageHint")} onClick={() => appCmd("addins")} />
			</Grp>
			{on.map((x) => (
				<Grp key={x.id} label={x.manifest!.name}>
					{x.manifest!.commands.map((c) => (
						<Big key={c.id} icon={<Icon d={c.icon || PIECE} />} label={c.title} title={c.description || c.title} onClick={() => void runCommand(x, c)} />
					))}
				</Grp>
			))}
			{!on.length && <span className="rb-empty">{t("extNone")}</span>}
		</>
	);
}

// ── 설정 ──

const permLines = (m: Manifest): { k: string; text: string }[] => [
	...m.permissions.map((p) => ({ k: p, text: tNow(({ "deck.read": "extPermRead", "deck.write": "extPermWrite", claude: "extPermClaude" } as Record<string, Key>)[p]) })),
	...m.network.map((o) => ({ k: "net:" + o, text: `${tNow("extPermNet")}: ${o}` })),
];

export function ExtSettings() {
	const t = useT();
	const { items, st } = useExtensions();
	const root = useExt((s) => s.root);
	const remove = async (x: Ext) => {
		const name = x.manifest?.name ?? x.id;
		if (!(await ask(t("extRemoveAsk").replace("{name}", name), { title: t("addins"), kind: "warning" }))) return;
		try { await removeExtension(x.id); } catch (e) { notify(String(e), "err"); }
	};
	const exportFile = async (x: Ext) => {
		const p = await save({ defaultPath: `${x.id}.${EXT_FILE}`, filters: [{ name: t("extFile"), extensions: [EXT_FILE] }] });
		if (!p) return;
		try { await api.extPack(x.id, p); notify(t("extExported")); } catch (e) { notify(String(e), "err"); }
	};
	return (
		<>
			<div className="ext-acts">
				<button className="ghost" onClick={() => void pickAndInstall()} title={t("extGetHint")}>{t("extGet")}</button>
				<button className="ghost" onClick={() => useExtMaker.setState({ ext: null })} title={t("extMakeHint")}>{t("extMake")}</button>
				<button className="ghost dim" onClick={() => root && api.reveal(root)}>{t("openFolder")}</button>
				<button className="ghost dim" onClick={() => void openUrl(DOCS)}>{t("extHowTo")}</button>
			</div>
			{!items.length && <p className="ext-empty">{t("extNone")}</p>}
			<ul className="ext-list">
				{items.map((x) => {
					const m = x.manifest;
					const enabled = !!m && !st.off.includes(x.id);
					const pending = m ? missingGrants(m, st.granted[x.id]).length > 0 : false;
					return (
						<li key={x.id} className={"ext-item" + (enabled ? "" : " off")}>
							<div className="ext-head">
								<b>{m?.name ?? x.id}</b>
								{m && <span className="mono">{m.version}</span>}
								{m?.author && <span className="dim">{t("extBy")} {m.author}</span>}
								{m && <label className="ext-on"><input type="checkbox" checked={enabled} onChange={(e) => void setEnabled(x.id, e.target.checked)} />{t("extOn")}</label>}
							</div>
							{m?.description && <p>{m.description}</p>}
							{!m && <p className="err">{t("extBroken")} · {x.error}</p>}
							{m && (
								<div className="ext-meta">
									<span>{t("extCommands")}: {m.commands.map((c) => c.title).join(" · ") || "-"}</span>
									<span>{hasCode(m) ? t("extHasCode") : t("extPromptOnly")}</span>
									<span>{permLines(m).map((l) => l.text).join(" · ") || t("extPermNone")}{pending ? ` (${t("extNeedsOk")})` : ""}</span>
								</div>
							)}
							<div className="ext-row">
								{m && <button className="ghost" onClick={() => useExtMaker.setState({ ext: x })}>{t("extRevise")}</button>}
								{m && <button className="ghost" onClick={() => void exportFile(x)}>{t("extExport")}</button>}
								<button className="ghost dim" onClick={() => api.reveal(x.dir)}>{t("openFolder")}</button>
								<button className="ghost dim" onClick={() => void remove(x)}>{t("extRemove")}</button>
							</div>
						</li>
					);
				})}
			</ul>
		</>
	);
}

// ── 창 ──

export function ExtLayer() {
	const d = useExtDialog((s) => s.d);
	const maker = useExtMaker((s) => s.ext);
	if (remote) return null;
	return (
		<>
			{maker !== undefined && <Maker ext={maker} />}
			{d?.kind === "consent" && <Consent key="c" />}
			{d?.kind === "form" && <Form key={d.ext + JSON.stringify(d.spec)} />}
		</>
	);
}

function Consent() {
	const t = useT();
	const d = useExtDialog((s) => s.d);
	if (d?.kind !== "consent") return null;
	const { m, was, why, problems, note } = d;
	const close = (ok: boolean) => { useExtDialog.setState({ d: null }); d.resolve(ok); };
	const had = new Set(was ? [...was.permissions, ...was.network.map((o) => "net:" + o)] : []);
	const lines = permLines(m);
	const title = why === "install" ? t("extInstallTitle") : why === "made" ? t("extMadeTitle") : t("extUpdateTitle");
	return (
		<div className="xd-back" onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
			<div className="xd" role="dialog" aria-modal="true" aria-label={title}>
				<h3>{title}</h3>
				<div className="xd-who">
					<b>{m.name}</b> <span className="mono">{was && was.version !== m.version ? `${was.version} → ${m.version}` : m.version}</span>
					{m.author && <span className="dim"> · {t("extBy")} {m.author}</span>}
				</div>
				{m.description && <p>{m.description}</p>}
				{note && <p className="xd-note">{note}</p>}
				<b className="xd-sec">{t("extWants")}</b>
				<ul className="xd-perms">
					{lines.length ? lines.map((l) => <li key={l.k}>{l.text}{was && !had.has(l.k) && <span className="xd-new">{t("extNew")}</span>}</li>) : <li>{t("extPermNone")}</li>}
				</ul>
				{problems.length > 0 && <details className="xd-skip"><summary>{t("extIgnored")} {problems.length}</summary><ul>{problems.map((p, i) => <li key={i} className="mono">{p}</li>)}</ul></details>}
				<p className="dim">{t("extSandbox")}{why === "install" ? ` ${t("extTrust")}` : ""}</p>
				<div className="xd-acts">
					<button className="send" autoFocus onClick={() => close(true)}>{why === "install" ? t("install") : t("extAllow")}</button>
					<button onClick={() => close(false)}>{t("cancel")}</button>
				</div>
			</div>
		</div>
	);
}

function Form() {
	const t = useT();
	const d = useExtDialog((s) => s.d);
	const spec = d?.kind === "form" ? d.spec : null;
	const [v, setV] = useState<Record<string, unknown>>(() => Object.fromEntries((spec?.fields ?? []).map((f) => [f.id, f.value ?? (f.type === "checkbox" ? false : f.type === "select" ? f.options?.[0]?.value ?? "" : "")])));
	if (d?.kind !== "form" || !spec) return null;
	const close = (ok: boolean) => {
		useExtDialog.setState({ d: null });
		const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, spec.fields?.find((f) => f.id === k)?.type === "number" ? Number(x) : x]));
		d.resolve(ok ? out : null);
	};
	const field = (f: FormField, i: number) => {
		const set = (x: unknown) => setV((o) => ({ ...o, [f.id]: x }));
		const common = { id: `xf-${f.id}`, autoFocus: i === 0, placeholder: f.placeholder };
		if (f.type === "checkbox") return <label className="xd-check" key={f.id}><input type="checkbox" checked={!!v[f.id]} onChange={(e) => set(e.target.checked)} autoFocus={i === 0} />{f.label}</label>;
		return (
			<label className="xd-field" key={f.id}>
				<span>{f.label}</span>
				{f.type === "textarea" ? <textarea className="field" rows={4} {...common} value={String(v[f.id] ?? "")} onChange={(e) => set(e.target.value)} />
					: f.type === "select" ? <select className="field" {...common} value={String(v[f.id] ?? "")} onChange={(e) => set(e.target.value)}>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
					: <input className="field" type={f.type === "number" ? "number" : f.type === "color" ? "color" : "text"} {...common} value={String(v[f.id] ?? "")} onChange={(e) => set(e.target.value)} />}
			</label>
		);
	};
	return (
		<div className="xd-back" onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
			<form className="xd" role="dialog" aria-modal="true" aria-label={spec.title} onSubmit={(e) => { e.preventDefault(); close(true); }}>
				{spec.title && <h3>{spec.title}</h3>}
				{spec.message && <p className="xd-msg">{spec.message}</p>}
				{(spec.fields ?? []).map(field)}
				<div className="xd-acts">
					<button className="send" type="submit" autoFocus={!spec.fields?.length}>{spec.ok || "OK"}</button>
					<button type="button" onClick={() => close(false)}>{t("cancel")}</button>
				</div>
			</form>
		</div>
	);
}

/** 만들기 · 고치기: 바람을 적으면 Claude 가 그 추가 기능 폴더에서 일한다. 도는 동안은 닫지 않고 「멈추기」만 */
function Maker({ ext }: { ext: Ext | null }) {
	const t = useT();
	const [name, setName] = useState(ext?.manifest?.name ?? "");
	const [wish, setWish] = useState("");
	const [steps, setSteps] = useState<string[]>([]);
	const [run, setRun] = useState<AuthorRun | null>(null);
	const [fail, setFail] = useState<string | null>(null);
	const log = useRef<HTMLOListElement>(null);
	useEffect(() => { log.current?.lastElementChild?.scrollIntoView({ block: "nearest" }); }, [steps]);
	const close = () => { if (!run) useExtMaker.setState({ ext: undefined }); };
	const go = async () => {
		if (!wish.trim() || (!ext && !name.trim())) return;
		setFail(null);
		setSteps([]);
		const step = (s: string) => setSteps((x) => [...x.slice(-40), s]);
		try {
			if (!useExt.getState().loaded) await loadExtensions();
			const r = ext ? reviseWithClaude(ext, wish.trim(), step) : await createWithClaude(name.trim(), wish.trim(), step);
			setRun(r);
			const out = await r.done;
			setRun(null);
			if (!out.ok) { setFail(out.text); return; }
			const { m, problems } = await finishAuthoring(r.id, out.text);
			if (!m) { setFail(`${t("extMadeFail")}: ${problems.join(" · ")}`); return; }
			useExtMaker.setState({ ext: undefined });
			notify(`${t("extInstalled")} · ${m.name}`);
		} catch (e) {
			setRun(null);
			setFail(String(e));
		}
	};
	const title = ext ? t("extReviseTitle").replace("{name}", ext.manifest?.name ?? ext.id) : t("extMakeTitle");
	return (
		<div className="xd-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
			<div className="xd wide" role="dialog" aria-modal="true" aria-label={title}>
				<h3>{title}</h3>
				{!ext && (
					<label className="xd-field"><span>{t("extName")}</span>
						<input className="field" value={name} autoFocus placeholder={t("extNamePh")} disabled={!!run} onChange={(e) => setName(e.target.value)} />
					</label>
				)}
				<label className="xd-field"><span>{ext ? t("extReviseWish") : t("extWish")}</span>
					<textarea className="field" rows={5} value={wish} autoFocus={!!ext} placeholder={ext ? "" : t("extWishPh")} disabled={!!run} onChange={(e) => setWish(e.target.value)}
						onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) void go(); }} />
				</label>
				{(run || steps.length > 0) && (
					<div className="xd-work" aria-live="polite">
						{run && <div className="progress-line" />}
						<b>{run ? t("extWorking") : ""}</b>
						<ol ref={log} className="mono">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
					</div>
				)}
				{fail && <p className="err">{fail}</p>}
				<p className="dim">{t("extSandbox")}</p>
				<div className="xd-acts">
					{run ? <button onClick={run.stop}>{t("stop")}</button>
						: <button className="send" disabled={!wish.trim() || (!ext && !name.trim())} onClick={() => void go()}>{ext ? t("extRevise") : t("extMake")} <kbd>Ctrl+↵</kbd></button>}
					<button onClick={close} disabled={!!run}>{t("close")}</button>
				</div>
			</div>
		</div>
	);
}
