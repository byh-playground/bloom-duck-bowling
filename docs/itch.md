# Duck Bowling · itch.io HTML5 패키징

덕볼링의 **게임 코드를 변경하지 않는 출시 빌드** 계약이다. 공통 [BLOOM Publisher](https://github.com/byh-playground/bloom-publisher) v0.1.1을 사용한다.

## 로컬 빌드

각 레포를 형제 폴더에 둔다. Node.js 22+ 및 CDN 의존성 다운로드를 위한 인터넷 연결이 필요하다.

```text
C:\projects\
  bloom-publisher\
  bloom-duck-bowling\
    bloom-publisher.json
    package.json
```

```powershell
cd C:\projects
git clone https://github.com/byh-playground/bloom-publisher.git
cd bloom-duck-bowling
# README의 .browser-kit 준비 후 실행
npm run build:itch
```

Publisher 폴더가 이미 있으면 clone을 생략한다. 명령은 **덕볼링 레포 루트**에서 실행한다.

## 게임 버전 SSOT

게임 버전의 원본은 `index.html` 안의 `#product-version` 텍스트다. `bloom-publisher.json`에서 `versionFrom`으로 읽는다. 브라우저 배포와 로딩 변경을 반영한 제품 버전은 `0.12.4`이다. 누락·중복·잘못된 버전 표기는 즉시 실패한다.

## 실행 파일과 의존성

- `npm run build:itch`는 [README](../README.md)의 GameKit 도구로 `dist/pages`에 준비한 게임을 패키징한다.
- `gamekit-app/`, `gamekit-release.json`, `index.html`, `manifest.webmanifest`, `sw.js`, `src/`, `styles/`, `assets/`, `pwa/`를 포함한다.
- jsDelivr import map의 GameKit은 소스 `68456934188ff73905d6de0597b8733eec1641eb`에 고정돼 있다. Publisher는 이를 `vendor/`로 로컬화한다.
- 덕볼링에는 각 CDN 파일의 별도 SHA-256 lock 파일이 없어서 Publisher의 `Unpinned CDN dependency` 경고가 발생할 수 있다. 경고를 숨기지 않고 리포트로 남긴다.
- 기존 iframe 감지 코드가 PWA 등록을 생략하며 GitHub Pages 실행에는 영향을 주지 않는다.

산출물은 `dist/pages/dist/bloom-publisher/bloom-duck-bowling-itch-0.12.4.zip`과 같은 경로의 `.report.json`이다. `dist/`는 Git에서 제외한다.

## GitHub Actions

[itch.io HTML5 package](../.github/workflows/itch-package.yml) 워크플로는 PR·관련 main 변경·수동 실행에서 ZIP을 빌드한다.

1. 게임을 `bloom-duck-bowling/`, Publisher를 `bloom-publisher/`에 같은 작업공간의 형제 폴더로 체크아웃한다.
2. Publisher는 고정 커밋 `0803c2f4c28039651ed1964309bf36c780b590f9`을 사용한다.
3. 게임 폴더에서 로컬과 동일한 `npm run build:itch`를 실행한다.
4. ZIP 검사 후 ZIP·JSON 리포트를 GitHub Actions Artifacts에 보관한다.
5. **itch.io로 자동 업로드하거나 Public으로 공개하지 않는다.**

## itch.io 첫 업로드·검수

- 제목: **Duck Bowling** / 무료 HTML 브라우저 게임 / 960×540 이상 가로 뷰포트 / 전체 화면 및 모바일 지원.
- 게임 ZIP을 `This file will be played in the browser`로 표시한다.
- 실제 itch.io Draft iframe에서 메뉴·캠페인·AI 연습, 키보드/터치·오디오·언어·저장/새로고침을 검증한다.
- 1대1 친구 대전 방 코드(두 브라우저), GameKit CDN 런타임 요청·콘솔 에러·404, iframe의 PWA 미등록을 확인한다.
- **CI ZIP 성공은 itch.io 실제 실행 검증을 대체하지 않는다.** QA 후에만 Public 공개한다.

## 출시 페이지 영문 초안

**Title:** Duck Bowling

**Short description:** Dash, roll, and knock down waves of pins in this browser-based action bowling game.

**Description:**

Dash across the arena as a duck, aim your bowling ball, and chain satisfying pin knockdowns. Clear areas, pick upgrades, and master curved throws in a lighthearted action-bowling adventure.

- **Campaign:** Explore maps, clear waves of pins, and choose upgrades.
- **Practice:** Learn the controls and improve your throws against AI.
- **Multiplayer:** Challenge a friend with a room code when online.
- **Playable in your browser** on desktop and mobile.

**Controls:** WASD or arrow keys to move, hold to chain dashes, and use the throw controls to set direction and power. Mobile players can use the touch pads.

**Feedback request:** What was confusing in the first minute? Which throw or knockdown felt the best? What would make you play another round?

**Credits:** Music: _Head in the Sand (seamless loop)_ by congusbongus, CC0; see `assets/audio/CREDITS.md`. Accurately disclose generative-AI-created material using the itch.io AI Disclosure section.
