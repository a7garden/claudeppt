# 라이브 요소 · HTML 내보내기

[← README](../README.md)

PowerPoint 로 편집할 슬라이드와 웹이 다 되는 장면을 한 덱에 함께 두는 방법, 그리고 움직임까지 그대로 보내는 HTML 내보내기입니다.

## 라이브 요소

슬라이드 HTML 은 PowerPoint 로 편집 가능하게 나가는 것이 목표라 스크립트가 돌지 않는다(응답 CSP 가 런타임만 허락한다).
움직임 · 3D · 조작이 핵심인 장면은 덱의 `live/<이름>.html` 에 웹 문서로 따로 두고 슬라이드에 iframe 으로 넣는다. Claude 가 알아서 이 꼴로 만든다.

```html
<div class="live" data-name="회전하는 지구" style="position:absolute;left:640px;top:120px;width:560px;height:480px">
	<iframe src="../live/globe.html" title="회전하는 지구" style="width:100%;height:100%;border:0;display:block"></iframe>
</div>
```

| 어디서 | 어떻게 |
| - | - |
| 무대 (편집) | 장면이 돈다. iframe 은 누름을 받지 않아 둘러싼 상자를 골라 옮긴다. 보기 모드에서는 장면을 만진다 |
| 쪽 목록 썸네일 | 멈춘다 (배율 0.25 미만 · 쪽마다 장면이 돌면 앱이 느려진다) |
| 슬라이드 쇼 | 돈다. 라이브 요소 자리를 누르고 끌면 장면을 만지고, 나머지 자리를 누르면 다음 쪽 |
| HTML 내보내기 | 그대로 돈다 |
| PPTX · PDF · 인쇄 · 쪽 그림 | 내보내는 순간의 그림. `data-poster` 그림 · 문서의 `window.deckoPoster()` 로 정할 수 있다. 내보내기 창 · 끝난 알림 · CLI 출력(`still`)이 미리 알린다 |

- **안전하게 돈다**: `live/` 문서는 `sandbox allow-scripts`(이름 없는 출처) · 바깥 주소 금지(`default-src 'self' data: blob:`) · 더 안쪽 창 금지 정책으로 내준다. 앱 창은 슬라이드 창이 아닌 곳에서 온 말을 버리므로, 라이브 문서가 편집 메시지를 흉내 내지 못한다. 공유 덱에서는 연결도 막는다.
- **앱이 실은 라이브러리** (`<덱 폴더>/_lib/`, `src-tauri/runtime/lib/`): 바깥 주소를 열지 못해 CDN 을 쓸 수 없으므로 앱이 싣는다. 오프라인 · 공유 덱 · HTML 내보내기에서 같게 돈다.

  | 파일 | 내용 | 쓰는 법 |
  | - | - | - |
  | `three.js` | three.js 0.187 (MIT) · three.core 까지 한 파일 ES 모듈 | importmap `"three": "../_lib/three.js"` |
  | `three-addons.js` | OrbitControls · EffectComposer · RenderPass · UnrealBloomPass · OutputPass · RoundedBoxGeometry · mergeGeometries | importmap `"three/addons": "../_lib/three-addons.js"` |
  | `d3.js` | d3 7.9.2 (ISC) | `<script src="../_lib/d3.js">` · 전역 `d3` |

- **앱이 붙이는 런타임** (`src-tauri/runtime/live.js`): requestAnimationFrame 을 몰아 화면 밖 창(내보내기 · 쪽 그림)에서도 장면을 그리고, 그린 틀 그대로 캔버스(WebGL 포함)를 읽어 그림을 뜬다.
- **만들 방향**: 제목 옆 ▾ 「덱 메뉴」의 「만들 방향」에서 「웹 표현 우선」을 고르면(`deck.json` 의 `"target": "web"`) Claude 가 PowerPoint 에 맞추려는 제약(납작한 색 · 효과 없는 글 · 그림자 없음)을 풀고, 겹친 그라데이션 · 필터 · 섞기 · 마스크 · 변형 · CSS 움직임 · 라이브 요소를 묻지 않아도 쓴다. 차트도 PowerPoint 차트 종류에 묶지 않고, 데이터에 맞으면 SVG(슬로프 차트 · 주석 단 꺾은선 · 작은 여러 차트 …)나 d3 라이브 요소로 그린다. 점검도 그라데이션 · 글자 효과를 짚지 않는다. 글은 그대로 슬라이드 HTML 에 두어 고치고 찾을 수 있다. 기본 「PowerPoint 편집 우선」에서는 움직임 · 3D 를 바랄 때만 쓴다.
  방향을 바꿔도 지금 있는 슬라이드는 그대로이고 다음 요청부터 새 규칙을 따른다. 바꾸면 알림에 「기존 슬라이드도 바꾸기」가 서고, 누르면 그 방향의 변환 요청(웹: 내용은 두고 효과 · 움직임 · 라이브 요소로 다듬기 / PowerPoint: 그림으로 굳는 효과를 도형 · 글상자 · 단색으로 바꾸기)을 덱 전체에 보낸다. 대화에 남고 변경 하나라 되돌릴 수 있다.
- **확인**: CLI `shot --frames 4 --every 500` 은 같은 쪽을 0.5초 간격으로 네 장 떠, 바깥 Claude 도 움직임을 확인한다.

## HTML 내보내기

「내보내기 › HTML (웹 그대로)」 · CLI `export <out.html>` 로 브라우저에서 여는 한 파일을 만든다.

- 앱이 그린 쪽(차트 · 머리글/바닥글 · 마스터 층 포함)을 담는다. 그림 · 글꼴은 한 번만 담아 쪽마다 나눠 쓰고, 라이브 요소는 문서째(앱이 실은 라이브러리까지) 넣는다. 숨긴 슬라이드는 빠진다.
- 보기 화면: ← → · Space · 누름 · 휠로 넘기고, <kbd>F</kbd> 전체 화면 · <kbd>N</kbd> 발표자 노트 · <kbd>G</kbd> 슬라이드 목록. 주소 끝 `#3` 은 3쪽.
- 읽기 보기: 휴대폰처럼 좁은 화면 · 세로로 세운 태블릿에서는 맨 위에 덱 제목 · 슬라이드 수를 두고, 슬라이드를 세로로 이어 놓고 굴려 읽는다. 쪽마다 아래에 제목과 발표자 노트가 글로 붙어, 발표 없이 받은 사람도 설명을 함께 읽는다. 넓은 화면에서는 <kbd>R</kbd> · 막대의 읽기 보기 단추로 바꾸고, 손으로 바꾼 뒤에는 화면 크기가 바뀌어도 그대로 둔다. 쪽 창은 화면 가까이 온 것만 띄운다. 주소 끝 `#3` 은 읽기 보기에서도 3쪽으로 간다 (Figma Sites 의 브레이크포인트에서 가져왔다 · 2026.12.03).
- `deck.json` 의 전환(밀어내기 · 덮기 · 벗기기 · 닦아내기 · 확대/축소 · 원형 · 밝기 변화)과 자동 넘김(`after`)을 따른다. 나누기 · 바퀴 · 블라인드 · 형태 변환은 밝기 변화로 대신한다.
- 이 PC 에 깔린 글꼴만 쓴 덱은 받는 PC 에도 그 글꼴이 있어야 같게 보인다.
