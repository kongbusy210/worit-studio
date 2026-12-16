/* ============================================================
   WORIT STUDIO · 서비스 워커
   - 오프라인 캐시는 두지 않고 네트워크 패스스루만 합니다.
   - 목적: 브라우저의 '홈 화면에 추가 / 앱 설치' 조건 충족.
   - 오프라인일 때는 안내 페이지만 보여 줍니다.
   ============================================================ */
const OFFLINE_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>워릿 스튜디오 · 오프라인</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;
    font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#393350;
    background:radial-gradient(800px 400px at 20% -10%,#efe9ff,transparent 60%),
               radial-gradient(700px 400px at 100% 0%,#e7fbf3,transparent 55%),#fbf9ff;padding:24px}
  .box{background:rgba(255,255,255,.85);border:1px solid rgba(139,124,246,.16);
    border-radius:24px;padding:28px 24px;box-shadow:0 14px 36px rgba(120,105,200,.10);max-width:360px}
  h1{font-size:19px;margin:12px 0 8px}
  p{font-size:14px;line-height:1.6;color:#7b7594;margin:0}
</style></head>
<body><div class="box"><div style="font-size:40px">☕</div>
<h1>지금은 연결이 잠깐 끊겼어요</h1>
<p>인터넷이 다시 연결되면 워릿 스튜디오가 그대로 열려요.<br>잠깐 쉬었다가 새로고침해 주세요!</p>
</div></body></html>`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// 네트워크 패스스루. 캐시에 아무것도 저장하지 않습니다.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith(
    fetch(req).catch(() => {
      if (req.mode === 'navigate') {
        return new Response(OFFLINE_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
      return new Response('', { status: 504, statusText: 'offline' });
    })
  );
});
