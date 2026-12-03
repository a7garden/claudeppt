// 자료함 — 이 덱에 넣은 자료(.decko/attach/)를 모아 보이고, 골라서 이번 요청에 넣는다 (2026.12.02).
// 전에는 한 번 보낸 자료를 다시 쓰려면 파일을 또 찾아 붙여야 했고, 그때마다 첨부 폴더에 사본이 하나씩 늘었다.
// 자료 목록은 열 때마다 첨부 폴더를 읽어 짓는다(fs_list) — 따로 장부를 두지 않는다. 지난 요청들(Turn.attach)에서 보낸 횟수를 센다.
// PDF 와 그 글자만 짝(x.pdf.txt)은 한 자료로 보고, 마지막에 보낸 꼴(원본 · 글자만)로 다시 붙인다. 바꾸는 것은 첨부 칩의 「원본 · 글자만」.
//   요청칸 곁 단추   작은 목록(빨리 고르기). 「크게 보기」로 앱 안 자료함 창을 연다
//   자료함 창        폴더처럼 미리보기 칸으로 늘어놓고 고르기 · 파일 추가 · 지우기. 탐색기를 열지 않는다(사용자: 「실제 폴더가 아니라 앱 안에서」)
import { ask, open as pickFiles } from "@tauri-apps/plugin-dialog";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, deckUrl } from "../lib/api";
import { TAKE_EXT, attachName, isImage, useAttach } from "../lib/attach";
import { useT } from "../lib/i18n";
import { ATTACH_DIR, isPdfText, type Material, materialOf, materialsOf } from "../lib/materials";
import { useDeck } from "../lib/store";

const sizeOf = (b: number) => (b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`);
const extOf = (rel: string) => (/\.([a-z0-9]+)$/i.exec(attachName(rel))?.[1] || "").toUpperCase();

/** 첨부 폴더를 읽어 자료 목록을 짓는다. 열 때 · 더하고 지운 뒤 다시 읽는다 */
function useMaterials(on: boolean) {
	// 닫혀 있으면 대화를 보지 않는다. 답이 흘러오는 동안 대화가 30ms마다 바뀐다
	const turns = useDeck((s) => (on ? s.turns : null));
	const dir = useDeck((s) => s.dir);
	const [onDisk, setOnDisk] = useState<[string, number, number][] | null>(null);
	const [seq, setSeq] = useState(0);
	useEffect(() => {
		if (!on) return;
		let live = true;
		void api.list(dir, ATTACH_DIR).catch(() => []).then((f) => { if (live) setOnDisk(f); });
		return () => { live = false; };
	}, [on, dir, seq]);
	const list = useMemo(() => (onDisk && turns ? materialsOf(onDisk, turns) : null), [onDisk, turns]);
	return { list, reload: () => setSeq((n) => n + 1) };
}

/** 이번 요청에 들었나 · 넣고 빼기 — 원본이든 글자만이든 한 자료로 */
function usePick() {
	const files = useAttach((s) => s.files);
	const inNow = (x: Material) => files.some((f) => materialOf(f) === x.key);
	const toggle = (x: Material) => {
		const a = useAttach.getState();
		if (inNow(x)) for (const f of a.files.filter((f) => materialOf(f) === x.key)) a.remove(f);
		else a.addRels([x.last]);
	};
	return { inNow, toggle, count: files.length };
}

const meta = (x: Material, t: ReturnType<typeof useT>) =>
	[isPdfText(x.last) ? t("attTextOnly") : "", sizeOf(x.size), x.n ? t("matSent").replace("{n}", String(x.n)) : t("matNotSent")].filter(Boolean).join(" · ");

export function MaterialBox() {
	const t = useT();
	const [open, setOpen] = useState(false);
	const [big, setBig] = useState(false);
	const { list } = useMaterials(open);
	const { inNow, toggle } = usePick();
	const btn = useRef<HTMLButtonElement>(null);
	const pop = useRef<HTMLDivElement>(null);
	const [at, setAt] = useState<{ left: number; bottom: number }>({ left: 0, bottom: 0 });

	// 단추 위로 편다(요청칸이 창 아래쪽이라)
	useLayoutEffect(() => {
		if (!open) return;
		const r = btn.current!.getBoundingClientRect();
		setAt({ left: Math.max(8, Math.min(r.left, innerWidth - 328)), bottom: innerHeight - r.top + 6 });
	}, [open]);
	// 밖을 누르거나 Esc 면 닫는다
	useEffect(() => {
		if (!open) return;
		const down = (e: PointerEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
		const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
		addEventListener("pointerdown", down, true);
		addEventListener("keydown", key);
		return () => { removeEventListener("pointerdown", down, true); removeEventListener("keydown", key); };
	}, [open]);

	return (
		<>
			<button ref={btn} className={"scope-btn clip" + (open || big ? " on" : "")} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)} title={t("matBox")} aria-label={t("matBox")}>
				<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d="M2 5.5h12v8H2z" /><path d="M3 5.5 4.5 2.5h7l1.5 3M6 8.5h4" strokeLinecap="round" /></svg>
			</button>
			{open && (
				<div ref={pop} className="mat-box" role="dialog" aria-label={t("matBox")} style={{ left: at.left, bottom: at.bottom }}>
					<div className="mat-head">
						<b>{t("matBox")}</b>
						<button className="ghost" onClick={() => { setOpen(false); setBig(true); }}>{t("matOpen")}</button>
					</div>
					{!list ? null : list.length ? (
						<>
							<p className="mat-hint">{t("matHint")}</p>
							<ul role="listbox" aria-multiselectable="true">
								{list.map((x) => {
									const name = attachName(x.key);
									const on = inNow(x);
									return (
										<li key={x.key}>
											<button role="option" aria-selected={on} className={on ? "on" : ""} onClick={() => toggle(x)} title={name}>
												<span className="chk" aria-hidden>{on ? "✓" : ""}</span>
												<span className="nm">{name}</span>
												<span className="meta">{meta(x, t)}</span>
											</button>
										</li>
									);
								})}
							</ul>
						</>
					) : <p className="mat-hint">{t("matEmpty")}</p>}
				</div>
			)}
			{big && <MaterialWindow onClose={() => setBig(false)} />}
		</>
	);
}

/** 앱 안 자료함 창 — 폴더처럼 미리보기 칸으로. 칸을 누르면 이번 요청에 넣고 뺀다 */
function MaterialWindow({ onClose }: { onClose: () => void }) {
	const t = useT();
	const id = useDeck((s) => s.id);
	const dir = useDeck((s) => s.dir);
	const { list, reload } = useMaterials(true);
	const { inNow, toggle, count } = usePick();
	useEffect(() => {
		const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
		addEventListener("keydown", key);
		return () => removeEventListener("keydown", key);
	}, []);
	// 파일 추가 — 첨부와 같은 길(addPaths)이라 이번 요청에도 들어간다
	const add = async () => {
		const p = await pickFiles({ multiple: true, filters: [{ name: t("attachKinds"), extensions: TAKE_EXT }] });
		if (!p) return;
		await useAttach.getState().addPaths(Array.isArray(p) ? p : [p]);
		reload();
	};
	// 지우기 — PDF 면 글자만 짝도 함께. 이번 요청에 붙어 있던 것도 뗀다
	const remove = async (x: Material) => {
		if (!(await ask(t("matDeleteAsk").replace("{name}", attachName(x.key)), { title: t("matBox"), kind: "warning" }))) return;
		const a = useAttach.getState();
		for (const f of a.files.filter((f) => materialOf(f) === x.key)) a.remove(f);
		for (const rel of new Set([x.key, x.key + ".txt", x.last])) {
			const name = rel.slice(ATTACH_DIR.length + 1);
			if (rel.startsWith(ATTACH_DIR + "/")) await api.removeAttach(dir, name).catch((e) => useDeck.getState().notify(String(e), "err"));
		}
		reload();
	};
	return (
		<div className="mat-back" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
			<div className="mat-win" role="dialog" aria-modal="true" aria-label={t("matBox")}>
				<div className="mat-win-head">
					<b>{t("matBox")}</b>
					{list && <span className="mat-n">{list.length}</span>}
					<span className="grow" />
					<button className="ghost" onClick={add}>{t("matAdd")}</button>
					<button className="mat-x" onClick={onClose} aria-label={t("close")}>×</button>
				</div>
				{!list ? null : list.length ? (
					<div className="mat-grid" role="listbox" aria-multiselectable="true">
						{list.map((x) => {
							const name = attachName(x.key);
							const on = inNow(x);
							return (
								<div key={x.key} className={"mat-tile" + (on ? " on" : "")}>
									<button role="option" aria-selected={on} onClick={() => toggle(x)} title={name}>
										<span className="pv">{isImage(x.key) ? <img src={deckUrl(id, x.key)} alt="" loading="lazy" /> : <span className="ext">{extOf(x.key)}</span>}</span>
										<span className="nm">{name}</span>
										<span className="meta">{meta(x, t)}</span>
										<span className="chk" aria-hidden>{on ? "✓" : ""}</span>
									</button>
									<button className="del" onClick={() => void remove(x)} title={t("matDelete")} aria-label={`${name} ${t("matDelete")}`}>×</button>
								</div>
							);
						})}
					</div>
				) : <p className="mat-hint pad">{t("matEmpty")}</p>}
				<div className="mat-win-foot">
					<span>{count ? t("matPicked").replace("{n}", String(count)) : t("matHint")}</span>
					<button className="primary" onClick={onClose}>{t("matDone")}</button>
				</div>
			</div>
		</div>
	);
}
