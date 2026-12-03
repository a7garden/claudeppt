<div align="center">

<img src="design/icon-1024.png" width="96" alt="Decko 아이콘">

# Decko

<sub>읽기: 덱코</sub>

**Claude 와 대화하며 발표 자료를 만들고, PowerPoint 에서 그대로 편집할 수 있는 PPTX 로 내보내는 Windows 데스크톱 앱**

A Windows desktop app for building slide decks by talking to Claude, then exporting them as editable PowerPoint files.

[![최신 릴리즈](https://img.shields.io/github/v/release/a7garden/decko?style=flat-square&color=E54B2F&label=release)](https://github.com/a7garden/decko/releases/latest)
[![내려받기 수](https://img.shields.io/github/downloads/a7garden/decko/total?style=flat-square&color=3A3936&label=downloads)](https://github.com/a7garden/decko/releases)
[![Windows](https://img.shields.io/badge/Windows-10%20%C2%B7%2011-0078D4?style=flat-square&logo=windows&logoColor=white)](#-설치)
[![MIT](https://img.shields.io/github/license/a7garden/decko?style=flat-square&color=3A3936)](LICENSE)
[![마지막 커밋](https://img.shields.io/github/last-commit/a7garden/decko?style=flat-square&color=3A3936)](https://github.com/a7garden/decko/commits/main)

[![Claude Code](https://img.shields.io/badge/Claude%20Code-D97757?style=flat-square&logo=claude&logoColor=white)](https://claude.com/claude-code)
[![Tauri 2](https://img.shields.io/badge/Tauri%202-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app)
[![React 19](https://img.shields.io/badge/React%2019-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)

**[⬇️ 내려받기](https://github.com/a7garden/decko/releases/latest)** &nbsp;·&nbsp;
[📖 사용 설명서](docs/guide.md) &nbsp;·&nbsp;
[📝 바뀐 것](CHANGELOG.md) &nbsp;·&nbsp;
[🤝 기여 안내](CONTRIBUTING.md)

<br>

<img src="docs/assets/banner.svg" width="100%" alt="대화로 요청하면 슬라이드가 만들어지고, 편집 가능한 PPTX 로 내보낸다">

</div>

<br>

## ✨ 무엇을 하나

<table>
<tr>
<td width="50%" valign="top">

### 💬 말로 만든다
「분기 실적 보고 10장」처럼 주제를 쓰면 Claude 가 슬라이드를 만든다. 자료 파일(그림 · PDF · Word · 엑셀 · PowerPoint · 한글)을 넣으면 그 자료로 만든다.

</td>
<td width="50%" valign="top">

### 📌 가리켜서 고친다
수정할 곳은 대화로 말하거나 슬라이드 위에 핀 · 펜 · 화살표로 가리킨다. Claude 가 고친 슬라이드는 바로 다시 그려진다.

</td>
</tr>
<tr>
<td valign="top">

### ✏️ 보면서 바로 편집한다
글자는 눌러서 그 자리에서 고치고, 요소는 끌어 옮긴다. 여러 개 선택 · 회전 · 도형 · 표 · 슬라이드 쇼까지 PowerPoint 와 같은 조작이다.

</td>
<td valign="top">

### 📤 편집 가능한 PPTX
글상자 · 도형 · 표는 PowerPoint 에서 편집할 수 있는 꼴로 나가고, 같게 그리지 못하는 효과만 그림으로 굳는다. 내보낸 뒤 PowerPoint 로 다시 그려 웹과 견주어 본다.

</td>
</tr>
<tr>
<td valign="top">

### 🕓 변경이 남는다
수정할 때마다 변경(#1 · #2 …)이 쌓여 어느 때와도 견주고 복원한다. 확정한 것만 버전(v1 · v2 …)으로 만든다. 브랜치로 따로 해 보고 병합한다.

</td>
<td valign="top">

### 👥 함께 만든다
초대 링크로 팀원을 불러 한 덱을 함께 보고 고친다. 덱째 떼어 간 사본의 변경도 브랜치로 받는다.

</td>
</tr>
<tr>
<td valign="top">

### 🧩 필요한 기능은 직접 붙인다
바라는 기능을 적으면 Claude 가 추가 기능을 만들어 단추로 세운다. 추가 기능은 격리된 자리에서 허용한 권한으로만 돈다.

</td>
<td valign="top">

### 🤖 Claude Code 에서도 다룬다
앱 밖 Claude Code 가 CLI 와 스킬로 슬라이드를 고치고, 앱은 그 결과를 바로 보여 준다. 「핀대로 고쳐」 한 마디로 일을 넘긴다.

</td>
</tr>
<tr>
<td valign="top">

### 🌐 웹이 다 되는 장면도 넣는다
움직임 · 3D · 조작이 핵심인 장면은 Claude 가 「라이브 요소」(캔버스 · WebGL · three.js · d3)로 넣는다. 앱 화면 · 쇼에서 그대로 돌고 만질 수 있다.

</td>
<td valign="top">

### 🎞️ HTML 로도 낸다
움직임까지 그대로 보내려면 브라우저로 여는 HTML 한 파일로 낸다. PPTX · PDF 로 낼 때는 무엇이 그림으로 바뀌는지 미리 알린다.

</td>
</tr>
</table>

## 🔄 어떻게 도나

```mermaid
flowchart LR
    A["💬 주제 · 자료"] --> C
    B["📂 가진 PPTX"] -->|가져오기| S
    C["Claude Code<br/>(앱 안 · 격리 실행)"] -->|슬라이드 파일을 쓴다| S["🖼️ HTML 슬라이드"]
    X["Claude Code<br/>(앱 밖 · CLI + 스킬)"] -.->|파일 수정| S
    S <-->|핀 · 펜 · 직접 편집| U["🧑 무대에서 편집"]
    S -->|수정마다| G["🕓 변경 #n · 버전 vN<br/>(git)"]
    S -->|내보내기| P["📤 편집 가능한 PPTX"]
    S -->|내보내기| H["🎞️ HTML 한 파일"]

    classDef accent fill:#E54B2F,stroke:#E54B2F,color:#fff
    classDef dark fill:#161616,stroke:#EBE9E4,color:#EBE9E4
    class S,P accent
    class C,X dark
```

슬라이드는 덱 폴더 안의 HTML 파일이다. Claude 는 그 파일을 읽고 쓰고, 앱은 폴더를 지켜보다가 바뀐 슬라이드를 다시 그린다. 내보낼 때는 화면에 그려진 배치를 그대로 재어 PowerPoint 도형으로 옮긴다.

## 📦 설치

[최신 릴리즈](https://github.com/a7garden/decko/releases/latest)에서 `Decko_<버전>_x64-setup.exe` 를 받아 실행한다. 깔린 앱은 새 버전이 나오면 쉬는 틈에 저절로 업데이트한다.

> [!NOTE]
> 옛 이름은 ClaudePPT 다. ClaudePPT 가 깔린 PC 는 다음 업데이트에서 Decko 로 바뀐다. 덱 · 설정 · 에이전트 스킬은 그대로 옮겨지고 ClaudePPT 는 지워진다. 덱 폴더는 지금 자리(문서\ClaudePPT)를 그대로 쓴다.
> 팀원과 함께 쓰는 덱은 모두 Decko 로 올려야 서로 이어진다. 옛 `.cppt` · `.ctpl` · `.cppx` 파일도 그대로 가져온다.

| 필요한 것 | |
| - | - |
| 💻 **Windows 10 · 11** (64비트) | 화면은 WebView2 로 그린다. Windows 11 에는 들어 있고, 없으면 설치 파일이 받는다 |
| 🤖 **[Claude Code](https://claude.com/claude-code) CLI** | 로그인해 둔 것을 그대로 쓴다(구독 · API 키). 앱이 경로를 찾고, 못 찾으면 「설정」에서 선택한다. [Codex CLI](https://developers.openai.com/codex/cli) · [Gemini CLI](https://github.com/google-gemini/gemini-cli) 로 바꿔 쓸 수도 있다(「설정 › 에이전트」) |
| 🌿 **Git** | 변경 기록 · 브랜치 · 사본을 git 으로 남긴다 |
| 📊 PowerPoint (선택) | 가져온 PPTX 의 원본 슬라이드 이미지 · 내보낸 PPTX 확인에 쓴다. 없어도 만들기 · 내보내기는 된다 |

## 🚀 처음 써 보기

1. 앱을 켜고 홈 화면의 「주제」 칸에 만들 자료를 한 줄로 쓰고 <kbd>Enter</kbd>.
2. 왼쪽 슬라이드 목록과 가운데 무대에 슬라이드가 하나씩 나타난다. 오른쪽 대화칸에 「표지를 더 단순하게」처럼 수정 요청을 쓴다.
3. 다 되면 「내보내기」(<kbd>Ctrl</kbd>+<kbd>E</kbd>) › 「PowerPoint (편집 가능)」.

> [!TIP]
> 가진 PPTX 에서 시작하려면 파일을 창에 끌어 놓는다. 원본과 같은 모양으로 옮긴 뒤 이어서 편집한다.

<details>
<summary><b>⌨️ 자주 쓰는 키</b></summary>

<br>

| 키 | 하는 일 |
| - | - |
| <kbd>Ctrl</kbd>+<kbd>O</kbd> | 가져오기 (PowerPoint · PDF · HTML · 문서) |
| <kbd>Ctrl</kbd>+<kbd>E</kbd> | 내보내기 |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | 대화칸 접기 · 펴기 |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> | 실행 취소 (슬라이드 추가 · 삭제 · 이동 포함) |
| <kbd>S</kbd> | 한 장씩 · 이어 보기 전환 |
| `@3` · `@3-5` · `@#12` | 요청칸에서 슬라이드 · 지난 변경 언급 |

모든 조작은 [사용 설명서](docs/guide.md#쓰는-법)에 있다.

</details>

## 🤖 Claude Code 에서 다루기

앱 안 대화칸 말고, 따로 띄운 Claude Code 가 덱을 고칠 수도 있다. 스킬을 깔면 Claude Code 가 슬라이드 파일을 직접 고치고, 그려야 하는 일은 CLI 로 앱에 시킨다.

```powershell
decko.exe skill    # ~/.claude/skills/decko 에 스킬을 깐다
decko.exe help     # 명령 목록
```

그 뒤 Claude Code 에 「Decko 로 발표 자료 만들어」 「핀대로 고쳐」처럼 말하면 된다. 명령 전체와 통로 · 겹침 방지는 [Claude Code 연동](docs/claude-code.md)에 있다.

## 📚 문서

| 문서 | 내용 |
| - | - |
| [📖 사용 설명서](docs/guide.md) | 화면마다 할 수 있는 일 · 템플릿과 그림 설정 · 점검 · 페이지 설정 · 추가 기능 |
| [🕓 변경 · 버전 · 브랜치](docs/history.md) | 변경 기록 · 버전 · 브랜치와 사본 · 변경 비교 |
| [📤 PPTX 내보내기 · 가져오기](docs/pptx.md) | 웹과 같은 모양으로 내보내는 방식 · 내보낸 결과 확인 · 가져오기가 옮기는 것 |
| [🌐 라이브 요소 · HTML 내보내기](docs/web.md) | 스크립트가 도는 장면 · 앱이 실은 라이브러리 · 만들 방향 · HTML 보기 화면 |
| [👥 공유 덱](docs/sharing.md) | 팀원과 함께 보고 고치기 |
| [🤖 Claude Code 연동](docs/claude-code.md) | CLI + 스킬 · 덱 파일 꼴 · 앱 안 Claude 의 격리 |
| [🧩 추가 기능 만들기](docs/extensions.md) | 꾸러미 꼴 · 권한 · `decko` API · 예제 |
| [🛠️ 개발](docs/development.md) | 개발 실행 · 자동 시험 · 릴리즈와 자동 업데이트 · 코드 구조 |

<details>
<summary><b>❓ 자주 묻는 것</b></summary>

<br>

**PowerPoint 가 없어도 되나요?**
된다. 만들기 · 편집 · 내보내기는 PowerPoint 없이 된다. PowerPoint 가 있으면 가져온 PPTX 의 원본 슬라이드 이미지를 만들고, 내보낸 PPTX 를 다시 그려 웹과 견주어 본다.

**Claude 구독으로 쓰나요, API 키가 필요한가요?**
이 PC 의 Claude Code 에 로그인해 둔 것을 그대로 쓴다. 구독 로그인도 API 키도 된다.

**내 CLAUDE.md · 스킬 · MCP 설정이 섞이나요?**
기본은 격리다. 앱 안 Claude 는 사용자의 다른 Claude 설정을 읽지 않고, 셸 · 웹 도구도 쓰지 않는다. 「설정 › 에이전트 › 격리」에서 「내 Claude 설정 사용」을 고르면 내 설정을 쓴다. 자세한 것은 [Claude 격리](docs/claude-code.md#claude-격리).

**업데이트는 어떻게 받나요?**
켤 때와 1시간마다 새 버전을 확인하고, 하던 일이 없을 때 저절로 설치하고 다시 켠다. 다시 켜면 열어 두었던 덱을 다시 연다. 「설정 › 업데이트」에서 끌 수 있다.

</details>

## 🛠️ 개발

```powershell
npm install
npm run tauri dev       # 개발 실행
npm run tauri build     # 설치 파일 (src-tauri/target/release/bundle/nsis)
npx tsc --noEmit        # 화면 타입 검사
cd src-tauri && cargo test --lib
```

자동 시험 · 릴리즈 · 코드 구조는 [개발 문서](docs/development.md)에 있다.

## 🤝 기여 · 라이선스

고장 알림 · 제안 · PR 을 받는다. 보내기 전에 [CONTRIBUTING.md](CONTRIBUTING.md) 를 봐 주세요. CI 가 통과한 PR 은 저절로 병합되고 바로 패치 판으로 나간다.
보안 문제는 공개 이슈 대신 [SECURITY.md](SECURITY.md) 의 비공개 보고로 알린다.

[MIT 라이선스](LICENSE)로 배포한다.

<br>

<div align="center">

<sub>Built with <a href="https://claude.com/claude-code">Claude Code</a> · <a href="#decko">맨 위로 ↑</a></sub>

</div>
