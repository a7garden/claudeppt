// 시작 슬라이드 — 샘플 템플릿으로 새 덱을 만들면 표지 한 장 대신 그 발표에 맞게 배치를 잡아 둔 쪽들로 시작한다 (2026.12.03).
// 사용자: 「포트폴리오다 그러면 포트폴리오 레이아웃 · 도표 · 서비스 소개(폰 화면) 이런 게 잡혀 있어야 한다. 색감 조절은 지금처럼」.
//   색 · 글꼴 · 글자 크기는 모두 테마 변수(--ink · --paper · --accent · --c1… · --soft · --line)와 .t-* 클래스로만 쓴다 —
//   템플릿 색을 바꾸거나 「이 덱에 적용」하면 쪽이 따라 바뀐다. 그림 자리는 그림 개체 틀(data-ph="picture")이라 눌러서 그림을 넣는다.
//   배치 · 도형은 이 앱을 위해 새로 그렸다. 다른 서비스의 템플릿 디자인 · 그림은 옮기지 않는다(재배포가 막혀 있다).
//
//   starterSlides   샘플 id → 시작 쪽들({ title, html }). 샘플이 아니면 null (표지 한 장 · 지금과 같다)
//   개발자 포트폴리오   표지 · 소개 · 기술 스택 · 서비스 소개(폰 화면) · 시스템 구조 도표 · 성과 차트 · 마무리
//   디자이너 포트폴리오 표지 · 작업 목록 · 작업 상세 · 작업 과정 · 앱 화면 · 마무리
//   면접 자기소개 발표   표지 · 경력 타임라인 · 강점 셋 · 핵심 성과 · 지원 동기 · 마무리
//   모던 이력서 (A4 세로) 이력서 · 경력기술서    클래식 이력서 (A4 세로) 이력서 · 자기소개서 (2026.12.04)
import type { Settings } from "./settings";

type Lang = Settings["lang"];
export interface Starter { title: string; html: string }

const px = (x: number, y: number, w: number, h: number, extra = "") => `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}`;
const tint = (pct: number, c = "var(--accent)") => `color-mix(in srgb, ${c} ${pct}%, var(--paper))`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const slide = (inner: string, extra = "") => `<section class="slide"${extra}>\n${inner}\n</section>`;
const text = (cls: string, x: number, y: number, w: number, body: string, extra = "", tag = "div") => `\t<${tag} class="${cls}" style="${px(x, y, w, 0, "height:auto;" + extra)}">${body}</${tag}>`;
/** 그림 자리 — 그림 개체 틀. 비어 있어도 자리가 보이게 옅은 면을 깐다 */
const pic = (x: number, y: number, w: number, h: number, prompt: string, r = "var(--radius)") =>
	`\t<div data-ph="picture" data-ph-text="${esc(prompt)}" style="${px(x, y, w, h, `border-radius:${r};background:var(--soft);outline:1px dashed var(--line);outline-offset:-1px`)}"></div>`;
const rule = (x: number, y: number, w: number, h = 4, c = "var(--accent)") => `\t<div style="${px(x, y, w, h, `background:${c};border-radius:${h}px`)}"></div>`;

/** 폰 화면 — 짙은 테두리 안에 앱 화면 모형(머리 · 큰 카드 · 목록). 바꾸려면 화면 캡처 그림으로 덮는다 */
function phone(x: number, y: number, w: number, kind: 0 | 1 | 2) {
	const h = Math.round(w * 2.05), b = Math.round(w * 0.05), r = Math.round(w * 0.17);
	const iw = w - b * 2, ih = h - b * 2, p = Math.round(iw * 0.08);
	const row = (yy: number, i: number) => `<div style="${px(p, yy, iw - p * 2, 30, "display:flex;align-items:center;gap:10px")}"><span style="width:26px;height:26px;border-radius:50%;flex:none;background:var(--c${(i % 3) + 1}, var(--accent))"></span><span style="flex:1;height:8px;border-radius:4px;background:var(--line)"></span></div>`;
	const body = kind === 0
		? `<div style="${px(p, 52, iw - p * 2, 96, `border-radius:14px;background:var(--accent)`)}"><div style="${px(14, 16, 70, 8, "border-radius:4px;background:rgba(255,255,255,.75)")}"></div><div style="${px(14, 36, 110, 18, "border-radius:6px;background:#fff")}"></div></div>${[0, 1, 2, 3].map((i) => row(166 + i * 44, i)).join("")}`
		: kind === 1
			? `<div style="${px(p, 52, iw - p * 2, 120, `border-radius:14px;background:${tint(16)}`)}"></div><div style="${px(p, 186, (iw - p * 2) / 2 - 6, 70, `border-radius:12px;background:${tint(30, "var(--c1, var(--accent))")}`)}"></div><div style="${px(p + (iw - p * 2) / 2 + 6, 186, (iw - p * 2) / 2 - 6, 70, `border-radius:12px;background:${tint(30, "var(--c2, var(--accent))")}`)}"></div>${[0, 1].map((i) => row(272 + i * 44, i + 1)).join("")}`
			: `${[0, 1, 2].map((i) => `<div style="${px(p, 52 + i * 86, iw - p * 2, 74, `border-radius:12px;background:var(--paper);outline:1px solid var(--line)`)}"><div style="${px(12, 14, 46, 46, `border-radius:10px;background:${tint(35, `var(--c${i + 1}, var(--accent))`)}`)}"></div><div style="${px(70, 20, 0, 8, "width:calc(100% - 84px);border-radius:4px;background:var(--ink);opacity:.7")}"></div><div style="${px(70, 38, 0, 8, "width:calc(60% - 50px);border-radius:4px;background:var(--line)")}"></div></div>`).join("")}<div style="${px(p, ih - 62, iw - p * 2, 40, "border-radius:20px;background:var(--accent)")}"></div>`;
	return `\t<div style="${px(x, y, w, h, `border-radius:${r}px;background:var(--ink);padding:${b}px`)}"><div style="position:relative;width:${iw}px;height:${ih}px;border-radius:${r - b}px;overflow:hidden;background:${tint(4, "var(--ink)")}"><div style="${px(p, 16, iw - p * 2, 20, "display:flex;justify-content:space-between;align-items:center")}"><span style="width:44px;height:8px;border-radius:4px;background:var(--ink);opacity:.55"></span><span style="width:22px;height:22px;border-radius:50%;background:var(--line)"></span></div>${body}</div></div>`;
}

/** 막대 차트 — 값(0~1)마다 막대, 아래 이름. 색은 보조 색 차례 */
function bars(x: number, y: number, w: number, h: number, vals: number[], labels: string[], hi = -1) {
	const gap = 22, bw = (w - gap * (vals.length - 1)) / vals.length;
	const out = vals.map((v, i) => {
		const bh = Math.round((h - 34) * v);
		const c = i === hi ? "var(--accent)" : tint(45, "var(--muted)");
		return `<div style="${px(i * (bw + gap), h - 34 - bh, bw, bh, `background:${c};border-radius:min(var(--radius),6px) min(var(--radius),6px) 0 0`)}"></div><div class="t-caption" style="${px(i * (bw + gap), h - 26, bw, 24, "text-align:center")}">${labels[i]}</div>`;
	});
	return `\t<div style="${px(x, y, w, h)}"><div style="${px(0, h - 34, w, 1, "background:var(--line)")}"></div>${out.join("")}</div>`;
}

const head = (no: string, title: string, sub = "") =>
	`${text("t-caption", 80, 64, 600, no, "color:var(--accent);font-weight:700;letter-spacing:.08em")}\n${text("t-title", 80, 92, 1000, title, "", "h2")}${sub ? "\n" + text("t-body", 80, 152, 1000, sub, "color:var(--muted)") : ""}`;

function devPortfolio(L: (ko: string, en: string) => string): Starter[] {
	return [
		{
			title: L("표지", "Cover"),
			html: slide([
				text("t-subtitle", 80, 210, 640, "Backend Developer", "color:var(--accent)"),
				text("t-display", 80, 256, 660, L("홍길동 포트폴리오", "Jane Doe · Portfolio"), "", "h1"),
				text("t-body", 80, 360, 600, L("데이터를 연결해 더 나은 서비스를 만드는 백엔드 개발자입니다.", "A backend developer who connects data to build better services.")),
				rule(80, 448, 64),
				text("t-caption", 80, 610, 700, "github.com/username · velog.io/@username · name@email.com"),
				`\t<div style="${px(800, 120, 400, 480, `border-radius:calc(var(--radius) * 2);background:${tint(10)}`)}"></div>`,
				phone(905, 150, 200, 0),
			].join("\n")),
		},
		{
			title: "About Me",
			html: slide([
				pic(80, 110, 340, 420, L("프로필 사진을 넣으세요", "Add a profile photo"), "calc(var(--radius) * 2)"),
				text("t-caption", 480, 120, 600, "ABOUT ME", "color:var(--accent);font-weight:700;letter-spacing:.08em"),
				text("t-title", 480, 150, 700, L("끝까지 파고들어 문제를 푸는 개발자", "A developer who digs to the root"), "", "h2"),
				text("t-body", 480, 236, 700, L("사용자가 체감하는 속도와 안정성을 가장 중요하게 생각합니다. 측정하고, 원인을 찾고, 숫자로 확인합니다.", "I care most about the speed and stability users feel. I measure, find the cause and confirm with numbers."), "color:var(--muted)"),
				...[[L("측정 먼저", "Measure first"), L("추측 대신 지표로 병목을 찾습니다", "Find bottlenecks with metrics, not guesses")], [L("함께 일하기", "Teamwork"), L("코드 리뷰와 문서로 지식을 나눕니다", "Share knowledge through reviews and docs")], [L("끝까지 책임", "Ownership"), L("배포 뒤 운영까지 직접 챙깁니다", "Own it through deployment and operations")]]
					.map(([k, v], i) => `\t<div style="${px(480, 360 + i * 64, 700, 52, `display:flex;align-items:center;gap:18px;border-bottom:1px solid var(--line)`)}"><b style="color:var(--accent);font-size:22px;width:36px">0${i + 1}</b><b class="t-body" style="width:170px">${k}</b><span class="t-body" style="color:var(--muted)">${v}</span></div>`),
			].join("\n")),
		},
		{
			title: "Tech Stack",
			html: slide([
				head("TECH STACK", L("기술 스택", "Tech stack"), L("실제 프로젝트에서 써 본 기술만 적었습니다", "Only technologies used in real projects")),
				...[["Backend", ["Java", "Spring Boot", "JPA", "WebSocket"]], ["Database", ["PostgreSQL", "MySQL", "Redis"]], ["Infra · DevOps", ["AWS EC2", "RDS", "S3", "Nginx", "Docker"]], ["Collaboration", ["Git", "GitHub", "Notion", "Slack"]]]
					.map(([k, vs], i) => `\t<div style="${px(80, 250 + i * 98, 1120, 80, `display:flex;align-items:center;gap:28px;border-top:1px solid var(--line)`)}"><b class="t-subtitle" style="width:260px">${k}</b><div style="display:flex;flex-wrap:wrap;gap:10px">${(vs as string[]).map((v) => `<span class="t-body" style="padding:6px 16px;border-radius:999px;background:${tint(12)};color:var(--ink);font-size:18px">${v}</span>`).join("")}</div></div>`),
			].join("\n")),
		},
		{
			title: L("서비스 소개", "Service"),
			html: slide([
				text("t-caption", 80, 70, 600, "PROJECT 01", "color:var(--accent);font-weight:700;letter-spacing:.08em"),
				text("t-title", 80, 98, 560, L("서비스 이름", "Service name"), "", "h2"),
				text("t-caption", 80, 160, 560, L("2025.03 ~ 2025.08 · 4인 팀 · 백엔드 담당", "Mar to Aug 2025 · team of 4 · backend")),
				...[[L("문제", "Problem"), L("모임 일정을 정하려면 메신저로 여러 번 물어야 했습니다", "Scheduling a meetup took many rounds of messages")], [L("해결", "Solution"), L("가능한 시간을 모아 한 번에 정해 주는 서비스를 만들었습니다", "Built a service that gathers availability and picks a time at once")], [L("내 역할", "My role"), L("API 설계 · 실시간 알림 · 배포 자동화", "API design · real-time alerts · deployment automation")]]
					.map(([k, v], i) => `\t<div style="${px(80, 230 + i * 120, 540, 100, `padding:18px 22px;border-radius:var(--radius);background:var(--soft)`)}"><b class="t-body" style="color:var(--accent)">${k}</b><p class="t-body" style="margin-top:6px">${v}</p></div>`),
				`\t<div style="${px(680, 60, 540, 600, `border-radius:calc(var(--radius) * 2);background:${tint(8)}`)}"></div>`,
				phone(720, 110, 220, 1),
				phone(965, 150, 220, 2),
			].join("\n")),
		},
		{
			title: L("시스템 구조", "Architecture"),
			html: slide([
				head("ARCHITECTURE", L("시스템 구조", "System architecture"), L("요청이 지나는 길과 각 부분이 맡은 일", "How a request flows and what each part does")),
				`\t<svg style="${px(80, 240, 1120, 400)}" viewBox="0 0 1120 400"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--muted)"/></marker></defs>${[[220, 200, 330, 200], [610, 200, 720, 200], [610, 170, 720, 70], [610, 230, 720, 330]].map(([a, b, c, d]) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" style="stroke:var(--muted);stroke-width:2" marker-end="url(#ah)"/>`).join("")}</svg>`,
				...[[80, 395, 220, 90, L("사용자 앱", "Client app"), "Web · Android", false], [410, 375, 280, 130, "API Server", "Spring Boot · WebSocket", true], [800, 270, 400, 80, "PostgreSQL", L("일정 · 사용자 데이터", "Schedules · users"), false], [800, 395, 400, 90, "Redis", L("세션 · 실시간 알림 대기열", "Sessions · alert queue"), false], [800, 530, 400, 80, "AWS S3", L("프로필 사진 · 첨부", "Photos · attachments"), false]]
					.map(([x, y, w, h, k, v, on]) => `\t<div style="${px(x as number, y as number, w as number, h as number, `display:flex;flex-direction:column;justify-content:center;padding:0 22px;border-radius:var(--radius);${on ? "background:var(--accent);color:var(--paper)" : "background:var(--paper);outline:var(--stroke) solid var(--line)"}`)}"><b class="t-subtitle" style="font-size:22px">${k}</b><span class="t-caption" style="${on ? "color:inherit;opacity:.8" : ""}">${v}</span></div>`),
			].join("\n")),
		},
		{
			title: L("성과", "Results"),
			html: slide([
				head("RESULTS", L("숫자로 본 성과", "Results in numbers")),
				text("t-display", 80, 230, 420, "40%", "color:var(--accent);font-size:120px"),
				text("t-subtitle", 80, 380, 420, L("평균 응답 시간 단축", "faster average response")),
				text("t-body", 80, 430, 420, L("쿼리 개선과 캐시 도입으로 820ms 에서 490ms 로 줄였습니다.", "Query tuning and caching cut it from 820ms to 490ms."), "color:var(--muted)"),
				bars(560, 230, 640, 300, [0.95, 0.78, 0.62, 0.57], [L("도입 전", "Before"), L("쿼리 개선", "Queries"), L("캐시", "Cache"), L("지금", "Now")], 3),
				...[["1.2k", L("월 이용자", "monthly users")], ["99.9%", L("가동률", "uptime")], ["0", L("배포 중 장애", "deploy incidents")]]
					.map(([k, v], i) => `\t<div style="${px(560 + i * 220, 560, 200, 90, `padding:14px 18px;border-radius:var(--radius);background:var(--soft)`)}"><b class="t-subtitle">${k}</b><div class="t-caption">${v}</div></div>`),
			].join("\n")),
		},
		{
			title: L("마무리", "Closing"),
			html: slide([
				`\t<div style="${px(0, 0, 1280, 720, `background:var(--accent)`)}"></div>`,
				text("t-display", 80, 250, 900, L("감사합니다", "Thank you"), "color:var(--paper)", "h1"),
				text("t-body", 80, 350, 900, L("함께 일할 기회를 기다리겠습니다.", "I look forward to working with you."), "color:var(--paper);opacity:.85"),
				text("t-body", 80, 560, 1120, "name@email.com · github.com/username · velog.io/@username", "color:var(--paper)"),
			].join("\n")),
		},
	];
}

function designPortfolio(L: (ko: string, en: string) => string): Starter[] {
	return [
		{
			title: L("표지", "Cover"),
			html: slide([
				text("t-display", 64, 300, 1150, "PORTFOLIO", "font-size:150px;letter-spacing:-0.04em;line-height:1", "h1"),
				rule(68, 480, 80, 3),
				text("t-subtitle", 64, 510, 800, L("브랜드 디자이너 홍길동", "Jane Doe · Brand designer")),
				text("t-caption", 64, 560, 800, "2024 ~ 2026 · Selected works"),
			].join("\n")),
		},
		{
			title: L("작업 목록", "Works"),
			html: slide([
				text("t-caption", 64, 56, 600, "SELECTED WORKS", "color:var(--accent);font-weight:700;letter-spacing:.1em"),
				...[[L("브랜드 리뉴얼", "Brand renewal"), L("카페 브랜드 · 2025", "Café brand · 2025")], [L("앱 화면 디자인", "App UI design"), L("모임 서비스 · 2025", "Meetup service · 2025")], [L("패키지 디자인", "Packaging"), L("수제 잼 · 2024", "Craft jam · 2024")]]
					.map(([k, v], i) => [pic(64 + i * 392, 110, 368, 420, `${k} ${L("대표 그림", "cover image")}`, "0"), text("t-caption", 64 + i * 392, 548, 60, `0${i + 1}`, "color:var(--accent);font-weight:700"), text("t-subtitle", 64 + i * 392, 572, 368, k), text("t-caption", 64 + i * 392, 614, 368, v)].join("\n")),
			].join("\n")),
		},
		{
			title: L("작업 상세", "Project"),
			html: slide([
				pic(0, 0, 860, 720, L("작업 대표 그림을 크게 넣으세요", "Add the main project image"), "0"),
				text("t-caption", 910, 90, 320, "01", "color:var(--accent);font-weight:700;font-size:28px"),
				text("t-title", 910, 130, 320, L("브랜드 리뉴얼", "Brand renewal"), "", "h2"),
				...[[L("클라이언트", "Client"), L("동네 카페", "Local café")], [L("연도", "Year"), "2025"], [L("맡은 일", "Role"), L("로고 · 색 · 패키지", "Logo · color · packaging")]]
					.map(([k, v], i) => `\t<div style="${px(910, 230 + i * 50, 320, 42, "display:flex;gap:16px;border-top:1px solid var(--line);padding-top:10px")}"><span class="t-caption" style="width:90px">${k}</span><span class="t-body" style="font-size:16px">${v}</span></div>`),
				text("t-body", 910, 420, 320, L("오래된 동네 카페의 따뜻함은 살리고, 젊은 손님에게 닿도록 글자와 색을 정리했습니다.", "Kept the warmth of an old local café while making type and color speak to younger guests."), "color:var(--muted);font-size:16px"),
			].join("\n")),
		},
		{
			title: L("작업 과정", "Process"),
			html: slide([
				text("t-caption", 64, 56, 600, "PROCESS", "color:var(--accent);font-weight:700;letter-spacing:.1em"),
				text("t-title", 64, 84, 1000, L("스케치에서 완성까지", "From sketch to final"), "", "h2"),
				...[L("스케치", "Sketch"), L("시안", "Draft"), L("완성", "Final"), L("적용", "Applied")]
					.map((k, i) => [pic(64 + i * 292, 200, 268, 340, `${k} ${L("그림", "image")}`, "0"), text("t-caption", 64 + i * 292, 556, 268, `STEP 0${i + 1}`, "color:var(--accent);font-weight:700"), text("t-subtitle", 64 + i * 292, 580, 268, k)].join("\n")),
			].join("\n")),
		},
		{
			title: L("앱 화면", "App screens"),
			html: slide([
				text("t-caption", 64, 56, 600, "APP UI", "color:var(--accent);font-weight:700;letter-spacing:.1em"),
				text("t-title", 64, 84, 520, L("모임 서비스 앱 화면", "Meetup app screens"), "", "h2"),
				text("t-body", 64, 160, 480, L("한 손으로 일정을 잡을 수 있게 주요 단추를 화면 아래에 모았습니다.", "Main buttons sit at the bottom so a meetup can be set with one hand."), "color:var(--muted)"),
				`\t<div style="${px(600, 0, 680, 720, `background:var(--soft)`)}"></div>`,
				phone(640, 150, 190, 0),
				phone(850, 110, 190, 1),
				phone(1060, 150, 190, 2),
			].join("\n")),
		},
		{
			title: L("마무리", "Closing"),
			html: slide([
				text("t-display", 64, 260, 1150, "Thank you", "font-size:120px;letter-spacing:-0.04em", "h1"),
				rule(68, 420, 80, 3),
				text("t-body", 64, 450, 1100, "name@email.com · behance.net/username · instagram.com/username"),
			].join("\n")),
		},
	];
}

function interviewIntro(L: (ko: string, en: string) => string): Starter[] {
	return [
		{
			title: L("표지", "Cover"),
			html: slide([
				text("t-caption", 88, 200, 800, L("백엔드 개발 지원 · 홍길동", "Backend developer · Jane Doe"), "letter-spacing:.06em"),
				text("t-display", 88, 240, 1000, L(`문제를 <span style="color:var(--accent)">끝까지</span> 파고드는 개발자`, `A developer who digs <span style="color:var(--accent)">to the root</span>`), "", "h1"),
				text("t-body", 88, 520, 900, L("5분 자기소개", "5-minute introduction"), "color:var(--muted)"),
				`\t<div style="${px(88, 600, 1104, 1, "background:var(--line)")}"></div>`,
			].join("\n")),
		},
		{
			title: L("경력", "Career"),
			html: slide([
				head("CAREER", L("걸어온 길", "My path")),
				`\t<div style="${px(88, 380, 1010, 3, "background:var(--line)")}"></div>`,
				...[["2021", L("컴퓨터공학 전공", "B.S. Computer Science"), L("자료구조 · 데이터베이스 수석", "Top of class in data structures")], ["2023", L("부트캠프 수료", "Bootcamp"), L("팀 프로젝트 최우수상", "Best team project")], ["2024", L("스타트업 인턴", "Startup intern"), L("API 응답 40% 단축", "40% faster API")], ["2026", L("해커톤 수상", "Hackathon award"), L("AI 회의록 서비스", "AI meeting notes")]]
					.map(([y, k, v], i) => [`\t<div style="${px(88 + i * 330, 371, 20, 20, "border-radius:50%;background:var(--accent);outline:6px solid var(--paper)")}"></div>`, text("t-title", 88 + i * 330, 290, 200, y, "color:var(--accent)"), text("t-subtitle", 88 + i * 330, 420, 250, k), text("t-caption", 88 + i * 330, 462, 250, v)].join("\n")),
			].join("\n")),
		},
		{
			title: L("강점", "Strengths"),
			html: slide([
				head("STRENGTHS", L("저의 강점 세 가지", "Three strengths")),
				...[[L("끈기", "Persistence"), L("장애 원인을 사흘 동안 추적해 근본 원인을 고쳤습니다", "Traced an outage for three days and fixed the root cause")], [L("소통", "Communication"), L("기획자 · 디자이너와 매주 짧은 회의로 일정을 맞췄습니다", "Kept schedules aligned with weekly short syncs")], [L("배움", "Learning"), L("매주 공부한 것을 블로그에 기록해 100편을 넘겼습니다", "Wrote over 100 weekly study posts")]]
					.map(([k, v], i) => `\t<div style="${px(88 + i * 376, 250, 352, 360, `padding:36px 32px;border-radius:var(--radius);background:color-mix(in srgb, var(--ink) 6%, var(--paper))`)}"><b style="display:block;font-size:56px;line-height:1;color:var(--accent)">0${i + 1}</b><b class="t-title" style="display:block;margin-top:28px">${k}</b><p class="t-body" style="margin-top:14px;color:var(--muted)">${v}</p></div>`),
			].join("\n")),
		},
		{
			title: L("핵심 성과", "Key result"),
			html: slide([
				head("KEY RESULT", L("가장 자랑하고 싶은 숫자", "The number I'm proudest of")),
				text("t-display", 88, 250, 560, "40%", "font-size:180px;line-height:1;color:var(--accent)"),
				text("t-subtitle", 88, 460, 520, L("API 평균 응답 시간 단축", "faster average API response")),
				text("t-body", 88, 510, 520, L("느린 쿼리 12개를 찾아 고치고 캐시를 넣었습니다.", "Found and fixed 12 slow queries and added caching."), "color:var(--muted)"),
				bars(700, 250, 480, 340, [0.95, 0.57], [L("이전 820ms", "Before 820ms"), L("이후 490ms", "After 490ms")], 1),
			].join("\n")),
		},
		{
			title: L("지원 동기", "Why here"),
			html: slide([
				head("WHY", L("왜 이 회사인가", "Why this company")),
				text("t-subtitle", 88, 230, 1104, L("많은 사람이 매일 쓰는 서비스의 속도와 안정성을 책임지고 싶습니다.", "I want to own the speed and stability of a service many people use every day.")),
				...[[L("첫 3개월", "First 3 months"), L("서비스 구조와 운영 지표를 익힙니다", "Learn the architecture and metrics")], [L("6개월", "6 months"), L("느린 구간을 찾아 개선합니다", "Find and fix the slow paths")], [L("1년", "1 year"), L("팀의 성능 기준을 함께 만듭니다", "Help set the team's performance bar")]]
					.map(([k, v], i) => `\t<div style="${px(88 + i * 376, 380, 352, 200, `padding:28px;border-radius:var(--radius);border-top:4px solid var(--accent);background:color-mix(in srgb, var(--ink) 6%, var(--paper))`)}"><b class="t-subtitle" style="color:var(--accent)">${k}</b><p class="t-body" style="margin-top:12px">${v}</p></div>`),
			].join("\n")),
		},
		{
			title: L("마무리", "Closing"),
			html: slide([
				text("t-display", 88, 250, 1104, L("감사합니다", "Thank you"), "", "h1"),
				text("t-subtitle", 88, 360, 1104, L("질문 주시면 성실히 답하겠습니다", "Happy to take your questions"), "color:var(--accent)"),
				`\t<div style="${px(88, 560, 1104, 1, "background:var(--line)")}"></div>`,
				text("t-body", 88, 584, 1104, "name@email.com · 010-0000-0000 · github.com/username", "color:var(--muted)"),
			].join("\n")),
		},
	];
}

// ── 세로 이력서 (2026.12.04 · 사용자: 「세로 버전 이력서 같은 것도 템플릿 두 개만」) ─────────────────────────
//   A4 세로(794 × 1123 px, 96dpi)라 쪽 크기가 다르다 — 템플릿 size(presets.ts)로 새 덱의 쪽 크기가 된다.
//   모던 이력서   왼쪽 띠(사진 · 연락처 · 기술 · 자격) + 오른쪽 본문(소개 · 경력 · 프로젝트 · 학력) · 경력기술서
//   클래식 이력서  한 단 · 왼쪽 갈래 이름 칸 + 오른쪽 내용 · 자기소개서
const RW = 794, RH = 1123;
const page = (inner: string) => slide(inner);
const ul = (items: string[], extra = "") => `<ul style="margin:6px 0 0;padding-left:18px;${extra}">${items.map((x) => `<li style="margin:2px 0">${x}</li>`).join("")}</ul>`;
const chips = (items: string[]) => `<div style="display:flex;flex-wrap:wrap;gap:6px">${items.map((x) => `<span class="t-caption" style="padding:3px 9px;border-radius:999px;color:var(--ink);background:${tint(18)}">${x}</span>`).join("")}</div>`;
/** 띠 갈래 이름 — 작은 대문자 강조색 */
const label = (x: number, y: number, w: number, s: string) => text("t-caption", x, y, w, s, "font-weight:700;letter-spacing:.12em;color:var(--accent)");

function resumeModern(L: (ko: string, en: string) => string): Starter[] {
	const SX = 30, SW = 200, MX = 290, MW = RW - MX - 48;
	const entry = (y: number, when: string, what: string, role: string, items: string[]) => [
		text("t-caption", MX, y, MW, when),
		text("t-subtitle", MX, y + 18, MW, `${what} <span class="t-caption" style="font-weight:400">· ${role}</span>`),
		text("t-body", MX, y + 46, MW, ul(items)),
	].join("\n");
	const side = [
		`\t<div style="${px(0, 0, 260, RH, `background:${tint(9)}`)}"></div>`,
		pic(SX, 48, SW, 250, L("증명사진", "Photo")),
		label(SX, 330, SW, "CONTACT"),
		text("t-caption", SX, 352, SW, ["010-0000-0000", "name@email.com", "github.com/username", L("서울 마포구", "Seoul, Korea")].join("<br>"), "color:var(--ink);line-height:1.9"),
		label(SX, 480, SW, "SKILLS"),
		text("t-caption", SX, 504, SW, chips(["Java", "Spring Boot", "JPA", "MySQL", "Redis", "AWS", "Docker", "Git"])),
		label(SX, 640, SW, L("자격 · 어학", "CERTIFICATES")),
		text("t-caption", SX, 662, SW, [L("정보처리기사 · 2024", "Engineer Information Processing · 2024"), "SQLD · 2023", "TOEIC 905 · 2025"].join("<br>"), "color:var(--ink);line-height:1.9"),
		label(SX, 790, SW, L("관심 분야", "INTERESTS")),
		text("t-caption", SX, 812, SW, L("대규모 트래픽 · 성능 개선<br>개발 문화 · 기술 글쓰기", "High traffic · performance<br>Dev culture · tech writing"), "color:var(--ink);line-height:1.9"),
	];
	return [
		{
			title: L("이력서", "Resume"),
			html: page([
				...side,
				text("t-caption", MX, 52, MW, L("백엔드 개발자", "Backend developer"), "font-weight:700;letter-spacing:.08em;color:var(--accent)"),
				text("t-display", MX, 74, MW, L("홍길동", "Jane Doe"), "", "h1"),
				text("t-body", MX, 136, MW, L("사용자가 체감하는 속도를 숫자로 개선하는 개발자입니다. 느린 곳을 찾아 고치고, 고친 결과를 기록합니다.", "A developer who improves the speed users feel, in numbers. I find slow paths, fix them and write down the results."), "color:var(--muted)"),
				rule(MX, 210, MW, 2, "var(--line)"),
				text("t-title", MX, 232, MW, L("경력", "Experience"), "", "h2"),
				entry(278, "2024.03 ~ " + L("현재", "now"), L("(주)예시컴퍼니", "Example Inc."), L("백엔드 개발", "Backend developer"), [L("주문 API 평균 응답 820ms → 490ms (40% 단축)", "Order API average 820ms to 490ms (40% faster)"), L("정산 배치를 나눠 돌려 처리 시간 3시간 → 50분", "Split the settlement batch: 3 hours to 50 minutes")]),
				entry(400, "2023.07 ~ 2023.12", L("스타트업 인턴", "Startup internship"), L("서버 개발", "Server developer"), [L("회원 · 결제 API 12개 개발, 테스트 커버리지 80%", "Built 12 member and payment APIs, 80% test coverage")]),
				text("t-title", MX, 510, MW, L("프로젝트", "Projects"), "", "h2"),
				entry(556, "2026.01 ~ 2026.03 · " + L("4인", "team of 4"), L("AI 회의록 서비스", "AI meeting notes"), L("백엔드 담당", "backend lead"), [L("음성 → 요약 파이프라인 설계, 해커톤 대상", "Designed the speech-to-summary pipeline; hackathon grand prize")]),
				entry(660, "2025.06 ~ 2025.09 · " + L("3인", "team of 3"), L("동네 중고 거래 앱", "Local marketplace app"), L("API · 배포", "API and deploy"), [L("검색 쿼리 개선으로 목록 조회 2.1초 → 0.4초", "Faster search queries: list load 2.1s to 0.4s")]),
				text("t-title", MX, 772, MW, L("학력", "Education"), "", "h2"),
				entry(818, "2019.03 ~ 2023.02", L("한국대학교 컴퓨터공학과", "B.S. Computer Science, Example University"), L("학점 4.1 / 4.5", "GPA 4.1 / 4.5"), [L("자료구조 · 데이터베이스 수석", "Top of class in data structures and databases")]),
				text("t-title", MX, 920, MW, L("수상 · 활동", "Awards"), "", "h2"),
				text("t-body", MX, 962, MW, ul([L("2026 교내 해커톤 대상", "2026 campus hackathon grand prize"), L("기술 블로그 100편 연재 (월 방문 3천)", "Tech blog, 100 posts (3k monthly visits)")])),
			].join("\n")),
		},
		{
			title: L("경력기술서", "Career details"),
			html: page([
				rule(48, 48, 48, 4),
				text("t-display", 48, 68, RW - 96, L("경력기술서", "Career details"), "", "h1"),
				text("t-body", 48, 128, RW - 96, L("홍길동 · 백엔드 개발자 · name@email.com", "Jane Doe · Backend developer · name@email.com"), "color:var(--muted)"),
				...[
					[L("주문 API 성능 개선", "Order API performance"), L("(주)예시컴퍼니 · 2024.09 ~ 2024.12", "Example Inc. · 2024.09 to 2024.12"), "Spring Boot · MySQL · Redis",
						[L("문제: 주문 목록 응답이 피크 시간에 1초를 넘어 이탈이 늘었다", "Problem: order list took over 1s at peak and users dropped off"), L("해결: 느린 쿼리 12개 인덱스 · 조인 정리, 자주 읽는 값은 Redis 캐시", "Fix: tuned 12 slow queries, cached hot reads in Redis"), L("성과: 평균 820ms → 490ms, 피크 오류율 2.3% → 0.4%", "Result: average 820ms to 490ms, peak errors 2.3% to 0.4%")]],
					[L("정산 배치 재설계", "Settlement batch redesign"), L("(주)예시컴퍼니 · 2025.03 ~ 2025.06", "Example Inc. · 2025.03 to 2025.06"), "Spring Batch · AWS",
						[L("문제: 하루 정산이 3시간 걸려 아침 업무가 밀렸다", "Problem: daily settlement took 3 hours and delayed the morning"), L("해결: 판매자별로 나눠 병렬 처리, 실패한 묶음만 다시 돌리기", "Fix: partitioned by seller, parallel runs, retry failed chunks only"), L("성과: 3시간 → 50분, 재처리 수작업 0건", "Result: 3 hours to 50 minutes, zero manual reruns")]],
					[L("AI 회의록 서비스", "AI meeting notes"), L("해커톤 · 4인 · 2026.01 ~ 2026.03", "Hackathon · team of 4 · 2026.01 to 2026.03"), "FastAPI · Whisper · PostgreSQL",
						[L("역할: 음성 → 글 → 요약 파이프라인과 API 설계", "Role: designed the speech, text and summary pipeline and API"), L("성과: 1시간 회의 요약 40초, 교내 해커톤 대상", "Result: summary of a 1-hour meeting in 40s; grand prize")]],
				].map(([name, meta, stack, items], i) => {
					const y = 200 + i * 240;
					return [
						`\t<div style="${px(48, y, RW - 96, 200, `padding:22px 24px;border-radius:var(--radius);background:var(--soft)`)}"></div>`,
						text("t-title", 72, y + 20, RW - 144, `${String(i + 1).padStart(2, "0")} ${name as string}`, "", "h2"),
						text("t-caption", 72, y + 56, RW - 144, `${meta as string} · <span style="color:var(--accent);font-weight:700">${stack as string}</span>`),
						text("t-body", 72, y + 84, RW - 144, ul(items as string[], "padding-left:20px")),
					].join("\n");
				}),
			].join("\n")),
		},
	];
}

function resumeClassic(L: (ko: string, en: string) => string): Starter[] {
	const LX = 56, LW = 120, CX = 196, CW = RW - CX - 56;
	const row = (y: number, name: string, body: string, line = true) => [
		line ? `\t<div style="${px(LX, y - 18, RW - 112, 1, "background:var(--line)")}"></div>` : "",
		text("t-subtitle", LX, y, LW, name, "color:var(--accent)", "h2"),
		text("t-body", CX, y, CW, body),
	].filter(Boolean).join("\n");
	const item = (when: string, what: string, note = "") => `<div style="display:flex;gap:14px;margin-bottom:8px"><span class="t-caption" style="flex:none;width:118px;padding-top:2px">${when}</span><span><b style="font-weight:600">${what}</b>${note ? `<br><span class="t-caption">${note}</span>` : ""}</span></div>`;
	return [
		{
			title: L("이력서", "Resume"),
			html: page([
				text("t-display", LX, 60, 520, L("홍길동", "Jane Doe"), "", "h1"),
				text("t-subtitle", LX, 122, 520, L("서비스 기획자 지원", "Applying for service planner"), "color:var(--accent)"),
				text("t-caption", LX, 160, 520, ["010-0000-0000", "name@email.com", L("서울 마포구", "Seoul, Korea"), L("1998.05.12", "May 12, 1998")].join(" · "), "color:var(--ink)"),
				pic(RW - 56 - 120, 56, 120, 150, L("증명사진", "Photo"), "0"),
				rule(LX, 236, RW - 112, 3),
				row(270, L("학력", "Education"), [item("2017.03 ~ 2021.02", L("한국대학교 경영학과 졸업", "B.A. Business, Example University"), L("학점 3.9 / 4.5 · 복수전공 통계학", "GPA 3.9 / 4.5 · double major in statistics")), item("2014.03 ~ 2017.02", L("한국고등학교 졸업", "Example High School"))].join(""), false),
				row(398, L("경력", "Experience"), [item("2023.01 ~ " + L("현재", "now"), L("(주)예시컴퍼니 · 서비스기획팀 · 매니저", "Example Inc. · Service planning · Manager"), L("회원가입 흐름 개편으로 가입 완료율 18% 상승", "Redesigned sign-up flow: completion up 18%")), item("2021.03 ~ 2022.12", L("(주)샘플랩 · 운영팀 · 사원", "Sample Lab · Operations · Associate"), L("고객 문의 분류 체계를 만들어 응답 시간 절반으로", "Built an inquiry taxonomy: response time halved"))].join("")),
				row(560, L("기술", "Skills"), [item(L("기획", "Planning"), "Figma · Notion · Jira"), item(L("데이터", "Data"), "SQL · Google Analytics · Excel"), item(L("협업", "Collaboration"), L("요구사항 정의 · 화면 설계서 · QA", "Requirements · wireframes · QA"))].join("")),
				row(700, L("자격 · 어학", "Certificates"), [item("2024.06", L("SQLD (SQL 개발자)", "SQLD (SQL Developer)")), item("2023.11", "TOEIC 920"), item("2022.08", L("컴퓨터활용능력 1급", "Computer Specialist, Level 1"))].join("")),
				row(840, L("수상 · 활동", "Awards"), [item("2020.11", L("교내 창업 경진대회 최우수상", "Campus startup competition, 1st prize")), item("2019.03 ~ 2020.02", L("UX 연구 동아리 회장", "President, UX research club"))].join("")),
				`\t<div style="${px(LX, RH - 92, RW - 112, 1, "background:var(--line)")}"></div>`,
				text("t-caption", LX, RH - 76, RW - 112, L("위 내용은 사실과 다름이 없습니다.　　2026년 12월 4일　　지원자 홍길동", "I certify the above is true.　　December 4, 2026　　Jane Doe"), "text-align:right"),
			].join("\n")),
		},
		{
			title: L("자기소개서", "Cover letter"),
			html: page([
				text("t-display", LX, 60, RW - 112, L("자기소개서", "Cover letter"), "", "h1"),
				text("t-caption", LX, 122, RW - 112, L("홍길동 · 서비스 기획자 지원", "Jane Doe · Applying for service planner"), "color:var(--ink)"),
				rule(LX, 156, RW - 112, 3),
				...[
					[L("성장 과정", "Background"), L("문제를 숫자로 확인하는 습관은 통계학 복수전공에서 시작됐습니다. 동아리에서 설문 300건을 직접 분석해 행사 만족도를 20점 올린 경험이 지금 일하는 방식이 됐습니다.", "My habit of checking problems in numbers began with my statistics major. Analysing 300 survey answers for my club and raising event satisfaction by 20 points shaped how I work today.")],
					[L("지원 동기", "Why this company"), L("매일 쓰는 서비스에서 작은 불편을 줄이는 일이 가장 큰 보람이었습니다. 사용자 수가 많은 귀사에서 같은 1%의 개선이 더 많은 사람에게 닿는다고 생각해 지원했습니다.", "Removing small frictions in everyday services is what I find most rewarding. At a company with as many users as yours, the same 1% improvement reaches far more people.")],
					[L("성격의 장단점", "Strengths and weaknesses"), L("장점은 끝까지 확인하는 꼼꼼함입니다. 다만 완벽을 기다리다 늦어진 적이 있어, 지금은 마감 이틀 전 초안을 먼저 나누는 규칙을 지킵니다.", "My strength is thoroughness. I have been late waiting for perfection, so I now share a draft two days before every deadline.")],
					[L("입사 후 포부", "Goals"), L("첫해에는 핵심 흐름의 데이터를 익혀 이탈 구간을 찾고, 3년 안에 실험으로 검증하는 기획 문화를 팀에 뿌리내리고 싶습니다.", "In my first year I want to learn the data behind the core flows and find where users drop off; within three years, help the team plan through experiments.")],
				].map(([k, v], i) => {
					const y = 196 + i * 222;
					return [
						text("t-title", LX, y, RW - 112, `<span style="color:var(--accent)">${i + 1}.</span> ${k}`, "", "h2"),
						text("t-body", LX, y + 44, RW - 112, v, "line-height:1.8"),
					].join("\n");
				}),
			].join("\n")),
		},
	];
}

// ── 크기별 샘플 (2026.12.04) ── 카드뉴스 1:1 · 4:5 와 세로 발표 9:16. 쪽 크기가 달라 자리를 크기 · 여백으로 셈한다.
// 카드뉴스는 한 장에 한 메시지: 표지 · 핵심 숫자 · 요점 셋 · 마무리. 넘겨 보는 매체라 표지 아래에 「넘겨 보기」 안내를 둔다.

/** 카드뉴스: W×H 쪽, 여백 M */
const cardNews = (W: number, H: number, M: number) => (L: (ko: string, en: string) => string): Starter[] => {
	const w = W - M * 2;
	const foot = (label: string) => text("t-caption", M, H - M - 30, w, label, "color:var(--muted);display:flex;justify-content:space-between");
	return [
		{
			title: L("표지", "Cover"),
			html: slide([
				rule(M, M, 72, 8),
				text("t-subtitle", M, M + 40, w, L("생활 안전 정보", "Everyday safety"), "color:var(--accent)"),
				text("t-display", M, Math.round(H * 0.34), w, L("겨울철 산불,<br>이것만 지키면 됩니다", "Winter wildfires:<br>five rules to keep"), "", "h1"),
				foot(L("<span>@계정 이름</span><span>넘겨 보기 →</span>", "<span>@account</span><span>Swipe →</span>")),
			].join("\n")),
		},
		{
			title: L("핵심 숫자", "Key number"),
			html: slide([
				text("t-subtitle", M, M, w, L("지난해 겨울", "Last winter"), "color:var(--muted)"),
				text("t-display", M, Math.round(H * 0.3), w, "68%", `color:var(--accent);font-size:calc(var(--fs-display) * 2.2);line-height:1`, "h1"),
				text("t-title", M, Math.round(H * 0.3) + Math.round(W * 0.26), w, L("산불 원인의 68%가<br>사람의 부주의였습니다", "68% of wildfires were<br>caused by carelessness")),
				foot(L("<span>출처: 기관 이름 · 연도</span><span>2 / 4</span>", "<span>Source: agency · year</span><span>2 / 4</span>")),
			].join("\n")),
		},
		{
			title: L("요점", "Points"),
			html: slide([
				text("t-title", M, M, w, L("이것만 기억하세요", "Remember these"), "", "h2"),
				...[L("산에 오를 때 라이터 · 성냥을 가져가지 않습니다", "Leave lighters and matches at home"), L("논 · 밭두렁에서 쓰레기를 태우지 않습니다", "Do not burn waste near fields"), L("연기를 보면 바로 119 에 알립니다", "Call 119 the moment you see smoke")].map((p, i) => {
					const y = M + Math.round(H * 0.2) + i * Math.round((H - M * 2 - H * 0.2) / 3.2);
					return `\t<div style="${px(M, y, w, Math.round(H * 0.17), `border-radius:var(--radius);background:${tint(10)};display:flex;align-items:center;gap:${Math.round(W * 0.03)}px;padding:0 ${Math.round(W * 0.04)}px`)}"><b class="t-title" style="color:var(--accent);flex:none">${i + 1}</b><span class="t-body">${p}</span></div>`;
				}),
				foot(L("<span>@계정 이름</span><span>3 / 4</span>", "<span>@account</span><span>3 / 4</span>")),
			].join("\n")),
		},
		{
			title: L("마무리", "Closing"),
			html: slide([
				text("t-display", M, Math.round(H * 0.32), w, L("작은 불씨도<br>크게 번집니다", "A small spark<br>spreads fast"), "", "h1"),
				text("t-subtitle", M, Math.round(H * 0.32) + Math.round(W * 0.28), w, L("저장해 두고 가족과 나눠 보세요", "Save it and share with your family"), "color:var(--accent)"),
				foot(L("<span>@계정 이름 · 산림 재해 신고 119</span><span>4 / 4</span>", "<span>@account · report fires to 119</span><span>4 / 4</span>")),
			].join("\n")),
		},
	];
};

/** 세로 발표 (9:16): 휴대폰 화면 · 세로 모니터로 보는 발표. 위에서 아래로 읽는다 */
function storyDeck(L: (ko: string, en: string) => string): Starter[] {
	const W = 720, H = 1280, M = 56, w = W - M * 2;
	return [
		{
			title: L("표지", "Cover"),
			html: slide([
				text("t-caption", M, M, w, "2027 · Q1", "color:var(--muted);letter-spacing:.08em"),
				rule(M, 420, 56, 6),
				text("t-display", M, 452, w, L("새 서비스<br>출시 계획", "New service<br>launch plan"), "", "h1"),
				text("t-body", M, 640, w, L("세 가지만 보면 됩니다", "Three things to know"), "color:var(--muted)"),
				pic(M, 760, w, H - 760 - M, L("서비스 화면 · 대표 사진", "Service screen or key photo")),
			].join("\n")),
		},
		{
			title: L("요점 셋", "Three points"),
			html: slide([
				text("t-title", M, M, w, L("왜 지금인가", "Why now"), "", "h2"),
				...[["01", L("이용자 40% 가 휴대폰으로 들어옵니다", "40% of users arrive on phones")], ["02", L("경쟁 서비스는 아직 세로 화면이 없습니다", "Competitors lack a mobile layout")], ["03", L("석 달이면 첫 판을 낼 수 있습니다", "A first version ships in three months")]].map(([n, p], i) =>
					`${text("t-display", M, 200 + i * 340, w, n, "color:var(--accent);line-height:1")}\n${text("t-subtitle", M, 290 + i * 340, w, p)}`),
			].join("\n")),
		},
		{
			title: L("핵심 숫자", "Key number"),
			html: slide([
				text("t-subtitle", M, M, w, L("목표", "Goal"), "color:var(--muted)"),
				text("t-display", M, 420, w, "120만", "color:var(--accent);font-size:calc(var(--fs-display) * 2);line-height:1", "h1"),
				text("t-title", M, 580, w, L("첫해 월간 이용자", "Monthly users in year one")),
				bars(M, 820, w, 320, [0.35, 0.55, 0.8, 1], ["1Q", "2Q", "3Q", "4Q"], 3),
			].join("\n")),
		},
		{
			title: L("마무리", "Closing"),
			html: slide([
				text("t-display", M, 480, w, L("함께<br>만들어 주세요", "Build it<br>with us"), "", "h1"),
				`\t<div style="${px(M, 760, w, 1, "background:var(--line)")}"></div>`,
				text("t-body", M, 790, w, L("담당 · 이름 · name@email.com", "Contact · name@email.com"), "color:var(--muted)"),
			].join("\n")),
		},
	];
}

const STARTERS: Record<string, (L: (ko: string, en: string) => string) => Starter[]> = {
	"rec-dev-portfolio": devPortfolio,
	"rec-design-portfolio": designPortfolio,
	"rec-interview-intro": interviewIntro,
	"rec-resume-modern": resumeModern,
	"rec-resume-classic": resumeClassic,
	"rec-card-square": cardNews(1080, 1080, 96),
	"rec-card-45": cardNews(1080, 1350, 96),
	"rec-story-916": storyDeck,
};

/** 샘플 템플릿의 시작 쪽들 — 없으면 null */
export function starterSlides(id: string, lang: Lang): Starter[] | null {
	const f = STARTERS[id];
	return f ? f((ko, en) => (lang === "ko" ? ko : en)) : null;
}
