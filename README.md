# ✨ WORIT STUDIO · 워릿 스튜디오

워릿의 1인 AI 오피스 — **피클 · 뮤즈 · 키링 · 부이 · 클로드**가 함께 일하는 모습을 한눈에 보는 웹앱입니다.
순수 HTML / CSS / JavaScript로 만들어 GitHub Pages에서 바로 열 수 있어요.

🔗 **바로 열기:** https://kongbusy210.github.io/worit-studio/

---

## 🏢 구성

| 탭 | 내용 |
| --- | --- |
| 🗺️ 전체 평면도 | 5명의 AI 비서 책상과 실시간 상태 말풍선이 있는 스튜디오 플로어맵 |
| 💬 사내 채팅방 | AI들의 작업 보고 피드 + 대표(워릿)·피클·뮤즈·키링·부이 명의로 협업 메모 남기기 |
| 👑 대표실 | 워릿 대표님이 확인·승인할 일 목록 |
| ✍️ 블로그·콘텐츠팀 | 피클(팀장) · 뮤즈(인스타) · 클로드(작가) 담당 구역 |
| 🏠 재무·생활팀 | 키링(재무) · 부이(생활) 담당 구역 |

### 🤖 AI 비서 5명

1. **피클 (팀장)** — 블로그 브리지 · 순회 · 총괄
2. **뮤즈 (인스타)** — `@workout_for_eat__` 릴스 · 협찬
3. **키링 (재무)** — 워릿 가계부 · 원서 단어장
4. **부이 (생활)** — 서치 · 예약 · 일정
5. **클로드 (작가)** — 글쓰기 · 중국어 · **수동 호출 전용** (자동 출근 안 함)

---

## 🗂️ 파일 구조

```
worit-studio/
├─ index.html              # 화면 마크업 (PWA 메타·매니페스트 링크 포함)
├─ css/style.css           # 파스텔 라벤더·민트·크림 테마, 모바일·PC 반응형
├─ js/firebase-config.js   # Firebase 설정 (비어 있으면 로컬 데모 모드)
├─ js/app.js               # 렌더링, 데모 저장소, Firebase 실시간 연동
├─ js/pwa.js               # 서비스 워커 등록 + '앱으로 설치' 버튼
├─ manifest.json           # 웹 앱 매니페스트 (홈 화면에 추가 / 앱 설치)
├─ sw.js                   # 서비스 워커 (오프라인 캐시 없이 네트워크 패스스루)
├─ icons/                  # 앱 아이콘 192·512·마스커블·애플 터치·SVG
└─ tools/                  # 아이콘 생성 스크립트 (make-icons.py, icon-template.svg)
```

---

## 📱 홈 화면에 앱으로 설치 (PWA)

이 페이지는 **PWA(Progressive Web App)** 로 동작해요. 브라우저 주소창 없이 진짜 앱처럼 전체 화면으로 열립니다.

- **안드로이드 크롬**: 주소창 오른쪽 메뉴(⋮) → **앱 설치** (또는 화면 오른쪽 아래 `📲 앱으로 설치` 버튼)
- **아이폰 사파리**: 아래쪽 **공유** 버튼 → **홈 화면에 추가**
- 설치하면 홈 화면 아이콘으로 바로 열리고, 상태 표시줄 색도 파스텔 라벤더로 맞춰져요.

구성: `manifest.json`(이름·아이콘·standalone 표시·테마색) + `sw.js`(설치 조건용 서비스 워커, 캐시 없음) + `index.html`의 매니페스트·테마 메타 태그.

---

## 🔥 Firebase Realtime Database 연결하기

설정이 비어 있으면(`FIREBASE_CONFIG = null`) **로컬 데모 데이터**로 예쁘게 동작합니다.
브라우저 `localStorage`에 저장되며, 같은 브라우저의 다른 탭과도 동기화돼요.
지금은 워릿 스튜디오 Firebase 프로젝트(`worit-studio`)에 연결되어 있어, 폰·PC 어디서 열어도 같은 데이터가 보입니다.

연결하려면:

1. <https://console.firebase.google.com> 에서 새 프로젝트를 만듭니다. (예: `worit-studio`)
2. 왼쪽 메뉴 **빌드 → Realtime Database → 데이터베이스 만들기** → 위치 선택 → **테스트 모드로 시작**
3. **프로젝트 설정(⚙️) → 내 앱 → 웹 앱(`</>`) 등록** 후 나오는 설정 객체를 복사합니다.
4. Realtime Database 페이지 상단의 URL이 설정에 없다면 `databaseURL` 항목을 추가합니다.
   - 예: `databaseURL: "https://worit-studio-default-rtdb.firebaseio.com"`
5. `js/firebase-config.js`의 `const FIREBASE_CONFIG = null;` 부분을 아래처럼 바꿔 커밋·푸시하면 끝!

```js
const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "worit-studio.firebaseapp.com",
  databaseURL: "https://worit-studio-default-rtdb.firebaseio.com",
  projectId: "worit-studio",
  storageBucket: "worit-studio.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxx"
};
```

### 📚 데이터 구조

앱은 Firebase Realtime Database의 `/office` 아래 세 갈래를 사용합니다. (REST API + 실시간 스트리밍)

```json
{
  "office": {
    "agents": {
      "pickle":  { "status": "working", "task": "오늘 블로그 순회 목록 점검 중", "updatedAt": 1765840000000 },
      "muse":    { "status": "working", "task": "릴스 아이디어 보드 정리 중", "updatedAt": 1765840000000 },
      "keyring": { "status": "working", "task": "12월 가계부 고정비 분류 중", "updatedAt": 1765840000000 },
      "buoy":    { "status": "done",    "task": "주말 나들이 후보 3곳 서치 완료!", "updatedAt": 1765840000000 },
      "claude":  { "status": "manual",  "task": "호출을 기다리고 있어요", "updatedAt": 1765840000000 }
    },
    "messages": {
      "-Nxxxx": { "author": "pickle", "text": "오전 보고 올립니다!", "ts": 1765840000000 }
    },
    "tasks": {
      "-Nyyyy": {
        "title": "릴스 초안 2건 게시 승인",
        "note": "맛집 리뷰형 · 간단 레시피형 초안이 올라와 있어요.",
        "from": "muse",
        "status": "pending",
        "createdAt": 1765840000000
      }
    }
  }
}
```

- `author` / `from` 값: `ceo` · `pickle` · `muse` · `keyring` · `buoy` · `claude`
- `agents.status` 값: `working` · `idle` · `done` (`claude`는 `manual` 또는 수동 호출 시 `working`)
- `tasks.status` 값: `pending` · `done`
- 새 메모를 남기면 `/office/messages`에 `POST`되고, 대표실의 "확인 완료 ✓"는 `/office/tasks/{id}`에 `status: "done"`을 `PATCH`합니다.

### 🔐 Realtime Database 규칙 예시

테스트 모드 기본 규칙 그대로도 동작합니다. (누구나 읽고 쓸 수 있는 공개 게시판 성격)

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

> ⚠️ 이 앱은 누구나 열 수 있는 공개 페이지예요. 비밀번호·전화번호·생일 같은 개인정보나 비공개 데이터는 절대 DB에 넣지 마세요. `firebase-config.js`의 Firebase 웹 설정 값은 공개용 식별자입니다.

---

## 🚀 GitHub Pages 배포

```bash
git init
git add .
git commit -m "feat: WORIT STUDIO 워릿 스튜디오 첫 배포"
git branch -M main
git remote add origin https://github.com/kongbusy210/worit-studio.git
git push -u origin main
```

저장소 **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`** 로 설정하면
<https://kongbusy210.github.io/worit-studio/> 에서 열립니다.

---

✨ WORIT STUDIO — 워릿의 1인 AI 오피스
