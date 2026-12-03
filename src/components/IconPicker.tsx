// 폴더 아이콘 고르기 (2026.12.03). 노션의 아이콘 창처럼 이모지 격자 · 무작위 · 제거.
//   목록에 없는 이모지는 맨 위 칸에 붙여 넣는다. Windows 이모지 패널(Win + .)이 그 칸에 바로 넣고, 그 패널에 찾기가 있어 여기서 낱말 찾기를 따로 두지 않았다.
//   최근: 다른 폴더에 이미 단 아이콘. 같은 묶음의 폴더에 같은 아이콘을 다는 일이 잦다.
//   방향키로 칸을 옮기고 Enter 로 고른다 · Esc · 바깥 누르기로 닫는다.
//   이어 붙인 이모지(사람 + 노트북 같은 ZWJ 조합)는 목록에 두지 않는다. Windows 10 글꼴에 없는 조합은 두 그림으로 쪼개져 보였다.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { okIcon } from "../lib/catalog";
import { type Key, useT } from "../lib/i18n";

const GROUPS: [Key, string][] = [
	["iconWork", "📁 📂 🗂️ 🗃️ 📋 📊 📈 📉 📌 📎 📝 ✏️ 📅 🗓️ ⏰ 💼 🏢 🏛️ 🧾 💰 💡 🔍 🔒 🔑 ⚙️ 🛠️ 🧪 🎯 🚀 ✅ ⭐ 🔥"],
	["iconPeople", "👥 👤 🤝 💬 📣 📢 ✉️ 📞 🎤 🗣️ 🎓 🙋 👀 🧠 ✍️ 👋 👍 🙏 💪 🎉"],
	["iconNature", "🌱 🌿 🌳 🌲 🍀 🌸 🌻 🍁 🌊 ⛰️ 🏔️ 🌋 🌧️ ☀️ 🌙 ⚡ ❄️ 🌍 🗺️ 🧭 🏠 🏗️ 🏞️ 🚗 🚌 🚆 ✈️ 🚢"],
	["iconThings", "📦 🎨 🎬 📷 🎵 📚 📖 📰 🧩 🎁 🏆 🥇 💎 🖥️ 💻 📱 🖨️ 🧰 🧲 🔬 🔭 ☕ 🍎 🍕"],
	["iconSymbols", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 ⚠️ ❗ ❓ ⛔ ♻️ 💯 🆕"],
];
const ALL = GROUPS.flatMap(([, s]) => s.split(" "));
const COLS = 8;

/** 붙여 넣은 글에서 첫 이모지 하나. 여러 개를 붙여 넣어도 하나만 단다 */
function firstEmoji(s: string) {
	for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)) if (okIcon(segment)) return segment;
	return null;
}

export default function IconPicker(p: { at: { x: number; y: number; top?: number }; value?: string; recent: string[]; onPick: (icon: string | null) => void; onClose: () => void }) {
	const t = useT();
	const ref = useRef<HTMLDivElement>(null);
	const [pos, setPos] = useState(p.at);
	const [typed, setTyped] = useState("");
	// 화면 밖으로 나가면 안으로 들인다. 아래로 넘치면 누른 자리(top) 위로 뒤집는다. 밀어 올리기만 하면 창이 누른 폴더 줄을 덮었다
	useLayoutEffect(() => {
		const r = ref.current!.getBoundingClientRect();
		const { x, y, top } = p.at;
		const up = y + r.height > innerHeight - 8 && top != null && top - r.height - 6 >= 8;
		setPos({ x: Math.max(8, Math.min(x, innerWidth - r.width - 8)), y: up ? top! - r.height - 6 : Math.max(8, Math.min(y, innerHeight - r.height - 8)) });
	}, [p.at.x, p.at.y, p.at.top]);
	useEffect(() => {
		ref.current?.querySelector<HTMLButtonElement>(".cell.on, .cell")?.focus({ preventScroll: true });
		const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) p.onClose(); };
		const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); p.onClose(); } };
		addEventListener("pointerdown", down, true);
		addEventListener("keydown", key, true);
		return () => { removeEventListener("pointerdown", down, true); removeEventListener("keydown", key, true); };
	}, []);
	const pick = (x: string | null) => { p.onPick(x); p.onClose(); };
	const recent = p.recent.filter((x, i, a) => a.indexOf(x) === i).slice(0, COLS * 2);

	// 칸 사이 방향키. 묶음마다 줄이 새로 시작하니 칸 자리(왼쪽 · 위)로 가장 가까운 칸을 찾는다
	const arrow = (e: React.KeyboardEvent) => {
		const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
		const cur = e.target as HTMLElement;
		if (!d || !cur.classList.contains("cell")) return;
		e.preventDefault();
		const cells = [...ref.current!.querySelectorAll<HTMLButtonElement>(".cell")];
		const i = cells.indexOf(cur as HTMLButtonElement);
		if (d[0]) return cells[i + d[0]]?.focus();
		const a = cur.getBoundingClientRect();
		const next = cells
			.map((c) => ({ c, r: c.getBoundingClientRect() }))
			.filter(({ r }) => (d[1] > 0 ? r.top > a.top + 4 : r.top < a.top - 4))
			.sort((x, y) => Math.abs(x.r.top - a.top) - Math.abs(y.r.top - a.top) || Math.abs(x.r.left - a.left) - Math.abs(y.r.left - a.left))[0];
		next?.c.focus();
	};
	const cell = (x: string) => (
		<button key={x} className={"cell" + (x === p.value ? " on" : "")} onClick={() => pick(x)} aria-label={x} aria-pressed={x === p.value}>{x}</button>
	);
	const typedIcon = firstEmoji(typed);

	return (
		<div className="icon-pick" ref={ref} role="dialog" aria-label={t("iconPick")} style={{ left: pos.x, top: pos.y }} onKeyDown={arrow} onContextMenu={(e) => e.preventDefault()}>
			<div className="head">
				<input className="field" value={typed} placeholder={t("iconPaste")} aria-label={t("iconPaste")}
					onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && typedIcon) pick(typedIcon); }} />
				{typedIcon && <button className="cell" onClick={() => pick(typedIcon)} aria-label={typedIcon}>{typedIcon}</button>}
				<button className="act" onClick={() => pick(ALL[Math.floor(Math.random() * ALL.length)])}>{t("iconRandom")}</button>
				{p.value && <button className="act" onClick={() => pick(null)}>{t("iconRemove")}</button>}
			</div>
			<div className="body">
				{recent.length > 0 && <><h4>{t("iconRecent")}</h4><div className="grid">{recent.map(cell)}</div></>}
				{GROUPS.map(([k, s]) => <div key={k}><h4>{t(k)}</h4><div className="grid">{s.split(" ").map(cell)}</div></div>)}
			</div>
		</div>
	);
}
