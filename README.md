<div align="center">

<img src="design/icon-1024.png" width="112" alt="">

# Decko

**AI 에이전트와 함께 만드는 발표 자료**

Slide decks you write with an AI agent, edit like PowerPoint, and export as PPTX, PDF or HTML.

[내려받기](https://github.com/a7garden/decko/releases/latest) &nbsp;·&nbsp; [사용 설명서](docs/guide.md) &nbsp;·&nbsp; [바뀐 것](CHANGELOG.md)

</div>

<br>

Decko(덱코)는 발표 자료를 AI 에이전트와 함께 만드는 Windows 데스크톱 앱이다. 주제나 자료를 건네면 에이전트가 슬라이드를 쓰고, 사람은 그 위에서 PowerPoint 처럼 직접 고치거나 고칠 곳을 짚어 다시 맡긴다.

슬라이드는 웹 페이지로 만들어진다. 그래서 차트와 움직이는 장면, 3D 까지 한 덱에 담을 수 있다. 다 만든 덱은 PowerPoint 에서 편집할 수 있는 PPTX, PDF, 브라우저로 여는 HTML 가운데 필요한 형식으로 낸다.

## 할 수 있는 것

### 말로 시작하고, 짚어서 고친다

주제 한 줄이나 가진 자료(PDF · Word · Excel · PowerPoint · 한글 문서 · 그림)로 덱을 시작한다. 회사 템플릿 PPTX 를 넣으면 그 레이아웃 위에서 만든다.
고칠 곳은 대화로 말하거나 슬라이드 위에 핀 · 펜 · 화살표로 짚는다. 에이전트는 고친 슬라이드를 직접 그려 보고, 글이 넘치거나 겹친 곳이 생기면 같은 요청 안에서 한 번 더 고친다.

### PowerPoint 처럼 편집한다

글자는 눌러서 바로 고치고, 요소는 끌어 옮긴다. 리본, 슬라이드 마스터, 표와 차트, 슬라이드 쇼와 발표자 보기까지 익숙한 방식 그대로다.
여러 슬라이드에 반복되는 부품은 컴포넌트로 만들어 한 곳에서 고친다.

### 정지 화면으로는 안 되는 장면을 넣는다

움직이는 그래프, 돌려 보는 3D 모델, 직접 만져 보는 시뮬레이션을 슬라이드에 넣는다. 편집 화면과 슬라이드 쇼에서 그대로 움직인다.

### 필요한 형식으로 낸다

PPTX 로 내면 글상자 · 도형 · 표 · 차트가 PowerPoint 에서 편집할 수 있는 개체로 나간다. 똑같이 옮길 수 없는 효과만 그림으로 바뀌고, 무엇이 바뀌는지 내보내기 전에 알려 준다.
움직임까지 보내려면 HTML 파일 하나로 낸다. 받는 사람은 브라우저로 열고, 휴대폰에서는 슬라이드를 세로로 이어 읽는다.

### 팀과 함께 검토한다

초대 링크 하나로 팀원이 같은 덱을 실시간으로 보고 고친다. 따로 둘 서버도 계정도 필요 없다.
사람마다 편집, 담당 슬라이드만, 의견만, 보기만 가운데 권한을 주고, 슬라이드마다 작성 중 · 검토 요청 · 확정 상태를 단다. 확정한 슬라이드는 직접 짚어 요청하지 않는 한 에이전트가 고치지 않는다. 발표 중에는 청중 투표를 받을 수 있다.

### 모든 변경이 남는다

고칠 때마다 기록이 쌓여 언제든 지난 모습과 비교하고 되돌린다. 확정한 지점은 버전으로 남기고, 다른 방향은 브랜치로 따로 시도한 뒤 합친다.

### 쓰는 에이전트를 고른다

앱 안 대화는 Claude Code 를 기본으로 쓰고 Codex CLI 나 Gemini CLI 로 바꿀 수 있다. 터미널에서 일하는 에이전트도 Decko 스킬로 덱을 만들고 고치며, 앱은 그 결과를 바로 보여 준다.

### 없는 기능은 만들어 붙인다

바라는 기능을 적으면 에이전트가 추가 기능을 만들어 리본에 단추로 단다. 추가 기능은 허락한 권한 안에서만 동작한다.

## 시작하기

1. [최신 릴리즈](https://github.com/a7garden/decko/releases/latest)에서 `Decko_<버전>_x64-setup.exe` 를 받아 설치한다.
2. 처음 화면에 만들 내용을 한 줄로 쓰거나 자료 파일을 끌어 놓는다. 가진 PPTX 를 끌어 놓으면 같은 모양으로 가져와 이어서 편집한다.
3. 다 되면 「내보내기」(<kbd>Ctrl</kbd>+<kbd>E</kbd>)에서 형식을 고른다.

새 버전은 쉬는 틈에 저절로 설치된다. 「설정 › 업데이트」에서 끌 수 있다.

**필요한 것**

| | |
| - | - |
| Windows 10 · 11 (64비트) | |
| [Claude Code](https://claude.com/claude-code) | 이 PC 에 로그인해 둔 구독이나 API 키를 그대로 쓴다. [Codex CLI](https://developers.openai.com/codex/cli) · [Gemini CLI](https://github.com/google-gemini/gemini-cli) 로 바꿔 쓸 수도 있다 |
| [Git](https://git-scm.com) | 변경 기록을 남기는 데 쓴다 |
| PowerPoint | 없어도 된다. 있으면 가져온 PPTX 와 내보낸 결과를 PowerPoint 로 그려 비교한다 |

> [!NOTE]
> Decko 의 옛 이름은 ClaudePPT 다. ClaudePPT 가 깔린 PC 는 다음 업데이트에서 Decko 로 바뀌고, 덱과 설정은 그대로 옮겨진다. 함께 쓰는 덱은 팀원 모두 Decko 로 올려야 서로 이어진다.

## 자주 묻는 것

**PowerPoint 가 없어도 되나요?**
된다. 만들기 · 편집 · 내보내기 모두 PowerPoint 없이 된다.

**덱은 어디에 저장되나요?**
내 PC 의 문서 폴더에 저장된다. 에이전트에게 보내는 요청은 쓰는 에이전트의 서비스(Claude Code 라면 Anthropic)로 간다. 팀 공유는 내 PC 가 직접 내주며, 앱끼리는 종단 간 암호화로 잇는다.

**내 Claude 설정(CLAUDE.md · 스킬 · MCP)이 섞이나요?**
기본은 섞이지 않는다. 앱 안 에이전트는 내 다른 설정을 읽지 않고 셸 명령도 쓰지 않는다. 웹 검색은 켰을 때만 한다. 「설정 › 에이전트 › 격리」에서 내 설정을 쓰도록 바꿀 수 있다.

## 문서

- [사용 설명서](docs/guide.md): 화면별 기능, 템플릿, 점검, 페이지 설정
- [변경 · 버전 · 브랜치](docs/history.md)
- [PPTX 내보내기 · 가져오기](docs/pptx.md)
- [라이브 요소와 HTML 내보내기](docs/web.md)
- [공유 덱](docs/sharing.md)
- [터미널 에이전트와 함께 쓰기](docs/claude-code.md)
- [추가 기능 만들기](docs/extensions.md)

## 참여하기

고장 알림과 제안은 [이슈](https://github.com/a7garden/decko/issues)로 받는다. PR 안내는 [CONTRIBUTING.md](CONTRIBUTING.md), 개발 환경과 빌드는 [개발 문서](docs/development.md)에 있다. 보안 문제는 공개 이슈 대신 [SECURITY.md](SECURITY.md) 의 비공개 보고로 알린다.

[MIT 라이선스](LICENSE)로 배포한다.
