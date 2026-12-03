// 옛 이름(ClaudePPT)의 화면 저장소 칸을 옮긴다. 저장소를 읽는 다른 모듈보다 먼저 들인다 (legacy.ts)
import "./lib/legacy";
import { createRoot } from "react-dom/client";
import App from "./App";
import Crash from "./components/Crash";
import "./styles/app.css";

// 보는 사람 화면(다른 모니터의 슬라이드 쇼 창 · audience.rs) — 앱 전체(설정 읽기 · 앱 명령)를 띄우지 않고 그 화면만. 그 창에는 앱 명령 권한이 없다
if ((window as any).__DECKO_AUDIENCE__) {
	import("./components/Audience").then(({ default: Audience }) => createRoot(document.getElementById("root")!).render(<Audience />));
} else createRoot(document.getElementById("root")!).render(<Crash><App /></Crash>);

// 개발 실행에서만 — tools/cdp.mjs 로 화면을 시험할 때 상태에 닿는 길
if (import.meta.env.DEV) {
	Promise.all([import("./lib/store"), import("./lib/settings"), import("./lib/flows"), import("./lib/api")]).then(([st, se, fl, api]) => {
		(window as any).__app = { deck: st.useDeck, settings: se.useSettings, flows: fl, api: api.api };
	});
}
