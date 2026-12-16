/* ============================================================
   WORIT STUDIO · PWA (홈 화면 앱 설치)
   - 서비스 워커 등록
   - '앱으로 설치' 버튼 (안드로이드 크롬: 설치 창 / 아이폰: 안내 문구)
   ============================================================ */
(function () {
  'use strict';

  /* 1. 서비스 워커 등록 — 설치 조건 충족용 (오프라인 캐시 없음) */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 등록 실패는 조용히 무시 */ });
    });
  }

  /* 2. 이미 앱으로 열려 있으면 설치 버튼을 숨깁니다 */
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;

  const btn = document.getElementById('installBtn');
  if (!btn) return;

  const DISMISS_KEY = 'worit-studio-install-dismissed';
  let deferred = null;

  function showHint(text) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showHint.timer);
    showHint.timer = setTimeout(function () { toast.classList.remove('show'); }, 4200);
  }

  function hideBtn() {
    btn.hidden = true;
    btn.classList.remove('show');
  }

  if (standalone) {
    hideBtn();
    return;
  }

  let dismissed = false;
  try { dismissed = sessionStorage.getItem(DISMISS_KEY) === '1'; } catch (e) { dismissed = false; }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (dismissed) return;
    btn.hidden = false;
    requestAnimationFrame(function () { btn.classList.add('show'); });
  });

  window.addEventListener('appinstalled', function () {
    deferred = null;
    hideBtn();
    showHint('홈 화면에 워릿 스튜디오를 설치했어요! 🎉');
  });

  btn.addEventListener('click', function () {
    if (deferred) {
      deferred.prompt();
      deferred.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') {
          showHint('설치 중이에요! 홈 화면에서 워릿 스튜디오를 열어 보세요 ✨');
        } else {
          try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
        }
        deferred = null;
      });
      return;
    }
    // 아이폰 사파리 등 자동 설치 창이 없는 경우 안내
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    showHint(isIOS
      ? '사파리 아래쪽 공유 버튼 → "홈 화면에 추가"를 누르면 앱처럼 쓸 수 있어요!'
      : '브라우저 메뉴(⋮) → "앱 설치" 또는 "홈 화면에 추가"를 눌러 주세요!');
  });
})();
