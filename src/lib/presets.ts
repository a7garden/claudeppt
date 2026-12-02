// 샘플 템플릿 — 앱에 담겨 나가는 템플릿 몇 벌. 처음 깐 사람에게 「기본」 한 벌만 있으면 어떤 모양이 되는지 고를 것이 없었다.
//
// 2026.12.02 : 세 벌을 더했다. 흔히 쓰는 발표 분위기(산뜻한 보고서 · 짙은 키노트 · 따뜻한 기획안)를
//   색 · 글자 위계 · 여백 · 모서리와 Claude 지침으로 새로 지었다. 다른 서비스의 템플릿 디자인 · 그림은 옮기지 않는다(재배포가 막혀 있다).
//   색은 바탕 위 대비를 맞췄다: 글자 14:1 이상 · 강조색 4:1 이상 (점검 audit.ts 가 낮은 대비를 걸러 낸다).
//   글꼴은 앱이 함께 쓰는 Pretendard 하나 · 굵기 400/600/700/800 만 쓴다 — PPTX 는 이 PC 에 깔린 글꼴로 나가 굵기 이름이 없으면 다른 글꼴로 바뀐다.
//
// 설정에 들어가지 않은 채로 「설정 › 템플릿」(처음 화면의 「템플릿 관리」) 갤러리에만 표지가 보인다 — 처음 화면 템플릿 줄에는 내지 않는다. 고르면 같은 id 로 설정의 템플릿 목록에 복사해 넣는다 —
//   그 뒤로는 사용자의 템플릿이라 고치고 지워도 된다. 지우면 다시 샘플 줄에 나온다. id 가 같아 두 번 들어가지 않는다.
import type { Settings, Template } from "./settings";
import { SCALE } from "./settings";

type Lang = Settings["lang"];
interface Preset extends Omit<Template, "name" | "guide"> { name: Record<Lang, string>; guide: Record<Lang, string> }

const PRESETS: Preset[] = [
	{
		id: "rec-blue-report", name: { ko: "산뜻한 파랑 보고서", en: "Clean blue report" },
		font: "Pretendard", headFont: "", ink: "#141B2D", paper: "#FFFFFF", accent: "#1F5BD8",
		palette: ["#0E3A8A", "#4C8DF6", "#7A8699"],
		scale: { display: { size: 60, weight: 700 }, title: { size: 36, weight: 700 }, subtitle: { size: 24, weight: 600 }, body: { size: 20, weight: 400 }, caption: { size: 14, weight: 400 } },
		margin: 80, radius: 6, stroke: 1, shadow: "none", icon: "line", imageStyle: "깔끔한 사무용 일러스트, 파란 계열, 흰 바탕",
		guide: {
			ko: "- 표지: 쪽 맨 위에 강조색 띠(높이 8px)를 가로로 깐다. 제목은 왼쪽 정렬 · 강조색 · 굵게, 바로 아래 한 줄 부제는 글자색. 쪽 아래쪽에는 옅은 회색 바탕 상자 하나에 기간 · 작성 부서 · 보고 일자 같은 정보를 세 칸으로 나란히 둔다.\n- 본문 쪽: 왼쪽 위에 작은 구획 번호(01 · 02, 강조색)와 슬라이드 제목. 내용은 카드를 쌓지 말고 가는 선으로 나눈 목록 · 표로 정리한다.\n- 숫자 · 결론 한 줄만 강조색으로 둔다. 그림은 적게, 표와 도표를 앞세운다.",
			en: "- Cover: an 8px accent band across the very top. Left-aligned title in the accent color, bold, with a one-line subtitle in ink right below. Near the bottom, one light grey box with three side-by-side fields (period, team, date).\n- Content slides: a small section number (01, 02 in accent) and the slide title at top left. Organise content as lists and tables divided by thin rules, not stacked cards.\n- Only numbers and the one-line takeaway use the accent. Few pictures; lead with tables and charts.",
		},
	},
	{
		id: "rec-navy-keynote", name: { ko: "짙은 남색 키노트", en: "Deep navy keynote" },
		font: "Pretendard", headFont: "", ink: "#F3F6FB", paper: "#0F1A33", accent: "#5CC8FF",
		palette: ["#7C9CFF", "#FFC15E", "#3DDC97"],
		scale: { display: { size: 72, weight: 800 }, title: { size: 44, weight: 700 }, subtitle: { size: 26, weight: 600 }, body: { size: 22, weight: 400 }, caption: { size: 15, weight: 400 } },
		margin: 96, radius: 12, stroke: 1.5, shadow: "none", icon: "line", imageStyle: "어두운 남색 배경의 입체 그래픽, 하늘색 빛",
		guide: {
			ko: "- 한 쪽에 한 메시지. 큰 제목을 왼쪽 아래 3분의 1 자리에 두고 위는 비워 둔다.\n- 제목 안 핵심 낱말 하나만 강조색으로. 부제 · 날짜는 작게, 글자색을 옅게(--muted).\n- 숫자는 표지 제목만큼 크게 쓰고 그 아래 한 줄 설명. 목록은 세 줄을 넘기지 않는다.\n- 상자 테두리 대신 옅은 남색 면(글자색 8% 섞음)으로 구역을 나눈다.",
			en: "- One message per slide. Place a large title in the lower-left third and leave the top open.\n- Only one key word in the title uses the accent. Subtitles and dates are small and muted.\n- Set numbers as large as the cover title with one line of explanation below. Lists stay within three lines.\n- Separate areas with a slightly lighter navy fill (ink mixed in at 8%) instead of box outlines.",
		},
	},
	{
		id: "rec-orange-plan", name: { ko: "따뜻한 주황 기획안", en: "Warm orange proposal" },
		font: "Pretendard", headFont: "", ink: "#1E1A17", paper: "#FFFBF6", accent: "#D9480F",
		palette: ["#F59F00", "#2B8A3E", "#5F3DC4"],
		scale: { display: { size: 58, weight: 700 }, title: { size: 38, weight: 700 }, subtitle: { size: 24, weight: 600 }, body: { size: 20, weight: 400 }, caption: { size: 14, weight: 400 } },
		margin: 80, radius: 14, stroke: 1.5, shadow: "soft", icon: "line", imageStyle: "따뜻한 주황 · 살구색 평면 그래픽, 부드러운 곡선",
		guide: {
			ko: "- 표지: 제목은 왼쪽 위, 그 아래 강조색 세로 막대(폭 4px)와 함께 일정 · 대상 같은 두세 줄. 쪽 오른쪽 절반에는 강조색과 그 옅은 단계로 겹친 큰 원 · 곡선 도형을 인라인 SVG 로 둔다(글 뒤로 넘어오지 않게).\n- 본문 쪽: 단계 · 일정은 가로 흐름(1 → 2 → 3)으로, 단계마다 번호 동그라미를 강조색으로.\n- 바탕은 미색 그대로 두고, 카드가 필요하면 흰 바탕 + 옅은 그림자.",
			en: "- Cover: title at top left, below it two or three lines (schedule, audience) beside a 4px accent bar. The right half holds large overlapping circles and curves in the accent and its tints, drawn as inline SVG (never behind the text).\n- Content slides: show steps and schedules as a horizontal flow (1 → 2 → 3) with accent number circles.\n- Keep the cream background; when cards are needed use white with a soft shadow.",
		},
	},
];

/** 지금 말의 샘플 템플릿 — 설정의 Template 꼴 그대로 */
export function presets(lang: Lang): Template[] {
	return PRESETS.map((p) => ({ ...p, scale: { ...SCALE, ...p.scale }, palette: [...p.palette], name: p.name[lang], guide: p.guide[lang] }));
}

/** 설정에 아직 들이지 않은 샘플 템플릿 */
export function freshPresets(s: Settings): Template[] {
	const have = new Set(s.templates.map((x) => x.id));
	return presets(s.lang).filter((p) => !have.has(p.id));
}
