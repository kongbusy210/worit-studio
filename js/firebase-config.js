/* ============================================================
   WORIT STUDIO · Firebase Realtime Database 설정
   ------------------------------------------------------------
   아직 설정하지 않았을 때는 null 그대로 두세요.
   → 워릿 스튜디오가 로컬 데모 데이터로 예쁘게 동작합니다.

   연결 방법:
   1. https://console.firebase.google.com 에서 프로젝트를 만듭니다. (예: worit-studio)
   2. 왼쪽 메뉴 [빌드 → Realtime Database] → [데이터베이스 만들기]
      → 위치 선택 → [테스트 모드로 시작]
   3. 프로젝트 설정(⚙️) → 내 앱 → 웹 앱(`</>`) 등록 → 발급되는 설정 객체를 복사해
      아래 FIREBASE_CONFIG 에 그대로 붙여넣습니다.
   4. Realtime Database 페이지 상단에 있는 URL 이 설정에 없다면
      databaseURL 항목을 직접 추가해 주세요.
      예) databaseURL: "https://worit-studio-default-rtdb.firebaseio.com"

   데이터 구조 (자동으로 사용됩니다):
   - /office/agents/{pickle|muse|keyring|buoy|claude}
       { status, task, updatedAt }
   - /office/messages/{pushKey}
       { author, text, ts }
   - /office/tasks/{pushKey}
       { title, note, from, status, createdAt, doneAt }

   ⚠️ 이 파일은 GitHub Pages에 공개됩니다. Firebase 웹 설정 값은
   원래 공개용 식별자입니다. 비밀번호나 개인정보는 절대 넣지 마세요.
   ============================================================ */

const FIREBASE_CONFIG = null;

/* 예시 (연결할 때 null 대신 아래처럼 채워 주세요):

const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "worit-studio.firebaseapp.com",
  databaseURL: "https://worit-studio-default-rtdb.firebaseio.com",
  projectId: "worit-studio",
  storageBucket: "worit-studio.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxx"
};

*/

window.FIREBASE_CONFIG = FIREBASE_CONFIG;
