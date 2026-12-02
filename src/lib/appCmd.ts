// 리본이 다른 자리의 창을 여는 길 — 「검토」 · 「디자인」 탭의 단추가 제목 줄의 점검 · 변경 기록 · 페이지 설정을, 내보내기 상자가 인쇄 창을 연다.
// 그 창의 열림 상태는 제 컴포넌트 안에 있다(TitleBar · DeckActions · App). 상태를 밖으로 꺼내 옮기는 대신 이름으로 부른다 —
// 옮기면 제목 줄 · 내보내기의 diff 가 커지고, 같은 창이 두 자리에서 따로 열리는 일이 생긴다.
/** headerFooter — 「삽입 › 머리글/바닥글 · 슬라이드 번호」 창 (Workspace 의 HeaderFooterDialog) */
/** slideMaster — 「보기 › 슬라이드 마스터」 (Workspace 의 SlideMaster) */
/** addins: 설정의 「추가 기능」 갈래 (리본 「추가 기능 › 관리」) */
/** settingsToggle — 제목 줄 설정 단추: 닫혀 있으면 열고 열려 있으면 닫는다 */
/** fontReplace — 「홈 › 편집 › 바꾸기 › 글꼴 바꾸기」 (Workspace 의 FontReplaceDialog · 2026.12.01) */
/** print — 인쇄 창 (Print.tsx). 내보내기 상자의 「인쇄」 · Ctrl+P (Workspace barKey) */
/** versionSave — 내보내기 상자를 버전 저장부터 연다 (변경 기록의 「버전 저장」 · 2026.12.02) */
export type AppCmd = "audit" | "history" | "pageSetup" | "headerFooter" | "print" | "slideMaster" | "addins" | "fontReplace" | "settingsToggle" | "versionSave";

const bus = new EventTarget();

/** 창을 연다 — 받는 쪽이 없으면(공유 프레젠테이션 창이라 설정이 없는 때 …) 아무 일도 없다 */
export const appCmd = (cmd: AppCmd) => bus.dispatchEvent(new Event(cmd));

/** 받는 쪽 — useEffect 안에서 부르고 돌려준 함수로 끊는다 */
export function onAppCmd(cmd: AppCmd, fn: () => void) {
	bus.addEventListener(cmd, fn);
	return () => bus.removeEventListener(cmd, fn);
}
