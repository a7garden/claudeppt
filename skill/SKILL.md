---
name: claudeppt
description: ClaudePPT 앱의 프레젠테이션(HTML 슬라이드 → 편집 가능한 PPTX)을 앱 밖 에이전트(Claude Code · Codex CLI · Gemini CLI)에서 만들고 수정한다. 프레젠테이션 목록 · 새 프레젠테이션 · PPTX 가져오기 · 슬라이드 HTML 수정 · 슬라이드 추가 · 삭제 · 옮기기 · 사용자가 앱에서 꽂은 핀 의견대로 수정 · 슬라이드 이미지로 확인 · PPTX 로 나갈 모양 점검 · 변경(#n) 남기기와 복원 · PPTX 내보내기 · 버전(v<k>) 남기기를 CLI 로 한다. 「ClaudePPT」 「발표 자료 만들어」 「슬라이드 고쳐」 「핀대로 고쳐」 「프레젠테이션」 「덱」 「PPTX 로 내보내」 요청, 또는 /claudeppt 로 부른다.
---

# ClaudePPT: 앱 밖에서 프레젠테이션 다루기

ClaudePPT 는 프레젠테이션을 **HTML 파일 폴더**로 짓고, 다 되면 편집 가능한 PPTX 로 내보내는 데스크톱 앱이다.
앱 안에 Claude 대화칸이 있지만, 이 스킬에서는 **너(이 에이전트)가 직접** 프레젠테이션 파일을 수정하고 CLI 로 앱을 부린다.
앱이 켜져 있으면 수정한 파일이 앱 화면에 바로 다시 그려진다. 사용자는 앱으로 보고, 너는 파일을 수정한다.

## 사용자에게 쓰는 말

앱 화면과 같은 말로 알린다. CLI 이름 · JSON 칸 · 파일 이름에는 옛 이름(`deck` · `release` · `r<k>`)이 남아 있지만 사용자에게는 아래 말을 쓴다.

| 말 | 뜻 | 사용자에게 |
| - | - | - |
| 변경 #n | `commit` · `restore` 한 번이 변경 하나다 (git 커밋 하나, `n` 은 커밋 수) | 「변경 #12 로 남겼습니다」 · 「변경 #8 로 복원했습니다」 |
| 버전 v<k> | `release` 로 지금 변경에 이름을 붙여 남긴 것. git 태그에는 `r<k>` 로 적힌다. 파일은 만들지 않는다 (`--pptx` 를 주면 PPTX 도 남긴다) | 「버전 v3 을 만들었습니다」 |
| 복원 | 지난 변경 때의 내용으로 돌아가 그것을 새 변경으로 남기는 일 (`restore`). 이력은 지워지지 않는다 | 「변경 #5 때로 복원했습니다 (새 변경 #13)」 |
| 프레젠테이션 · 슬라이드 | CLI 의 `deck` · `slides` | 「3번 슬라이드」 |

- **변경과 버전을 섞지 않는다.** 커밋을 「버전」 · 「v12」로, 버전을 「변경」으로 부르지 않는다. `restore v3` 의 `v3` 은 옛 꼴의 변경 번호(#3)이지 버전 v3 이 아니다.
- 「실행 취소」(Ctrl+Z)는 앱 안 편집을 되돌리는 것이다. CLI 로 한 일을 되돌리는 것은 「복원」이다.

## CLI

```bash
CPPT=~/.claude/skills/claudeppt/cppt     # 앱 실행 파일을 찾아 부르는 꾸러미
$CPPT help
```

출력은 늘 JSON 하나다: `{"ok":true,"data":…,"deck":"<쓴 프레젠테이션 폴더>"}` 또는 `{"ok":false,"error":"…"}` (종료 코드 1). 슬라이드 번호는 1부터 센다 (deck.json 의 slides 순서).

**프레젠테이션은 명령마다 `--deck "<프레젠테이션 폴더 절대경로>"` 로 정한다.** 폴더 대신 저장 폴더 안 폴더 이름 · 프레젠테이션 제목도 받는다.
`cd` 에 기대지 않는다. Claude Code 의 Bash 같은 에이전트 셸은 작업 폴더 밖으로 간 `cd` 를 다음 호출에서 되돌리고, 그러면 `--deck` 없는 명령은 **앱에 열린 다른 프레젠테이션**을 쓴다.
프레젠테이션을 바꾸는 명령(`commit` · `restore` · `add` · `remove` · `move` · `gen` · `release` · `pins --done`)은 `--deck` 이 없으면 앱에 열린 프레젠테이션으로 넘겨짚지 않고 거절한다. 출력의 `deck` 으로 어느 프레젠테이션을 썼는지 늘 확인한다.

| 명령 | 하는 일 | 앱 |
| - | - | - |
| `status [--wait]` | 앱이 켜졌는지 · 열린 프레젠테이션 · 지금 슬라이드 · **앱 안 Claude 가 일하는 중인지(`running`)**. `--wait` 는 끝날 때까지 기다린다 (기본 600초 · `--timeout <초>`) | 켜져 있을 때만 |
| `list` | 저장 폴더의 프레젠테이션 (최근 수정한 순) | 필요 없음 |
| `info` | 목차(슬라이드 번호 · id · 파일 · 제목) · 지금 변경(`version` 칸, 번호는 `version.n`) · 버전 목록(`releases`) · **남은 핀 수(`pins`)**. `version` 칸은 이름과 달리 버전이 아니라 마지막 변경이다 | 필요 없음 |
| `log [-n 20]` | 변경 기록 (항목마다 `n` 이 변경 번호 #n) | 필요 없음 |
| `commit -m "<한 줄>"` | 바뀐 파일을 변경 하나로 남긴다. 출력의 `n` 이 새 변경 번호 (바뀐 것이 없으면 `unchanged`) | 필요 없음 |
| `restore <v3 \| 3 \| 커밋>` | 그 변경 때로 복원해 새 변경으로 남긴다 (이력은 지우지 않는다). `v3` · `3` 은 변경 #3 이다 | 필요 없음 |
| `add [--at <n>] [--title <제목>] [--copy <k>]` | 빈 슬라이드(또는 k번 슬라이드의 복제)를 n번째 자리에 추가한다 (기본 맨 끝). 새 파일의 `path` 를 돌려준다 | 필요 없음 |
| `remove <n>` | n번 슬라이드를 목차에서 제거한다 (파일은 남는다) | 필요 없음 |
| `move <n> --to <m>` | n번 슬라이드를 m번째 자리로 옮긴다 | 필요 없음 |
| `pack <out.cppt>` · `unpack <file.cppt>` | 폴더째 ClaudePPT 파일(.cppt) 하나로 만들기 · 그 파일 풀기 (변경 기록 포함) | 필요 없음 |
| `new <제목> [--template <이름>] [--no-open]` | 저장 폴더에 새 프레젠테이션 (표지 한 장). `dir` 과 템플릿의 스타일 규칙 `style` 을 돌려준다 | 띄운다 |
| `import <file.pptx> [--no-open]` | PPTX 를 가져와 새 프레젠테이션으로 | 띄운다 |
| `style` | **이 프레젠테이션이 따를 스타일 규칙과 그림 규칙**. 앱 안 Claude 가 받는 것과 같은 글. 가져온 프레젠테이션이면 「원본 모양 유지」 | 띄운다 |
| `pins [--slides 1,3] [--no-marks]` | 사용자가 앱에서 슬라이드에 꽂은 **핀 의견**: 번호 `n` · 슬라이드 · 좌표 · 가리킨 요소 · 그어 놓은 표시. `text` 는 읽기 좋은 한 덩이, `marks` 는 표시를 빨갛게 그려 넣은 슬라이드 이미지 PNG 경로 | 띄운다 |
| `pins --done <1,3 \| all>` | 다 반영한 핀을 지운다 (`n` 은 `pins` 가 준 번호) | 띄운다 |
| `gen` | `<img data-gen="…">` 그림 자리를 앱 설정의 그림 생성 방식으로 채운다 (`filled` · `errors`) | 띄운다 |
| `open [--slide 3]` | 프레젠테이션을 앱 화면에 열고 그 슬라이드로 간다 | 띄운다 |
| `shot [--slides 1,3-5] [--scale 1] [--out <폴더>] [--frames 1 --every 500]` | 슬라이드를 브라우저가 그린 그대로 PNG 로 (기본 `.claudeppt/shots/<n>.png`). `--frames` 는 움직임 확인용으로 같은 쪽을 `--every` ms 마다 여러 장(`<n>-<k>.png`) | 띄운다 |
| `inspect [--slides …]` | PPTX 로 나갈 때 그림으로 굳는 것(`baked`, 라이브 요소는 `live`) · CSS 움직임(`motion`) · 슬라이드 밖으로 넘친 것(`overflow`) | 띄운다 |
| `export <out.pptx \| out.pdf \| out.html> [--exact]` | 확장자대로 내보낸다. `.html` 은 브라우저로 여는 한 파일(움직임 · 라이브 요소가 그대로 돈다). `.pptx` · `.pdf` 에서는 라이브 요소 · CSS 움직임이 그 순간의 멈춘 그림이 된다(출력의 `still`). `--exact` 는 PPTX 모양 그대로(그림 + 투명 글상자, 편집 불가) | 띄운다 |
| `audit` | 규칙 점검: 슬라이드마다 서식(템플릿에 없는 글꼴 · 색 · 크기 · 모서리) · 배치(여백 · 넘침 · 제목 위치) · 표현(긴 줄표 · 이모지 · 상투적 표현 · 그라데이션 · 똑같은 카드 …)에 걸린 곳을 찾는다 · `prompt` 는 수정할 목록 글(프레젠테이션의 추가 지시 `.claudeppt/audit/note.md` 포함) · `guide` 는 규칙이 못 보는 것(메시지 · 흐름 · 숫자 · 글 · 보이는 위계 · 도표)을 볼 Claude 검토 지침 | 띄운다 |
| `check` | PPTX 를 PowerPoint 로 그려 웹과 픽셀로 견준다 (PowerPoint 필요) · 슬라이드마다 차이 % 와 web/ppt/diff 그림 경로 · 그림으로 굳은 요소(`locked`)와 그 넓이 %(`stiff`) | 띄운다 |
| `release [--name …] [--notes …] [--pptx]` | 버전 v<k> 를 남긴다: git 태그 `r<k>` 와 `releases/releases.json` 기록. `--pptx` 를 주면 `releases/r<k>-v<n>.pptx` 도 만든다. 출력의 `tag` 가 `r3` 이면 버전 v3, `n` 은 그 버전이 담은 변경 번호 (`--notes` 는 화면의 「설명」) | 띄운다 |

「띄운다」 명령은 앱이 꺼져 있으면 앱을 띄우고 준비될 때까지 기다린다 (처음 몇 초). 프레젠테이션을 다루는 명령으로 띄웠으면 그 프레젠테이션을 화면에 연다.
프레젠테이션을 쓴 명령은 켜진 앱에 「앱 밖에서 이 프레젠테이션을 다루는 중」이라고 알린다. 앱은 그 뒤 5분 동안 그 프레젠테이션에서 앱 안 Claude 에게 보내기 전에 사용자에게 한 번 묻는다.

## 작업 순서

1. **프레젠테이션을 정한다**: `list` 로 찾거나 `new "<제목>"` · `import <pptx>`. 돌려받은 `dir` 을 이후 모든 명령의 `--deck` 에 쓴다.
2. **`status` 로 `running` 을 본다.** `true` 이고 같은 프레젠테이션이면 앱 안 Claude 가 같은 파일을 수정하는 중이다. 사용자에게 알리고 `status --wait` 로 끝날 때까지 기다린다.
3. **`style` 로 이 프레젠테이션의 스타일 규칙을 받아 모든 슬라이드에 지킨다.** `info` 로 목차를 보고, 필요한 `slides/*.html` · `theme.css` · `deck.json` 을 읽는다. 가져온 프레젠테이션이면 `source/pages/<n>.png`(원본 슬라이드 이미지)도 본다.
4. **`info` 의 `pins` 가 0 이 아니면 `pins` 로 읽는다.** 사용자가 「핀대로 고쳐」 「표시한 데 고쳐」라고 하면 이것이 요청이다.
   `marks` 그림을 Read 로 먼저 본다. 좌표 글만으로는 어디를 가리키는지 잘못 알아듣기 쉽다. 그다음 핀마다 수정한다.
5. 파일을 수정한다 (아래 「파일 꼴」 「PPTX 로 잘 나가게」). 슬라이드를 추가 · 삭제하고 옮기는 것은 `add` · `remove` · `move` 로 한다.
6. **눈으로 확인한다**: `shot --slides <수정한 슬라이드>` 뒤 PNG 를 Read 로 본다. 글이 넘치거나 겹치면 다시 수정한다.
   사용자가 앱으로 보고 있으면 `open --slide <n>` 으로 수정한 슬라이드를 띄워 준다.
7. **PPTX 모양을 점검한다**: `inspect --slides <수정한 슬라이드>`. `overflow` 는 수정한다. `baked` 의 `whole` 이 `img` · `svg` 가 아니면(변형 · 필터 등으로 통째 그림이 됨) 편집 가능하게 바꿀 수 있는지 본다.
8. 그림 자리(`data-gen`)를 넣었으면 `gen` 으로 채우고 다시 `shot` 으로 본다.
9. **요청 하나를 마치면 `commit -m "<무엇을 했는지 한 줄>"`** (예: `"슬라이드 3 표 정리"`). 앱의 변경 기록에 변경 하나로 남는다. 출력의 `n` 이 그 번호이니 사용자에게는 「변경 #12 로 남겼습니다」처럼 알린다. 변경은 앞으로만 쌓이니 자주 남겨도 된다.
   핀을 처리했으면 `pins --done <반영한 번호>` 로 지운다. 남겨 두면 사용자가 앱 안 Claude 에게 보낼 때 같은 핀이 다시 간다.
10. 사용자가 원하면 `export <경로>.pptx` 또는 `release`. 파일로 내는 일은 `export`, 지금 상태에 이름을 붙여 남기는 일은 `release` 다 (앱의 「버전 저장」과 같다). 출력의 `tag` 가 `r3` 이면 「버전 v3 을 만들었습니다」라고 알린다. 사용자가 「버전」 「릴리즈」 「확정」을 말할 때만 부르고, 그냥 저장하는 데는 `commit` 을 쓴다.

## 파일 꼴 (claudeppt/1)

```
<프레젠테이션 폴더>/
  deck.json          제목 · 크기 · 슬라이드 순서 ("slides" 배열이 슬라이드 순서의 유일한 정본)
  theme.css          모든 슬라이드가 함께 쓰는 서식: 템플릿 구획(/* @template start */ ~ /* @template end */: 변수 --ink --paper --accent --c1… --muted --line --soft --radius --stroke --margin --font --font-head 와 글자 위계 .t-display .t-title .t-subtitle .t-body .t-caption)과 .slide 틀. 템플릿 구획은 앱이 다시 쓰므로 수정하지 않는다
  slides/<id>.html   슬라이드 한 장에 한 파일. ../theme.css 를 잇고 <section class="slide"> 하나 (기본 1280×720px)
  assets/            그림 · 글꼴. 슬라이드에서는 "../assets/<이름>"
  live/              라이브 요소: 스크립트가 도는 웹 문서 하나에 한 파일. 슬라이드에서는 <iframe src="../live/<이름>.html">
  source/            가져온 원본: original.pptx · pages/<n>.png
  releases/          버전 기록 releases.json (· --pptx 로 만든 PPTX)     ← 손대지 않는다
  .claudeppt/        앱 상태(대화 · 핀 · 슬라이드 이미지 · 검사)  ← 손대지 않는다 (shots/ · attach/ 는 읽기만)
  .git/              변경 기록                              ← 손대지 않는다. git 대신 CLI 의 commit · restore
```

- **슬라이드 추가**: `slides/<id>.html` 을 새로 쓰고(id = "s" + 영소문자·숫자 6자) deck.json 의 `slides` 알맞은 자리에 `{"id","file","title"}` 를 넣는다.
- **슬라이드 삭제**: deck.json 에서 항목만 제거한다 (파일은 둔다. 지난 변경 보기가 읽는다). **순서 바꾸기**: 배열 순서를 바꾼다.
- `title` 은 짧게. 앱의 슬라이드 목록에 보인다.
- 새 슬라이드 HTML 꼴:

```html
<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="../theme.css">
</head>
<body>
<section class="slide">
	…
</section>
</body>
</html>
```

- 오프라인 전용이다. 바깥 URL · CDN · 웹 글꼴을 넣지 않는다. 슬라이드 파일의 `<script>` 는 돌지 않는다. 스크립트는 라이브 요소에 둔다(아래).
- 색 · 글꼴 · 모서리는 theme.css 변수로만 쓰고, 글자 크기 · 굵기는 .t-* 클래스로 준다. 되풀이되는 모양은 theme.css 의 템플릿 구획 아래에 작은 class 로 둔다.
- 다 수정한 뒤 `audit` 으로 규칙에 걸린 곳이 남았는지 본다. 돌려준 `prompt` 가 수정할 목록이다. 이어서 `shot` 으로 슬라이드 이미지를 찍어 보며 돌려준 `guide` 대로 직접 검토한다(앱의 「Claude 검토」와 같은 지침). 규칙 결과 가운데 그림으로 보아 의도한 것(슬라이드 끝까지 깐 띠 · 로고 색)은 수정하지 않는다. 프레젠테이션에 페이지 설정(`deck.json` 의 `page.margin`)이 있으면 슬라이드 여백은 `var(--margin-t)` · `-r` · `-b` · `-l` 로 쓴다.

## PPTX 로 잘 나가게

내보내기는 브라우저가 그린 DOM 을 재서 PowerPoint 로 다시 짓는다.

| 웹에서 | PPTX 에서 |
| - | - |
| 단색 바탕 · 고른 테두리 · 둥근 모서리 · 한 변 선 | 편집 가능한 도형 · 선 |
| 자식이 인라인(span · b · strong · em · br)뿐인 블록의 글 | 편집 가능한 글상자. **맨 글과 블록 자식을 섞지 않는다** |
| `<table>` | 표 |
| `<img>` · 인라인 `<svg>` | 그림 (그림 · 아이콘 · 차트는 SVG 로) |
| 그라데이션 · 바탕 그림 · 그림자 · `::before/::after` · 고르지 않은 모서리/테두리 · 목록 표식 | 바탕만 그림으로 굳고 그 위 글자는 편집 가능 |
| 인라인 `transform: rotate(Ndeg)` 하나만 (표 없이) | 편집 가능한 도형 · 글을 PowerPoint 회전으로 |
| `data-shape="triangle"` 등 + px `clip-path` (「삽입」에서 넣는 도형) · `data-arrow` 선 | PowerPoint 기본 도형 · 화살표 선 |
| 그 밖의 transform · filter · blend · clip-path · text-shadow | **자식째** 그림으로 굳는다 (글자 편집 불가) |

- 납작한 색 · 실선 · 글머리는 `<span>` 으로 둔다. 그래야 글이 편집 가능하게 남는다.
- PowerPoint 는 이 PC 에 깔린 글꼴만 쓴다. `var(--font)` 를 쓰고 다른 글꼴을 가져오지 않는다.
- flex/grid 또는 `.slide` 안 절대 위치로 놓는다. 1280×720 밖으로 넘치거나 스크롤이 생기면 안 된다.
- 글: 한 슬라이드에 한 메시지. 짧고 구체적으로. 위계는 상자가 아니라 크기 · 굵기로. 여백 64px 이상.

## 라이브 요소: 웹이 다 되는 자리

슬라이드 HTML 은 PowerPoint 로 편집 가능하게 나가는 것이 목표라 스크립트가 돌지 않는다. 움직임 · 조작이 핵심인 장면은 **라이브 요소**로 만든다.
`live/<이름>.html` 에 웹 문서 하나를 쓰고 슬라이드에 iframe 으로 넣으면, 그 안에서는 캔버스 · WebGL · SVG/CSS 애니메이션 · 시뮬레이션 · 조작하는 차트가 앱 화면 · 쇼 · HTML 내보내기에서 그대로 돈다.

- **쓸 때**: 사용자가 움직임 · 3D · 인터랙션을 원하거나, 발표를 HTML 로 낼 때. 정지한 내용(글 · 표 · 도표)은 지금처럼 슬라이드 HTML 로 쓴다. 그래야 PowerPoint 에서 편집된다.
- **PPTX · PDF 에서는** 내보내는 순간의 그림 한 장이 된다. 앱은 내보내기 창에서 이것을 미리 알리고, `export` 출력의 `still` 에 수를 준다. 사용자가 편집 가능한 PPTX 를 바란다고 했으면 넣기 전에 한 줄로 알린다.
- **슬라이드에 넣는 꼴** (둘러싼 상자를 사용자가 골라 옮긴다. 편집 중에는 iframe 이 누름을 받지 않는다):

```html
<div class="live" data-name="회전하는 지구" style="position:absolute;left:640px;top:120px;width:560px;height:480px">
	<iframe src="../live/globe.html" title="회전하는 지구" style="width:100%;height:100%;border:0;display:block"></iframe>
</div>
```

- `live/<이름>.html` 은 혼자 서는 HTML 문서다. `<script>` · `<style>` 은 안에 쓰고, CDN · 네트워크는 쓰지 않는다(앱이 막는다. 파일은 `../assets/…` 만 읽는다).
- **앱이 실은 라이브러리** (`../_lib/`, HTML 내보내기에도 담긴다): three.js 0.187(ES 모듈) · 자주 쓰는 부가 기능(OrbitControls · EffectComposer · RenderPass · UnrealBloomPass · OutputPass · RoundedBoxGeometry · mergeGeometries) · d3 7(전역 `d3`).

```html
<script type="importmap">{"imports":{"three":"../_lib/three.js","three/addons":"../_lib/three-addons.js"}}</script>
<script type="module">
	import * as THREE from "three";
	import { OrbitControls } from "three/addons";
</script>
<script src="../_lib/d3.js"></script>
```

  `html, body { margin:0; height:100%; overflow:hidden }` 으로 창을 채우고, 캔버스는 `innerWidth × devicePixelRatio` 로 잡고 `resize` 를 따른다. theme.css 를 읽지 않으니 테마 색은 값으로 쓴다.
- 움직임은 `requestAnimationFrame` 으로 돌린다. 앱이 썸네일에서는 멈추고 내보낼 때 그 틀을 그림으로 뜬다.
  WebGL 은 매 틀 그리거나 `preserveDrawingBuffer: true` 로 만든다(아니면 내보낸 그림이 빈다). 읽을 것이 많으면 `window.cpptReady = Promise` 로 첫 장면이 그려질 때를 알린다.
  내보낼 그림을 직접 정하려면 iframe 에 `data-poster="../assets/<그림>.png"` 를 달거나 문서에 `window.cpptPoster = async () => dataURL` 을 둔다.
- 확인: `shot` 은 라이브 요소를 그 순간의 그림으로 담는다. 움직임은 `shot --slides 3 --frames 4 --every 500` 으로 0.5초 간격 네 장(`3-1.png` …)을 떠 견준다. `inspect` 의 `baked` 에 `live` 로 보인다.
- **만들 방향**: `deck.json` 의 `"target": "web"` 은 사용자가 프레젠테이션 메뉴에서 「웹 표현 우선」을 고른 것이다. 그때는 PPTX 에 맞추는 제약을 풀고 묻지 않아도 CSS 효과(겹친 그라데이션 · 필터 · 마스크 · 변형) · CSS 움직임 · 라이브 요소를 쓴다(`style` 이 돌려주는 규칙에도 실린다 · `audit` 은 그라데이션 · 글자 효과를 짚지 않는다). 없으면 PowerPoint 편집 우선이라 움직임 · 3D 를 바랄 때만 쓴다. 이 칸은 사용자가 정하므로 고치지 않는다.
- 글은 라이브 요소 밖, 슬라이드 HTML 에 둔다. 그래야 PPTX 에서 편집 · 검색된다. 한 슬라이드에 라이브 요소는 하나만.

## 함정

- `{"ok":false,"error":"…명령 받기」가 꺼져 있다…"}`: 사용자가 앱의 「설정 › 에이전트 스킬」에서 「명령 받기」를 껐다. 다시 켜 달라고 말한다 (`list` · `info` · `log` · `commit` 처럼 앱 없이 되는 명령은 그대로 된다).
- 앱 안 Claude 가 도는 중(`status.running`)에는 같은 프레젠테이션을 수정하지 않는다. 그 요청이 끝날 때 변경 하나로 남으면서 내 수정이 함께 섞인다. `commit` · `restore` · `add` · `remove` · `move` · `gen` 은 이때 스스로 거절한다 (`--force` 는 사용자가 원할 때만).
- `"프레젠테이션을 바꾸는 명령은 --deck 으로 프레젠테이션을 정한다…"`: `--deck` 을 빠뜨렸다. 오류에 적힌 「지금 앱에 열린 프레젠테이션」이 수정하던 프레젠테이션이라고 넘겨짚지 말고, 수정하던 프레젠테이션 폴더를 `--deck` 으로 다시 준다.
- 그림 자리 꼴(`<img data-gen=… data-gen-size=…>`)과 쓸 수 있는지는 `style` 의 그림 규칙에 있다. 그림 생성 방식이 SVG 면 `gen` 은 거절한다. 그림은 인라인 SVG 로 그린다.
- 핀은 `.claudeppt/pins.json` 을 직접 수정하지 않는다. 앱이 그 프레젠테이션을 열어 두었으면 앱이 쥔 목록으로 덮어쓴다. `pins --done` 을 쓴다.
- 변경 #n 의 n 은 git 커밋 수다. `git` 을 직접 부르지 말고 CLI 의 `commit` · `restore` 를 쓴다. 그래야 앱의 변경 기록이 함께 갱신된다.
- `restore` 에는 변경 번호를 준다. `restore 3` 처럼 숫자만 주는 것이 가장 안전하다 (`#3` 도 받지만 셸에서 `#` 뒤는 주석이 되므로 따옴표로 감싸야 한다). 버전 v<k> 의 내용으로 돌아가려면 `info` 의 `releases` 에서 그 버전(`tag` 가 `r<k>`)의 `n` 을 찾아 그 변경으로 복원한다.
- `export` · `shot` 의 경로에 Git Bash 꼴(`/d/…`)을 줘도 된다. 경로에 빈칸 · 한글이 있으면 따옴표로 감싼다.
- `shot` 그림은 `.claudeppt/shots/` 에 덮어쓴다. 변경 기록에 들어가지 않는다.
- `check` 는 PowerPoint 가 있어야 하고 슬라이드마다 몇 초 걸린다. 평소 확인은 `shot` + `inspect` 로 충분하다.
