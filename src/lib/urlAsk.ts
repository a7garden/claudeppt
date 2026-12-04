// 요청에 웹 주소가 있는데 「웹 찾기」가 꺼져 있으면 보내기 전에 묻는다 (2026.12.04 · 사용자).
//   웹 찾기가 꺼진 턴의 Claude 는 덱 폴더의 파일만 읽어(claude.rs) 주소를 열지 못한다. 그래도 묻지 않고 보내면 주소 글자만 보고 짐작해 만든다.
//   「켜고 보내기」는 설정 › Claude › 웹 찾기를 켠다(다음 요청부터도 켜져 있다). 「그냥 보내기」는 그대로 보낸다. 취소면 보내지 않는다(false).
//   협업 브라우저 · 공유 덱 창은 묻지 않는다: 웹 찾기는 소유자 PC 의 설정이다.
import { askIn } from "../components/AskBox";
import { tNow } from "./i18n";
import { useSettings } from "./settings";
import { remote } from "./transport";

const URL_RE = /\bhttps?:\/\/[^\s<>"']+|\bwww\.[a-z0-9-]+\.[^\s<>"']+/i;

export function hasUrl(text: string): boolean {
	return URL_RE.test(text);
}

/** 보내도 되면 true */
export async function urlOk(text: string): Promise<boolean> {
	const st = useSettings.getState();
	if (remote || st.s.claude.web || !hasUrl(text)) return true;
	const r = await askIn(tNow("urlAskTitle"), tNow("urlAsk"), [{ id: "plain", label: tNow("urlSendPlain") }, { id: "web", label: tNow("urlWebOn"), primary: true }], tNow("cancel"));
	if (r === "web") st.set((s) => ({ ...s, claude: { ...s.claude, web: true } }));
	return r !== null;
}
