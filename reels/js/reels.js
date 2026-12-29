/* ============================================================
   WORIT REELS EDITOR · 워릿 릴스 에디터
   - PC ↔ 폰 실시간 동기화: Firebase Realtime Database
     (/reels/projects/{id}, REST + EventSource SSE)
   - 프리뷰/내보내기: 9:16 무대 + <canvas> + MediaRecorder
   ============================================================ */
(function () {
  'use strict';

  /* 콘솔 에러 점검용 간단 기록 (화면에는 영향 없음) */
  window.__woritErrors = window.__woritErrors || [];
  window.addEventListener('error', function (e) { try { window.__woritErrors.push(String(e.message || e.error || 'error')); } catch (x) { /* noop */ } });
  window.addEventListener('unhandledrejection', function (e) { try { window.__woritErrors.push('rejection: ' + String(e.reason)); } catch (x) { /* noop */ } });

  /* ------------------------------------------------------------
     1. 상수 · 설정
     ------------------------------------------------------------ */
  const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || (('ontouchstart' in window) && navigator.maxTouchPoints > 0);
  let DEVICE = '';
  try { DEVICE = sessionStorage.getItem('worit-reels-device') || ''; } catch (e) { /* noop */ }
  if (!DEVICE) {
    DEVICE = (IS_TOUCH ? 'phone-' : 'pc-') + Math.random().toString(36).slice(2, 6);
    try { sessionStorage.setItem('worit-reels-device', DEVICE); } catch (e) { /* noop */ }
  }

  const SIZES = {
    small: { px: 26, label: '작게' },
    normal: { px: 34, label: '보통' },
    large: { px: 44, label: '크게' }
  };
  const POSES = [['top', '상단'], ['mid', '중앙'], ['bottom', '하단']];
  const BOXES = [
    ['dark', '다크 박스', 'demo-dark'],
    ['white', '화이트 박스', 'demo-white'],
    ['yellow', '노랑 포인트', 'demo-yellow'],
    ['outline', '외곽선', 'demo-outline']
  ];
  const BGMS = [
    { id: 'cafe', emo: '🍋', title: '카페 브이로그', sub: '레몬크라상 초안에 들어간 밝은 카페 BGM', src: 'media/bgm_cafe.mp3' },
    { id: 'pop', emo: '🎸', title: '통통 어쿠스틱', sub: '통통 튀는 아르페지오 (브라우저 합성)', synth: 'pop' },
    { id: 'lofi', emo: '🌙', title: '잔잔 로파이', sub: '몽글몽글한 코드 (브라우저 합성)', synth: 'lofi' },
    { id: 'none', emo: '🔇', title: '없음', sub: '배경음악 없이 조용히', src: '' }
  ];
  const NOTE_PX = 13;

  /* 기획 플래너: 플랫폼·비율·세이프존·오디오 모드 (일반적인 숏폼 UI 여백 기준) */
  const PLATFORMS = [
    { id: 'shorts', label: '유튜브 쇼츠', ratio: '9:16', w: 9, h: 16, tag: '#Shorts', safe: { top: 0.09, bottom: 0.2, right: 0.14 } },
    { id: 'reels', label: '인스타 릴스', ratio: '9:16', w: 9, h: 16, tag: '#릴스', safe: { top: 0.12, bottom: 0.24, right: 0.16 } },
    { id: 'tiktok', label: '틱톡', ratio: '9:16', w: 9, h: 16, tag: '#릴스', safe: { top: 0.1, bottom: 0.24, right: 0.17 } },
    { id: 'feed45', label: '피드 4:5', ratio: '4:5', w: 4, h: 5, tag: '#릴스', safe: { top: 0.04, bottom: 0.1, right: 0 } },
    { id: 'feed11', label: '피드 1:1', ratio: '1:1', w: 1, h: 1, tag: '#릴스', safe: { top: 0.04, bottom: 0.1, right: 0 } }
  ];
  const AUDIO_MODES = [
    { id: 'field_bgm', label: '현장음 + BGM만', sub: 'AI 나레이션 OFF' },
    { id: 'narration', label: '나레이션 포함', sub: 'AI 나레이션 + 현장음 + BGM' },
    { id: 'original', label: '원본 오디오만', sub: 'BGM 없이 현장음만' }
  ];
  const MOODS = [
    { id: 'bright', label: '경쾌', emo: '⚡', bgm: 'pop' },
    { id: 'warm', label: '감성', emo: '🍋', bgm: 'cafe' },
    { id: 'calm', label: '잔잔', emo: '🌙', bgm: 'lofi' },
    { id: 'none', label: '없음', emo: '🔇', bgm: 'none' }
  ];
  const DEFAULT_CTA = '나중에 다시 보려면 저장해 두세요';

  /* 블로(VLLO) 스타일 한국어 폰트 23종 — 모든 주소는 실제 200 OK 확인済 */
  const FONTS = [
    { id: 'pretendard', ko: '프리텐다드', en: 'Pretendard', css: "'Pretendard Variable', Pretendard, sans-serif", w: 700, tag: '기본 고딕' },
    { id: 'paperlogy', ko: '페이퍼로지', en: 'Paperlogy', css: "'Paperlogy', 'Pretendard Variable', sans-serif", w: 800, tag: 'VLLO 북마크' },
    { id: 'suit', ko: '수트', en: 'SUIT', css: "'SUIT Variable', 'Pretendard Variable', sans-serif", w: 700, tag: '깔끔 고딕' },
    { id: 'nanumsquareneo', ko: '나눔스퀘어 네오', en: 'NanumSquareNeo', css: "'NanumSquareNeo', 'Pretendard Variable', sans-serif", w: 800, tag: '또렷한 고딕' },
    { id: 'laundrygothic', ko: '런드리고딕', en: 'Laundry Gothic', css: "'Laundry Gothic', 'Pretendard Variable', sans-serif", w: 700, tag: 'VLLO 북마크' },
    { id: 'jua', ko: '주아', en: 'Jua', css: "'Jua', sans-serif", w: 400, tag: '말랑 제목' },
    { id: 'dohyeon', ko: '도현', en: 'Do Hyeon', css: "'Do Hyeon', sans-serif", w: 400, tag: '굵은 제목' },
    { id: 'blackhansans', ko: '한나체', en: 'Black Han Sans', css: "'Black Han Sans', sans-serif", w: 400, tag: '임팩트' },
    { id: 'kiranghaerang', ko: '기랑해랑', en: 'Kirang Haerang', css: "'Kirang Haerang', sans-serif", w: 400, tag: '손글씨' },
    { id: 'dongle', ko: '동글', en: 'Dongle', css: "'Dongle', sans-serif", w: 400, tag: '귀여운 동글' },
    { id: 'bagelfatone', ko: 'Bagel Fat One', en: 'Bagel Fat One', css: "'Bagel Fat One', sans-serif", w: 400, tag: '통통 베이글' },
    { id: 'gowunbatang', ko: '고운바탕', en: 'Gowun Batang', css: "'Gowun Batang', serif", w: 700, tag: 'VLLO 북마크 명조' },
    { id: 'maruburi', ko: '마루부리', en: 'Maru Buri', css: "'MaruBuri', serif", w: 700, tag: '단정한 명조' },
    { id: 'hahmlet', ko: '함렛', en: 'Hahmlet', css: "'Hahmlet', serif", w: 700, tag: '세련된 명조' },
    { id: 'nanumpen', ko: '나눔펜', en: 'Nanum Pen Script', css: "'Nanum Pen Script', cursive", w: 400, tag: '펜 손글씨' },
    { id: 'gaegu', ko: '개구체', en: 'Gaegu', css: "'Gaegu', cursive", w: 700, tag: '삐뚤삐뚤' },
    { id: 'dunggeunmo', ko: '둥근모꼴', en: 'DungGeunMo', css: "'DungGeunMo', monospace", w: 400, tag: 'VLLO 북마크 레트로' },
    { id: 'galmuri11', ko: '갈무리11', en: 'Galmuri11', css: "'Galmuri11', monospace", w: 400, tag: '픽셀 감성' },
    { id: 'neujoh', ko: '느좋체', en: 'Neujoh', css: "'Neujoh', sans-serif", w: 700, tag: 'VLLO 북마크 릴스 자막' },
    { id: 'cafe24supermagic', ko: '카페24 슈퍼매직', en: 'Cafe24 Super Magic', css: "'Cafe24 Super Magic', sans-serif", w: 700, tag: 'VLLO 북마크' },
    { id: 'cafe24anemone', ko: '카페24 아네모네', en: 'Cafe24 Anemone', css: "'Cafe24 Anemone', sans-serif", w: 400, tag: 'VLLO 북마크' },
    { id: 'nanumbrush', ko: '나눔 브러시', en: 'Nanum Brush Script', css: "'Nanum Brush Script', cursive", w: 400, tag: 'VLLO 북마크 붓글씨' },
    { id: 'gowundodum', ko: '고운돋움', en: 'Gowun Dodum', css: "'Gowun Dodum', sans-serif", w: 400, tag: '잔잔한 고딕' }
  ];

  const DEFAULT_STYLE = { font: 'paperlogy', size: 'normal', pos: 'bottom', box: 'dark', bgm: 'cafe' };

  /* 레몬크라상 16초 릴스 — 11컷 16.0초 (미니앱 에디터와 같은 대본) */
  const DEFAULT_LEMON = {
    id: 'lemon_croissant',
    name: '레몬크라상 16초 릴스',
    order: ['c01', 'c02', 'c03', 'c04', 'c05', 'c06', 'c07', 'c08', 'c09', 'c10', 'c11'],
    cuts: {
      c01: { kind: 'image', media: 'media/b01.jpg', poster: '', dur: 1.0, text: '대전역 오면 성심당만 가시죠?', note: '' },
      c02: { kind: 'video', media: 'media/b11.mp4', poster: 'media/b11_poster.jpg', dur: 1.0, text: '여긴 몰랐을걸요', note: '' },
      c03: { kind: 'image', media: 'media/b04.jpg', poster: '', dur: 1.0, text: '문 열자마자 버터 냄새 미쳤고', note: '' },
      c04: { kind: 'image', media: 'media/b06.jpg', poster: '', dur: 1.0, text: '소품까지 다 레몬 천국임', note: '' },
      c05: { kind: 'image', media: 'media/b10.jpg', poster: '', dur: 1.0, text: '', note: '' },
      c06: { kind: 'video', media: 'media/a12.mp4', poster: 'media/a12_poster.jpg', dur: 3.0, text: '프렛츄리 4,200원', note: '' },
      c07: { kind: 'image', media: 'media/b09.jpg', poster: '', dur: 1.0, text: '겉이 과자처럼 바삭해서 식감 대박', note: '' },
      c08: { kind: 'image', media: 'media/a10.jpg', poster: '', dur: 2.0, text: '남친이 반한 허니버터러스크', note: '*리뷰이벤트 제공' },
      c09: { kind: 'image', media: 'media/a08.jpg', poster: '', dur: 2.0, text: "한 입 먹더니 '존맛탱구리' 외침 ㅋㅋ", note: '*리뷰이벤트 제공' },
      c10: { kind: 'image', media: 'media/a02.jpg', poster: '', dur: 1.5, text: '아침 9시 오픈, KTX 타기 전 들르기 딱!', note: '대전 동구 대전로813번길 22 · 매일 09:00~19:00' },
      c11: { kind: 'image', media: 'media/a01.jpg', poster: '', dur: 1.5, text: '저장하고 성심당 코스랑 묶어가세요', note: '대전 동구 대전로813번길 22 · 매일 09:00~19:00' }
    },
    style: Object.assign({}, DEFAULT_STYLE),
    plan: { platform: 'shorts', targetSec: 15 }
  };

  /* ------------------------------------------------------------
     2. 상태
     ------------------------------------------------------------ */
  const state = {
    projects: { lemon_croissant: DEFAULT_LEMON.name },
    pid: 'lemon_croissant',
    proj: null,
    selId: null,
    elapsed: 0,
    playing: false,
    tab: 'cuts',
    fb: {
      base: '', state: 'connecting', lastSyncAt: 0, lastBy: '', es: null,
      dirty: false, timer: null, retry: null, flushing: false
    },
    exporting: false,
    exportCancel: false
  };

  const localBlobs = new Set();      /* 이 기기에서만 재생되는 blob: 영상 URL */
  const imgPromises = new Map();     /* src -> Promise<Image> */
  const imgEls = new Map();          /* src -> HTMLImageElement */

  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------
     3. 유틸
     ------------------------------------------------------------ */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d; }
  function fontById(id) { return FONTS.find(function (f) { return f.id === id; }) || FONTS[0]; }
  function bgmById(id) { return BGMS.find(function (b) { return b.id === id; }) || BGMS[0]; }
  function platformById(id) { return PLATFORMS.find(function (p) { return p.id === id; }) || PLATFORMS[0]; }
  function moodOfBgm(bgmId) { return MOODS.find(function (m) { return m.bgm === bgmId; }) || MOODS[1]; }
  function moodById(id) { return MOODS.find(function (m) { return m.id === id; }) || MOODS[1]; }
  function audioModeById(id) { return AUDIO_MODES.find(function (a) { return a.id === id; }) || AUDIO_MODES[0]; }
  function textOr(v, d) { return typeof v === 'string' ? v : (d == null ? '' : d); }
  function clipText(s, n) { s = String(s == null ? '' : s).trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function fmtTime(t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + String(s).padStart(2, '0');
  }
  function nowStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function agoText(ms) {
    const s = Math.floor((ms || 0) / 1000);
    if (s < 5) return '방금';
    if (s < 60) return s + '초 전';
    const m = Math.floor(s / 60);
    if (m < 60) return m + '분 전';
    return '오래 전';
  }

  let toastTimer = null;
  let toastAction = null;
  function toast(msg, actionLabel, actionFn) {
    const t = $('toast');
    toastAction = actionFn || null;
    t.innerHTML = escapeHtml(msg) + (actionLabel ? ' <button type="button" id="toastAction" style="margin-left:8px;font-weight:800;text-decoration:underline;color:#15171A">' + escapeHtml(actionLabel) + '</button>' : '');
    t.classList.add('on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); toastAction = null; }, actionLabel ? 5200 : 2400);
  }
  function bindToastAction() {
    $('toast').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'toastAction' && toastAction) {
        const fn = toastAction; toastAction = null;
        $('toast').classList.remove('on');
        fn();
      }
    });
  }

  /* ------------------------------------------------------------
     4. 프로젝트 정규화
     ------------------------------------------------------------ */
  function normalizeCut(c) {
    c = c || {};
    const kind = c.kind === 'video' ? 'video' : 'image';
    return {
      kind: kind,
      media: typeof c.media === 'string' ? c.media : '',
      poster: typeof c.poster === 'string' ? c.poster : '',
      dur: +(clamp(num(c.dur, 1.5), 0.5, 5.0).toFixed(2)),
      text: typeof c.text === 'string' ? c.text : '',
      note: typeof c.note === 'string' ? c.note : '',
      badge: typeof c.badge === 'string' ? c.badge : '',
      card: typeof c.card === 'string' ? c.card : '',
      localOnly: !!c.localOnly
    };
  }
  function defaultPlan() {
    return {
      platform: 'shorts', targetSec: 30, layout: 'crop', safeZone: false, subtitles: true, audioMode: 'field_bgm',
      info: { store: '', menu: '', point: '', address: '', hours: '', summary: '', cta: DEFAULT_CTA, link: '' },
      upload: { titles: [], desc: '', tags: '' }
    };
  }
  function normalizePlan(p) {
    p = p && typeof p === 'object' ? p : {};
    const info = p.info && typeof p.info === 'object' ? p.info : {};
    const up = p.upload && typeof p.upload === 'object' ? p.upload : {};
    return {
      platform: PLATFORMS.some(function (x) { return x.id === p.platform; }) ? p.platform : 'shorts',
      targetSec: +(clamp(num(p.targetSec, 30), 5, 300).toFixed(1)),
      layout: p.layout === 'blur' ? 'blur' : 'crop',
      safeZone: !!p.safeZone,
      subtitles: p.subtitles !== false,
      audioMode: AUDIO_MODES.some(function (a) { return a.id === p.audioMode; }) ? p.audioMode : 'field_bgm',
      info: {
        store: textOr(info.store, ''), menu: textOr(info.menu, ''), point: textOr(info.point, ''),
        address: textOr(info.address, ''), hours: textOr(info.hours, ''), summary: textOr(info.summary, ''),
        cta: textOr(info.cta, DEFAULT_CTA), link: textOr(info.link, '')
      },
      upload: {
        titles: Array.isArray(up.titles) ? up.titles.filter(function (t) { return typeof t === 'string'; }).slice(0, 3) : [],
        desc: textOr(up.desc, ''), tags: textOr(up.tags, '')
      }
    };
  }
  function serializePlan(p) {
    const q = normalizePlan(p);
    return {
      platform: q.platform, targetSec: q.targetSec, layout: q.layout, safeZone: q.safeZone, subtitles: q.subtitles, audioMode: q.audioMode,
      info: { store: q.info.store, menu: q.info.menu, point: q.info.point, address: q.info.address, hours: q.info.hours, summary: q.info.summary, cta: q.info.cta, link: q.info.link },
      upload: { titles: q.upload.titles.slice(), desc: q.upload.desc, tags: q.upload.tags }
    };
  }
  function normalizeStyle(s) {
    s = s || {};
    const st = {
      font: FONTS.some(function (f) { return f.id === s.font; }) ? s.font : DEFAULT_STYLE.font,
      size: SIZES[s.size] ? s.size : DEFAULT_STYLE.size,
      pos: POSES.some(function (p) { return p[0] === s.pos; }) ? s.pos : DEFAULT_STYLE.pos,
      box: BOXES.some(function (b) { return b[0] === s.box; }) ? s.box : DEFAULT_STYLE.box,
      bgm: BGMS.some(function (b) { return b.id === s.bgm; }) ? s.bgm : DEFAULT_STYLE.bgm
    };
    return st;
  }
  function normalizeProject(raw, pid, fallbackName) {
    raw = raw || {};
    const order = [];
    const cuts = {};
    const rawCuts = raw.cuts && typeof raw.cuts === 'object' ? raw.cuts : {};
    const rawOrder = Array.isArray(raw.order) ? raw.order : Object.keys(rawCuts);
    rawOrder.forEach(function (id) {
      if (typeof id !== 'string' || !rawCuts[id] || cuts[id]) return;
      order.push(id);
      cuts[id] = normalizeCut(rawCuts[id]);
    });
    return {
      id: pid,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : (fallbackName || (pid === 'lemon_croissant' ? DEFAULT_LEMON.name : '새 릴스')),
      order: order,
      cuts: cuts,
      style: normalizeStyle(raw.style),
      plan: normalizePlan(raw.plan),
      rev: num(raw.rev, 0),
      by: typeof raw.by === 'string' ? raw.by : '',
      updatedAt: num(raw.updatedAt, 0)
    };
  }
  function blankProject(pid, name) {
    return normalizeProject({
      name: name || '새 릴스',
      order: ['c1'],
      cuts: { c1: { kind: 'image', media: '', poster: '', dur: 2.0, text: '', note: '' } },
      style: Object.assign({}, DEFAULT_STYLE)
    }, pid, name);
  }
  function serializeProject(p) {
    const cuts = {};
    p.order.forEach(function (id) {
      const c = p.cuts[id];
      cuts[id] = { kind: c.kind, media: c.media || '', poster: c.poster || '', dur: +(+(c.dur || 0)).toFixed(2), text: c.text || '', note: c.note || '', badge: c.badge || '', card: c.card || '', localOnly: !!c.localOnly };
    });
    return {
      id: p.id, name: p.name, order: p.order.slice(), cuts: cuts,
      style: { font: p.style.font, size: p.style.size, pos: p.style.pos, box: p.style.box, bgm: p.style.bgm },
      plan: serializePlan(p.plan),
      rev: p.rev, by: p.by, updatedAt: p.updatedAt
    };
  }
  function isUnavailable(c) {
    if (!c) return false;
    const m = c.media || '';
    if (m.indexOf('blob:') === 0 && !localBlobs.has(m)) return true;
    if (c.localOnly && m.indexOf('blob:') === 0 && !localBlobs.has(m)) return true;
    return false;
  }

  /* ------------------------------------------------------------
     5. 로컬 캐시
     ------------------------------------------------------------ */
  function cacheKey(pid) { return 'worit-reels-cache-' + pid; }
  function readCache(pid) {
    try { const s = localStorage.getItem(cacheKey(pid)); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function writeCache() {
    if (!state.proj) return;
    try {
      /* 영상 blob: 주소는 다른 탭에서 열리지 않으므로 저장하지 않음 */
      const p = serializeProject(state.proj);
      p.order.forEach(function (id) {
        const c = p.cuts[id];
        if ((c.media || '').indexOf('blob:') === 0) c.media = '';
        if ((c.media || '').indexOf('data:') === 0 && c.media.length > 400000) c.media = '';
        if ((c.poster || '').indexOf('data:') === 0 && c.poster.length > 200000) c.poster = '';
      });
      localStorage.setItem(cacheKey(state.pid), JSON.stringify(p));
    } catch (e) { /* 저장 공간 부족 등은 무시 */ }
  }

  /* ------------------------------------------------------------
     6. Firebase Realtime Database (REST + EventSource)
     ------------------------------------------------------------ */
  function syncBase() {
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !cfg.databaseURL) return '';
    return String(cfg.databaseURL).replace(/\/+$/, '');
  }
  async function fbGet(path) {
    const res = await fetch(state.fb.base + path, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }
  async function fbPut(path, body) {
    const res = await fetch(state.fb.base + path, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res;
  }

  function setSync(st, by) {
    state.fb.state = st;
    if (st === 'synced') {
      state.fb.lastSyncAt = Date.now();
      if (by) state.fb.lastBy = by;
    }
    updateSyncBadge();
  }
  function updateSyncBadge() {
    const badge = $('syncBadge'), txt = $('syncText'), sub = $('syncSub');
    if (!badge) return;
    const st = state.fb.state;
    badge.dataset.state = st;
    if (st === 'synced') {
      txt.textContent = '동기화됨';
      const who = state.fb.lastBy ? (state.fb.lastBy.indexOf('phone') === 0 ? '폰' : 'PC') : '';
      sub.textContent = '· ' + (who ? who + ' ' : '') + agoText(Date.now() - state.fb.lastSyncAt);
      badge.title = 'Firebase Realtime Database와 실시간 동기화 중 — 누르면 바로 새로고침';
    } else if (st === 'saving') {
      txt.textContent = '저장 중…'; sub.textContent = '';
      badge.title = 'Firebase에 저장하는 중';
    } else if (st === 'connecting') {
      txt.textContent = '연결 중…'; sub.textContent = '';
      badge.title = 'Firebase Realtime Database에 연결하는 중';
    } else if (st === 'offline') {
      txt.textContent = '오프라인 · 이 기기에 저장'; sub.textContent = '';
      badge.title = 'Firebase에 연결하지 못했어요. 이 기기에 저장하고 자동으로 다시 시도합니다.';
    } else {
      txt.textContent = '로컬 모드'; sub.textContent = '';
      badge.title = 'Firebase 설정이 없어 이 기기에만 저장합니다.';
    }
  }

  function touch() {
    if (!state.proj) return;
    state.proj.rev = Date.now();
    state.proj.by = DEVICE;
    state.proj.updatedAt = state.proj.rev;
    state.fb.dirty = true;
    writeCache();
    if (state.fb.base) {
      setSync('saving');
      clearTimeout(state.fb.timer);
      state.fb.timer = setTimeout(flushNow, 320);
    }
  }

  async function flushNow() {
    if (!state.fb.base || !state.proj) return;
    if (state.fb.flushing) { clearTimeout(state.fb.timer); state.fb.timer = setTimeout(flushNow, 350); return; }
    if (!state.fb.dirty) return;
    const pid = state.pid;
    const snapshot = serializeProject(state.proj);
    state.fb.dirty = false;
    state.fb.flushing = true;
    try {
      await fbPut('/reels/projects/' + encodeURIComponent(pid) + '.json', snapshot);
      state.fb.lastSyncAt = Date.now();
      state.fb.lastBy = DEVICE;
      if (!state.fb.dirty) setSync('synced', DEVICE);
      /* 프로젝트 목록(인덱스)도 최신으로 */
      fetch(state.fb.base + '/reels/index/' + encodeURIComponent(pid) + '.json', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: snapshot.name, updatedAt: snapshot.updatedAt })
      }).catch(function () { /* noop */ });
    } catch (e) {
      state.fb.dirty = true;
      setSync('offline');
      clearTimeout(state.fb.retry);
      state.fb.retry = setTimeout(flushNow, 3000);
    } finally {
      state.fb.flushing = false;
      if (state.fb.dirty && state.fb.base) {
        clearTimeout(state.fb.timer);
        state.fb.timer = setTimeout(flushNow, 250);
      }
    }
  }

  function startStream(pid) {
    if (state.fb.es) { try { state.fb.es.close(); } catch (e) { /* noop */ } state.fb.es = null; }
    if (typeof EventSource === 'undefined') return;
    let es;
    try { es = new EventSource(state.fb.base + '/reels/projects/' + encodeURIComponent(pid) + '.json'); }
    catch (e) { return; }
    state.fb.es = es;
    let timer = null;
    const soon = function () {
      clearTimeout(timer);
      timer = setTimeout(function () { onRemoteEvent(pid); }, 90);
    };
    es.addEventListener('put', soon);
    es.addEventListener('patch', soon);
    es.onmessage = soon;
    es.onopen = function () {
      if (state.pid === pid && state.fb.state !== 'saving' && !state.fb.dirty) setSync('synced');
    };
    /* onerror: EventSource가 스스로 재연결합니다. */
  }

  async function onRemoteEvent(pid) {
    if (pid !== state.pid || !state.proj) return;
    if (state.fb.dirty || state.fb.flushing) return; /* 내 저장이 곧 덮어씀 */
    let remote;
    try { remote = await fbGet('/reels/projects/' + encodeURIComponent(pid) + '.json'); }
    catch (e) { setSync('offline'); return; }
    if (!remote || typeof remote !== 'object' || !remote.rev) return;
    if (remote.by === DEVICE && remote.rev === state.proj.rev) { setSync('synced', DEVICE); return; }
    if (remote.rev < state.proj.rev) return; /* 오래된 에코 */
    const before = serializeProject(state.proj);
    state.proj = normalizeProject(remote, pid, state.projects[pid]);
    const after = serializeProject(state.proj);
    if (JSON.stringify(before) === JSON.stringify(after)) { setSync('synced', remote.by); return; }
    if (!state.proj.cuts[state.selId]) state.selId = state.proj.order[0] || null;
    clampElapsed();
    writeCache();
    lastCutKey = ''; lastCapKey = '';
    renderAll();
    setSync('synced', remote.by);
    const who = String(remote.by || '').indexOf('phone') === 0 ? '폰' : 'PC';
    toast(who + '에서 수정했어요 ✨ 바로 반영됐어요');
  }

  async function initFirebase() {
    const base = syncBase();
    if (!base) {
      loadLocalOnly();
      setSync('local');
      return;
    }
    state.fb.base = base;
    setSync('connecting');
    try {
      const idx = await fbGet('/reels/index.json');
      if (idx && typeof idx === 'object' && !Array.isArray(idx)) {
        Object.keys(idx).forEach(function (k) {
          const v = idx[k];
          if (v && typeof v === 'object' && typeof v.name === 'string') state.projects[k] = v.name;
        });
      }
      state.projects.lemon_croissant = state.projects.lemon_croissant || DEFAULT_LEMON.name;
      if (!state.projects[state.pid] && state.pid !== 'lemon_croissant') state.pid = 'lemon_croissant';
      await openProject(state.pid, true);
    } catch (e) {
      setSync('offline');
      loadLocalOnly();
    }
  }

  function ensureIndexEntry(pid, name) {
    if (!state.projects[pid]) state.projects[pid] = name || DEFAULT_LEMON.name;
    if (!state.fb.base) return;
    fetch(state.fb.base + '/reels/index/' + encodeURIComponent(pid) + '.json', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: state.projects[pid], updatedAt: Date.now() })
    }).catch(function () { /* noop */ });
  }

  async function openProject(pid, initial) {
    if (state.fb.es) { try { state.fb.es.close(); } catch (e) { /* noop */ } state.fb.es = null; }
    clearTimeout(state.fb.timer); clearTimeout(state.fb.retry);
    state.fb.dirty = false; state.fb.flushing = false;

    state.pid = pid;
    try { history.replaceState(null, '', '#p=' + encodeURIComponent(pid)); } catch (e) { /* noop */ }
    try { localStorage.setItem('worit-reels-pid', pid); } catch (e) { /* noop */ }
    state.elapsed = 0; state.playing = false; stopAudio();
    lastCutKey = ''; lastCapKey = ''; pendingForce = true;

    const cached = readCache(pid);
    let remote = null, ok = true;
    if (state.fb.base) {
      try { remote = await fbGet('/reels/projects/' + encodeURIComponent(pid) + '.json'); }
      catch (e) { ok = false; }
    }
    if (remote && typeof remote === 'object' && remote.rev) {
      if (cached && cached.rev > (remote.rev || 0) && cached.by === DEVICE) {
        state.proj = normalizeProject(cached, pid, state.projects[pid]);
        state.fb.dirty = true; flushNow();
      } else {
        state.proj = normalizeProject(remote, pid, state.projects[pid]);
        if (ok) setSync('synced', remote.by || '');
      }
    } else if (pid === 'lemon_croissant') {
      state.proj = normalizeProject(DEFAULT_LEMON, pid);
      state.proj.rev = Date.now(); state.proj.by = DEVICE; state.proj.updatedAt = state.proj.rev;
      if (state.fb.base && ok) { state.fb.dirty = true; await flushNow(); }
    } else {
      state.proj = normalizeProject(cached || blankProject(pid, state.projects[pid]), pid, state.projects[pid]);
      if (state.fb.base && ok) {
        state.proj.rev = Date.now(); state.proj.by = DEVICE; state.proj.updatedAt = state.proj.rev;
        state.fb.dirty = true; await flushNow();
      }
    }
    if (!ok) setSync('offline');
    if (!state.proj.order.length) state.proj = blankProject(pid, state.proj.name);
    state.selId = state.proj.order[0] || null;
    ensureIndexEntry(pid, state.proj.name);
    writeCache();
    imgPromises.clear(); imgEls.clear();
    renderAll();
    if (state.fb.base && ok) startStream(pid);
    if (!initial) toast('「' + state.proj.name + '」 프로젝트를 열었어요');
  }

  function loadLocalOnly() {
    const cached = readCache(state.pid);
    state.proj = normalizeProject(cached || (state.pid === 'lemon_croissant' ? DEFAULT_LEMON : blankProject(state.pid, state.projects[state.pid])), state.pid, state.projects[state.pid]);
    if (!state.proj.order.length) state.proj = blankProject(state.pid, state.proj.name);
    state.selId = state.selId && state.proj.cuts[state.selId] ? state.selId : (state.proj.order[0] || null);
    lastCutKey = ''; lastCapKey = ''; pendingForce = true;
    renderAll();
  }

  /* ------------------------------------------------------------
     7. 사운드 (BGM · 합성 루프)
     ------------------------------------------------------------ */
  const audio = new Audio();
  audio.preload = 'auto';
  audio.loop = true;

  let actx = null, aSrc = null, aGain = null, aDest = null;
  const synthUrls = {};

  function ensureAudioGraph() {
    if (actx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      actx = new AC();
      aSrc = actx.createMediaElementSource(audio);
      aGain = actx.createGain();
      aGain.gain.value = 0.85;
      aSrc.connect(aGain);
      aGain.connect(actx.destination);
      aDest = actx.createMediaStreamDestination();
    } catch (e) { actx = null; }
  }

  function bgmTrack() { return bgmById(state.proj ? state.proj.style.bgm : 'cafe'); }

  async function prepareAudio() {
    const tr = bgmTrack();
    if (!tr || tr.id === 'none') { return; }
    let url = tr.src || '';
    if (tr.synth) {
      try {
        if (!synthUrls[tr.synth]) synthUrls[tr.synth] = await synthLoopUrl(tr.synth);
        url = synthUrls[tr.synth] || '';
      } catch (e) { url = ''; }
    }
    if (!url) return;
    if (audio.dataset.src !== url) {
      audio.dataset.src = url;
      audio.src = url;
      try { audio.load(); } catch (e) { /* noop */ }
    }
  }

  function audioAllowed() {
    return !state.proj || !state.proj.plan || state.proj.plan.audioMode !== 'original';
  }

  async function startAudio() {
    const tr = bgmTrack();
    if (!tr || tr.id === 'none' || !audioAllowed()) { stopAudio(); return; }
    try {
      ensureAudioGraph();
      if (actx && actx.state === 'suspended') { try { await actx.resume(); } catch (e) { /* noop */ } }
      await prepareAudio();
      if (!audio.src) return;
      const d = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 32;
      try { audio.currentTime = state.elapsed % d; } catch (e) { /* noop */ }
      const p = audio.play();
      if (p && p.catch) p.catch(function () { /* autoplay 차단 시 무시 */ });
    } catch (e) { /* noop */ }
  }
  function stopAudio() { try { audio.pause(); } catch (e) { /* noop */ } }
  function resyncAudio() {
    if (!state.playing) return;
    try {
      if (audio.src) {
        const d = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 32;
        audio.currentTime = state.elapsed % d;
      }
    } catch (e) { /* noop */ }
  }

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  async function synthLoopUrl(kind) {
    const SR = 22050, DUR = 32;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return '';
    const oc = new OAC(1, SR * DUR, SR);
    const master = oc.createGain(); master.gain.value = 0.5; master.connect(oc.destination);
    function note(freq, t, dur, type, gain) {
      if (t < 0 || t >= DUR) return;
      const o = oc.createOscillator(); o.type = type; o.frequency.value = freq;
      const g = oc.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0006, t + Math.min(dur, DUR - t));
      o.connect(g); g.connect(master);
      o.start(t); o.stop(Math.min(DUR, t + dur + 0.02));
    }
    if (kind === 'pop') {
      const beat = 60 / 112, eighth = beat / 2;
      const prog = [[72, 76, 79, 84], [71, 74, 79, 83], [69, 72, 77, 81], [67, 71, 74, 79]];
      const bars = Math.ceil(DUR / (beat * 4));
      for (let bar = 0; bar < bars; bar++) {
        const chord = prog[bar % prog.length];
        const t0 = bar * beat * 4;
        for (let i = 0; i < 8; i++) {
          note(midi(chord[i % 4]), t0 + i * eighth, 0.3, 'triangle', 0.17);
        }
        note(midi(chord[0] - 24), t0, 0.55, 'sine', 0.24);
        note(midi(chord[0] - 24), t0 + beat * 2, 0.55, 'sine', 0.2);
        note(midi(chord[2] - 12), t0 + beat * 3, 0.4, 'sine', 0.12);
      }
    } else {
      const beat = 60 / 72, span = beat * 4;
      const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
      const bars = Math.ceil(DUR / span);
      for (let k = 0; k < bars; k++) {
        const ch = chords[k % chords.length];
        const t0 = k * span;
        ch.forEach(function (n, i) {
          note(midi(n), t0, span * 0.96, i % 2 ? 'sine' : 'triangle', 0.11);
          note(midi(n), t0 + 0.03, span * 0.96, 'sine', 0.055);
        });
        note(midi(ch[3] + 12), t0 + beat * 1.5, 0.6, 'sine', 0.07);
        note(midi(ch[2] + 12), t0 + beat * 2.5, 0.6, 'sine', 0.06);
      }
    }
    const buf = await oc.startRendering();
    return bufferToWavUrl(buf);
  }

  function bufferToWavUrl(buffer) {
    const sr = buffer.sampleRate, ch0 = buffer.getChannelData(0), len = ch0.length;
    const bytes = 44 + len * 2;
    const ab = new ArrayBuffer(bytes);
    const dv = new DataView(ab);
    function wstr(off, s) { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); }
    wstr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wstr(8, 'WAVE');
    wstr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    wstr(36, 'data'); dv.setUint32(40, len * 2, true);
    let off = 44;
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, ch0[i]));
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      off += 2;
    }
    const blob = new Blob([ab], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  }

  /* ------------------------------------------------------------
     8. 이미지 · 영상 헬퍼
     ------------------------------------------------------------ */
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgEls.has(src)) return Promise.resolve(imgEls.get(src));
    if (imgPromises.has(src)) return imgPromises.get(src);
    const p = new Promise(function (resolve) {
      const im = new Image();
      im.onload = function () { imgEls.set(src, im); resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
    imgPromises.set(src, p);
    return p;
  }

  function compressImageFile(file) {
    return new Promise(function (resolve) {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = function () {
        try {
          const W = 540, H = 960;
          const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
          const ctx = cv.getContext('2d');
          const sw = im.naturalWidth, sh = im.naturalHeight, sr = sw / sh, tr = W / H;
          let sx = 0, sy = 0, cw = sw, ch = sh;
          if (sr > tr) { cw = sh * tr; sx = (sw - cw) / 2; } else { ch = sw / tr; sy = (sh - ch) / 2; }
          ctx.drawImage(im, sx, sy, cw, ch, 0, 0, W, H);
          resolve(cv.toDataURL('image/jpeg', 0.82));
        } catch (e) { resolve(''); }
        try { URL.revokeObjectURL(url); } catch (e) { /* noop */ }
      };
      im.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) { /* noop */ } resolve(''); };
      im.src = url;
    });
  }

  function prepareLocalVideo(file) {
    return new Promise(function (resolve) {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'auto'; v.muted = true; v.playsInline = true; v.src = url;
      let done = false;
      function finish(poster) { if (done) return; done = true; resolve({ url: url, poster: poster || '' }); }
      v.onloadeddata = function () {
        try { v.currentTime = Math.min(0.2, Math.max(0, (v.duration || 1) / 3)); }
        catch (e) { finish(''); }
      };
      v.onseeked = function () {
        try {
          if (!v.videoWidth) { finish(''); return; }
          const W = 270, H = 480, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
          const ctx = cv.getContext('2d');
          const sw = v.videoWidth, sh = v.videoHeight;
          ctx.drawImage(v, 0, 0, sw, sh, 0, 0, W, H);
          finish(cv.toDataURL('image/jpeg', 0.72));
        } catch (e) { finish(''); }
      };
      v.onerror = function () { finish(''); };
      setTimeout(function () { finish(''); }, 5000);
    });
  }

  /* ------------------------------------------------------------
     9. 무대(미리보기) 렌더링
     ------------------------------------------------------------ */
  const stage = $('stage');
  let lastCutKey = '';
  let lastCapKey = '';
  let pendingForce = true;

  function total() {
    if (!state.proj) return 0;
    return state.proj.order.reduce(function (s, id) { const c = state.proj.cuts[id]; return s + (c ? c.dur : 0); }, 0);
  }
  function clampElapsed() {
    const T = total();
    if (state.elapsed > T) state.elapsed = T;
    if (state.elapsed < 0) state.elapsed = 0;
  }
  function cutAt(t) {
    if (!state.proj || !state.proj.order.length) return null;
    const order = state.proj.order, cuts = state.proj.cuts;
    let acc = 0;
    for (let i = 0; i < order.length; i++) {
      const c = cuts[order[i]];
      const d = c ? c.dur : 0;
      if (t < acc + d || i === order.length - 1) {
        return { id: order[i], cut: c, idx: i, start: acc, local: clamp(t - acc, 0, d) };
      }
      acc += d;
    }
    return null;
  }
  function planOf() {
    if (!state.proj) return normalizePlan(null);
    if (!state.proj.plan) state.proj.plan = normalizePlan(null);
    return state.proj.plan;
  }
  function isBlurLayout() { return planOf().layout === 'blur'; }
  function mediaKey(info) {
    const c = info.cut;
    return info.id + '|' + c.kind + '|' + (c.media ? (c.media.length + ':' + c.media.slice(0, 48) + c.media.slice(-24)) : '') + '|' + (c.poster ? c.poster.length : 0) + '|' + planOf().layout;
  }
  function styleSig() {
    const s = state.proj.style;
    return s.font + '|' + s.size + '|' + s.pos + '|' + s.box;
  }

  function measureStage() {
    if (!stage) return;
    const w = stage.clientWidth || 300;
    stage.style.setProperty('--u', (w / 540).toFixed(4));
  }

  function applyStagePlan() {
    if (!stage || !state.proj) return;
    const pl = planOf();
    const pf = platformById(pl.platform);
    stage.style.setProperty('--ar', (pf.w / pf.h).toFixed(4));
    stage.style.setProperty('--sz-top', String(pf.safe.top));
    stage.style.setProperty('--sz-bottom', String(pf.safe.bottom));
    stage.style.setProperty('--sz-right', String(pf.safe.right));
    stage.dataset.platform = pl.platform;
    stage.classList.toggle('blur-layout', pl.layout === 'blur');
    stage.classList.toggle('sz-on', !!pl.safeZone);
    const sz = $('safeZone');
    if (sz) sz.hidden = !pl.safeZone;
    measureStage();
  }

  function applyCaption(cut) {
    const st = state.proj.style;
    const cap = $('cap');
    const txt = (cut.text || '').trim();
    const subs = planOf().subtitles !== false;
    if (cap.textContent !== (cut.text || '')) cap.textContent = cut.text || '';
    const cls = 'cap ' + (st.pos === 'bottom' ? 'bot' : st.pos) + ' box-' + st.box + (txt ? '' : ' empty') + (subs ? '' : ' off');
    if (cap.className !== cls) cap.className = cls;
    const f = fontById(st.font);
    cap.style.fontFamily = f.css;
    cap.style.fontWeight = String(f.w);
    cap.style.setProperty('--capf', String(SIZES[st.size].px));
    const note = $('note'); const nt = (cut.note || '').trim();
    note.classList.toggle('empty', !nt);
    const span = note.firstElementChild;
    if (span.textContent !== nt) span.textContent = nt;
    const badge = $('stageBadge'); const bt = (cut.badge || '').trim();
    if (badge.textContent !== bt) badge.textContent = bt;
    badge.hidden = !bt;
    const card = $('stageCard'); const ct = (cut.card || '').trim();
    if (card.textContent !== ct) card.textContent = ct;
    card.hidden = !ct;
  }

  function showFlag(text) {
    const el = $('stageFlag');
    if (text) { el.textContent = text; el.classList.add('on'); } else el.classList.remove('on');
  }

  function seekVidEl(vid, t) {
    try {
      if (vid.readyState >= 1 && isFinite(vid.duration) && vid.duration > 0) {
        const target = Math.min(t, Math.max(0, vid.duration - 0.03));
        if (Math.abs(vid.currentTime - target) > 0.06) vid.currentTime = target;
      } else {
        vid.dataset.pending = String(t);
      }
    } catch (e) { /* noop */ }
  }

  function applyCutMedia(info, playing) {
    const cut = info.cut;
    const img = $('stageImg'), vid = $('stageVid'), blank = $('stageBlank');
    const bgImg = $('stageImgBg'), bgVid = $('stageVidBg');
    const blur = isBlurLayout();
    stage.classList.toggle('blur-layout', blur);
    if (!cut) { blank.classList.add('on'); img.hidden = true; vid.hidden = true; try { bgVid.pause(); } catch (e) { /* noop */ } bgVid.hidden = true; bgImg.hidden = true; showFlag(''); return; }

    if (cut.kind === 'video') {
      const unavailable = isUnavailable(cut) || !cut.media;
      if (unavailable) {
        /* 다른 기기에서 추가한 영상: 포스터가 있으면 포스터를 보여줌 */
        vid.pause(); vid.hidden = true; try { bgVid.pause(); } catch (e) { /* noop */ } bgVid.hidden = true;
        if (cut.poster) {
          if (img.dataset.src !== cut.poster) { img.dataset.src = cut.poster; img.src = cut.poster; }
          img.hidden = false; blank.classList.remove('on'); showFlag('다른 기기 영상 · 포스터 미리보기');
          if (blur) {
            if (bgImg.dataset.src !== cut.poster) { bgImg.dataset.src = cut.poster; bgImg.src = cut.poster; }
            bgImg.hidden = false;
          } else bgImg.hidden = true;
        } else {
          img.hidden = true; bgImg.hidden = true; blank.classList.add('on'); showFlag('다른 기기에서 추가한 영상');
        }
        return;
      }
      img.hidden = true; bgImg.hidden = true; blank.classList.remove('on');
      vid.hidden = false; showFlag(cut.localOnly ? '이 기기에만 저장된 영상' : '');
      if (vid.dataset.src !== cut.media) {
        vid.dataset.src = cut.media;
        if (cut.poster) vid.poster = cut.poster; else vid.removeAttribute('poster');
        vid.src = cut.media;
        vid.dataset.pending = String(info.local);
        vid.dataset.wantplay = playing ? '1' : '0';
        vid.addEventListener('loadedmetadata', onVidMeta, { once: true });
        try { vid.load(); } catch (e) { /* noop */ }
      } else {
        seekVidEl(vid, info.local);
        if (playing) { try { vid.play().catch(function () { /* noop */ }); } catch (e) { /* noop */ } }
        else { try { vid.pause(); } catch (e) { /* noop */ } }
      }
      if (blur) {
        if (bgVid.dataset.src !== cut.media) {
          bgVid.dataset.src = cut.media;
          if (cut.poster) bgVid.poster = cut.poster; else bgVid.removeAttribute('poster');
          bgVid.src = cut.media;
          try { bgVid.load(); } catch (e) { /* noop */ }
        }
        bgVid.hidden = false;
        try { bgVid.currentTime = vid.currentTime || info.local; } catch (e) { /* noop */ }
        if (playing) { try { const bp = bgVid.play(); if (bp && bp.catch) bp.catch(function () { /* noop */ }); } catch (e) { /* noop */ } }
        else { try { bgVid.pause(); } catch (e) { /* noop */ } }
      } else {
        try { bgVid.pause(); } catch (e) { /* noop */ }
        bgVid.hidden = true;
      }
      return;
    }

    /* 이미지 컷 */
    vid.pause(); vid.hidden = true; try { bgVid.pause(); } catch (e) { /* noop */ } bgVid.hidden = true; showFlag('');
    if (cut.media) {
      if (img.dataset.src !== cut.media) { img.dataset.src = cut.media; img.src = cut.media; }
      img.hidden = false; blank.classList.remove('on');
      if (blur) {
        if (bgImg.dataset.src !== cut.media) { bgImg.dataset.src = cut.media; bgImg.src = cut.media; }
        bgImg.hidden = false;
      } else bgImg.hidden = true;
    } else {
      img.hidden = true; bgImg.hidden = true; blank.classList.add('on');
    }
  }

  function onVidMeta(e) {
    const vid = e.target;
    const pending = num(vid.dataset.pending, 0);
    const want = vid.dataset.wantplay === '1';
    try {
      const d = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : pending;
      vid.currentTime = Math.min(pending, Math.max(0, d - 0.03));
    } catch (err) { /* noop */ }
    if (want) { try { vid.play().catch(function () { /* noop */ }); } catch (err) { /* noop */ } }
  }

  function syncVidDrift(info) {
    const cut = info.cut;
    if (!cut || cut.kind !== 'video' || isUnavailable(cut)) return;
    const vid = $('stageVid');
    if (!vid || vid.hidden) return;
    if (vid.readyState < 1) return;
    const dur = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 99;
    if (info.local >= dur - 0.04) {
      if (!vid.paused) { try { vid.pause(); } catch (e) { /* noop */ } }
      if (vid.readyState >= 2 && Math.abs(vid.currentTime - dur) > 0.25) { try { vid.currentTime = dur; } catch (e) { /* noop */ } }
      return;
    }
    if (state.playing) {
      if (vid.paused && !vid.ended) { try { vid.play().catch(function () { /* noop */ }); } catch (e) { /* noop */ } }
      if (!vid.paused && Math.abs(vid.currentTime - info.local) > 0.32) {
        try { vid.currentTime = info.local; } catch (e) { /* noop */ }
      }
    } else {
      seekVidEl(vid, info.local);
    }
  }

  function syncBgVid() {
    const bg = $('stageVidBg'), fg = $('stageVid');
    if (!bg || bg.hidden || !fg) return;
    try {
      if (Math.abs(bg.currentTime - fg.currentTime) > 0.18) bg.currentTime = fg.currentTime;
      if (state.playing && !fg.paused) {
        if (bg.paused) { const p = bg.play(); if (p && p.catch) p.catch(function () { /* noop */ }); }
      } else if (!bg.paused) { bg.pause(); }
    } catch (e) { /* noop */ }
  }

  function updateZoom(info) {
    const img = $('stageImg');
    if (info.cut.kind === 'image' && !img.hidden) {
      const d = info.cut.dur || 1;
      const p = clamp(info.local / d, 0, 1);
      const e = p * p * (3 - 2 * p);
      img.style.transform = 'scale(' + (1 + 0.06 * e).toFixed(4) + ')';
    } else {
      img.style.transform = '';
    }
  }

  function updatePlayBtn() {
    const b = $('playBtn');
    b.innerHTML = state.playing
      ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.4v13.2L19 12z" fill="currentColor"/></svg>';
    b.setAttribute('aria-label', state.playing ? '일시정지' : '재생');
  }

  let rafLast = performance.now();
  let lastAudioFix = 0;
  function loop(now) {
    const dt = Math.min(0.1, Math.max(0, (now - rafLast) / 1000));
    rafLast = now;
    if (state.proj) {
      const T = total();
      if (state.playing) {
        state.elapsed += dt;
        if (state.elapsed >= T) { state.elapsed = T; setPlaying(false, true); }
        /* 배경음악이 타임라인과 0.45초 넘게 벌어지면 가볍게 제자리로 */
        try {
          if (audio.src && !audio.paused) {
            const ad = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 32;
            const want = state.elapsed % ad;
            if (Math.abs(audio.currentTime - want) > 0.45 && now - lastAudioFix > 800) {
              audio.currentTime = want; lastAudioFix = now;
            }
          }
        } catch (e) { /* noop */ }
      }
      const info = cutAt(state.elapsed);
      if (info) {
        const key = mediaKey(info);
        if (key !== lastCutKey || pendingForce) {
          applyCutMedia(info, state.playing);
          lastCutKey = key; pendingForce = false;
        } else {
          syncVidDrift(info);
          syncBgVid();
        }
        const capKey = info.id + '|' + styleSig() + '|' + (info.cut.text || '') + '|' + (info.cut.note || '') + '|' + (info.cut.badge || '') + '|' + (info.cut.card || '') + '|' + (planOf().subtitles !== false ? '1' : '0');
        if (capKey !== lastCapKey) { applyCaption(info.cut); lastCapKey = capKey; }
        updateZoom(info);
        $('stageIndex').textContent = (info.idx + 1) + ' / ' + state.proj.order.length;
        $('cutPos').textContent = (info.idx + 1) + ' / ' + state.proj.order.length + '컷';
        $('cutMeta').textContent = (info.cut.kind === 'video' ? '영상' : '사진') + ' · ' + (+info.cut.dur).toFixed(1) + '초';
      }
      const seek = $('seek');
      if (document.activeElement !== seek || state.playing) {
        if (Math.abs(num(seek.value, 0) - state.elapsed) > 0.005) seek.value = String(state.elapsed);
      }
      $('timeNow').textContent = fmtTime(state.playing || state.elapsed > 0 ? state.elapsed : Math.floor(state.elapsed));
    }
    requestAnimationFrame(loop);
  }

  function setPlaying(on, ended) {
    if (!state.proj) return;
    const T = total();
    if (T <= 0) return;
    if (on && state.elapsed >= T - 0.02) state.elapsed = 0;
    if (on === state.playing && !ended) return;
    state.playing = !!on;
    pendingForce = true;
    lastCutKey = '';
    updatePlayBtn();
    if (on) {
      startAudio();
    } else {
      stopAudio();
      const vid = $('stageVid');
      try { vid.pause(); } catch (e) { /* noop */ }
      const bgv = $('stageVidBg');
      try { bgv.pause(); } catch (e) { /* noop */ }
    }
  }

  function seekTo(t) {
    state.elapsed = clamp(t, 0, total());
    pendingForce = true; lastCutKey = ''; lastCapKey = '';
    resyncAudio();
  }
  function jumpCut(dir) {
    if (!state.proj.order.length) return;
    const info = cutAt(state.elapsed);
    if (!info) return;
    const n = state.proj.order.length;
    /* 컷 시작에서 0.4초 넘게 지났으면 먼저 현재 컷 처음으로 */
    const atStart = (state.elapsed - info.start) < 0.4;
    let idx = info.idx + dir;
    if (dir < 0 && !atStart) idx = info.idx;
    idx = clamp(idx, 0, n - 1);
    state.selId = state.proj.order[idx];
    seekTo(sumBefore(idx));
    renderTimeline(); renderEditor();
  }
  function sumBefore(idx) {
    let acc = 0;
    for (let i = 0; i < idx; i++) { const c = state.proj.cuts[state.proj.order[i]]; acc += c ? c.dur : 0; }
    return acc;
  }
  function seekToCutStart(id) {
    const idx = state.proj.order.indexOf(id);
    if (idx < 0) return;
    seekTo(sumBefore(idx));
  }

  /* ------------------------------------------------------------
     10. 타임라인 · 편집 UI
     ------------------------------------------------------------ */
  function thumbFor(cut) {
    if (!cut) return '';
    if (cut.poster) return cut.poster;
    if (cut.kind === 'image') return cut.media || '';
    return '';
  }
  function cutSub(c) {
    let s = (c.kind === 'video' ? '영상' : '사진') + ' · ' + (+c.dur).toFixed(1) + '초';
    if (isUnavailable(c)) s += ' · 다른 기기에서 추가(미리보기만)';
    else if (c.localOnly) s += ' · 이 기기에만';
    return s;
  }

  let timelineTimer = null;
  function renderTimelineSoon() { clearTimeout(timelineTimer); timelineTimer = setTimeout(renderTimeline, 140); }

  function renderTimeline() {
    const list = $('cutList');
    if (!list || !state.proj) return;
    const order = state.proj.order, cuts = state.proj.cuts;
    $('timelineCount').textContent = order.length + '컷 · ' + total().toFixed(1) + '초';
    $('totalInfo').textContent = '총 ' + total().toFixed(1) + '초 · ' + order.length + '컷';
    $('timeTotal').textContent = fmtTime(Math.ceil(total()));
    $('seek').max = String(total());
    $('exportCount').textContent = total().toFixed(1) + '초 · ' + platformById(planOf().platform).ratio;
    if (!order.length) {
      list.innerHTML = '<div class="cut-empty">아직 컷이 없어요.<br>아래에서 사진·영상을 추가해 보세요!</div>';
      return;
    }
    const html = order.map(function (id, i) {
      const c = cuts[id];
      const th = thumbFor(c);
      const remote = isUnavailable(c);
      const thumb = th
        ? '<img src="' + escapeHtml(th) + '" alt="" loading="lazy" draggable="false">'
        : '<div style="width:100%;height:100%;display:grid;place-items:center;font-size:16px;color:#555">' + (c.kind === 'video' ? '🎬' : '🖼️') + '</div>';
      return '<div class="cut-item' + (id === state.selId ? ' selected' : '') + (remote ? ' remote-vid' : '') + '" data-id="' + escapeHtml(id) + '" role="button" tabindex="0">' +
        '<div class="cut-thumb">' + thumb +
          '<span class="cut-no">' + (i + 1) + '</span>' +
          '<span class="kind-badge">' + (c.kind === 'video' ? '🎬' : '📷') + '</span>' +
          '<span class="dur-badge">' + (+c.dur).toFixed(1) + 's</span>' +
        '</div>' +
        '<div class="cut-info">' +
          '<p class="ct' + (c.text ? '' : ' none') + '">' + escapeHtml(c.text || '자막 없음') + '</p>' +
          '<p class="cs">' + escapeHtml(cutSub(c)) + '</p>' +
        '</div>' +
        '<div class="cut-actions">' +
          '<button type="button" data-act="up" aria-label="위로 옮기기"' + (i === 0 ? ' disabled' : '') + '>▲</button>' +
          '<button type="button" data-act="down" aria-label="아래로 옮기기"' + (i === order.length - 1 ? ' disabled' : '') + '>▼</button>' +
          '<button type="button" data-act="del" class="del" aria-label="컷 삭제">✕</button>' +
        '</div>' +
      '</div>';
    }).join('');
    list.innerHTML = html;
  }

  function buildFontGrid() {
    const grid = $('fontGrid');
    grid.innerHTML = FONTS.map(function (f) {
      return '<button type="button" class="font-chip" data-font="' + f.id + '">' +
        '<span class="fname" style="font-family:' + f.css + ';font-weight:' + f.w + '">' + escapeHtml(f.ko) + '</span>' +
        '<span class="fmeta">' + escapeHtml(f.en) + (f.tag ? ' · ' + escapeHtml(f.tag) : '') + '</span>' +
      '</button>';
    }).join('');
  }

  function buildSegs() {
    $('sizeSeg').innerHTML = Object.keys(SIZES).map(function (k) {
      return '<button type="button" data-size="' + k + '">' + SIZES[k].label + '</button>';
    }).join('');
    $('posSeg').innerHTML = POSES.map(function (p) {
      return '<button type="button" data-pos="' + p[0] + '">' + p[1] + '</button>';
    }).join('');
    $('boxGrid').innerHTML = BOXES.map(function (b) {
      return '<button type="button" class="style-btn" data-box="' + b[0] + '"><span class="demo ' + b[2] + '">자막 Aa</span></button>';
    }).join('');
    $('bgmList').innerHTML = BGMS.map(function (b) {
      return '<button type="button" class="bgm-item" data-bgm="' + b.id + '">' +
        '<span class="emo">' + b.emo + '</span>' +
        '<span class="btext"><span class="bt">' + escapeHtml(b.title) + '</span><span class="bs">' + escapeHtml(b.sub) + '</span></span>' +
        '<span class="chk">✓ 사용</span>' +
      '</button>';
    }).join('');
  }

  function renderProjectSelect() {
    const sel = $('projectSelect');
    const ids = Object.keys(state.projects);
    if (ids.indexOf('lemon_croissant') < 0) ids.unshift('lemon_croissant');
    sel.innerHTML = ids.map(function (id) {
      return '<option value="' + escapeHtml(id) + '">' + escapeHtml(state.projects[id] || id) + '</option>';
    }).join('');
    sel.value = state.pid;
  }

  function renderEditor() {
    if (!state.proj) return;
    const cut = state.proj.cuts[state.selId];
    const idx = state.proj.order.indexOf(state.selId);
    $('selLabel').textContent = idx >= 0 ? (idx + 1) + '번째 컷' : '컷을 선택해 주세요';
    ['cutText', 'cutNote', 'cutBadge', 'cutCard', 'cutDur', 'durMinus', 'durPlus'].forEach(function (id) { $(id).disabled = !cut; });
    if (cut) {
      const ta = $('cutText'), note = $('cutNote');
      if (document.activeElement !== ta && ta.value !== (cut.text || '')) ta.value = cut.text || '';
      if (document.activeElement !== note && note.value !== (cut.note || '')) note.value = cut.note || '';
      const badge = $('cutBadge'), card = $('cutCard');
      if (document.activeElement !== badge && badge.value !== (cut.badge || '')) badge.value = cut.badge || '';
      if (document.activeElement !== card && card.value !== (cut.card || '')) card.value = cut.card || '';
      $('cutTextLen').textContent = (cut.text || '').length + ' / 90';
      if (document.activeElement !== $('cutDur')) $('cutDur').value = String(cut.dur);
      $('cutDurVal').textContent = (+cut.dur).toFixed(1) + '초';
    } else {
      $('cutText').value = ''; $('cutNote').value = ''; $('cutTextLen').textContent = '';
      $('cutBadge').value = ''; $('cutCard').value = '';
    }
    const st = state.proj.style;
    $('fontCurrent').textContent = fontById(st.font).ko;
    document.querySelectorAll('#fontGrid .font-chip').forEach(function (b) { b.classList.toggle('on', b.dataset.font === st.font); });
    document.querySelectorAll('#sizeSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.size === st.size); });
    document.querySelectorAll('#posSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.pos === st.pos); });
    document.querySelectorAll('#boxGrid button').forEach(function (b) { b.classList.toggle('on', b.dataset.box === st.box); });
    const tr = bgmTrack();
    $('bgmNow').textContent = tr.title;
    document.querySelectorAll('#bgmList .bgm-item').forEach(function (b) { b.classList.toggle('on', b.dataset.bgm === st.bgm); });
  }

  function renderAll() {
    if (!state.proj) return;
    renderProjectSelect();
    applyStagePlan();
    renderTimeline();
    renderEditor();
    renderPlan();
    lastCapKey = '';
    pendingForce = true;
  }

  function setStyle(key, val) {
    if (!state.proj || state.proj.style[key] === val) return;
    state.proj.style[key] = val;
    lastCapKey = '';
    if (key === 'bgm') {
      if (state.playing) { stopAudio(); prepareAudio().then(function () { if (state.playing) startAudio(); }); }
      else { prepareAudio(); }
    }
    if (key === 'font') preloadFont(val);
    touch();
    renderEditor();
    renderPlan();
  }
  function preloadFont(id) {
    try {
      const f = fontById(id);
      if (document.fonts && document.fonts.load) document.fonts.load(f.w + ' 40px ' + f.css, '가나다 레몬 123 Aa').catch(function () { /* noop */ });
    } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------
     10-B. 기획 플래너 (플랫폼·레이아웃·세이프존·오디오·자동 초안)
     ------------------------------------------------------------ */
  const INFO_FIELDS = { infoStore: 'store', infoMenu: 'menu', infoPoint: 'point', infoSummary: 'summary', infoAddress: 'address', infoHours: 'hours', infoCta: 'cta', infoLink: 'link' };

  function buildPlanUI() {
    const ps = $('platformSeg');
    if (ps) ps.innerHTML = PLATFORMS.map(function (p) {
      return '<button type="button" data-platform="' + p.id + '"><b>' + escapeHtml(p.label) + '</b><small>' + escapeHtml(p.ratio) + '</small></button>';
    }).join('');
    const ls = $('lenSeg');
    if (ls) ls.innerHTML = [15, 30, 45, 60].map(function (s) {
      return '<button type="button" data-len="' + s + '">' + s + '초</button>';
    }).join('');
    const aus = $('audioSeg');
    if (aus) aus.innerHTML = AUDIO_MODES.map(function (a) {
      return '<button type="button" class="audio-btn" data-audio="' + a.id + '"><b>' + escapeHtml(a.label) + '</b><small>' + escapeHtml(a.sub) + '</small></button>';
    }).join('');
    const ms = $('moodSeg');
    if (ms) ms.innerHTML = MOODS.map(function (m) {
      return '<button type="button" data-mood="' + m.id + '">' + m.emo + ' ' + escapeHtml(m.label) + '</button>';
    }).join('');
  }

  function setToggle(id, on) {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  function renderPlan() {
    if (!state.proj) return;
    const pl = state.proj.plan;
    const pf = platformById(pl.platform);
    $('planFormatNow').textContent = pf.label + ' · ' + pf.ratio + ' · ' + pl.targetSec + '초';
    $('planRatioNow').textContent = pf.ratio;
    document.querySelectorAll('#platformSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.platform === pl.platform); });
    document.querySelectorAll('#lenSeg button').forEach(function (b) { b.classList.toggle('on', +b.dataset.len === +pl.targetSec); });
    const lc = $('lenCustom');
    if (lc && document.activeElement !== lc) lc.value = String(pl.targetSec);
    $('planTargetNow').textContent = pl.targetSec + '초';

    /* 목표 길이 미터 */
    const cur = total(), T = pl.targetSec;
    $('targetBar').style.width = clamp(T > 0 ? (cur / T) * 100 : 0, 0, 100).toFixed(1) + '%';
    $('targetInfo').textContent = '현재 타임라인 ' + cur.toFixed(1) + '초 · 목표 ' + T + '초';
    const diff = +(T - cur).toFixed(1);
    const gap = $('targetGap');
    gap.textContent = Math.abs(diff) < 0.05 ? '목표에 딱 맞아요!' : (diff > 0 ? diff + '초 더 필요해요' : Math.abs(diff) + '초 넘었어요');
    gap.className = Math.abs(diff) < 0.05 ? 'ok' : (diff > 0 ? '' : 'over');
    const exH = Math.round(720 * pf.h / pf.w);
    const hdH = Math.round(1080 * pf.h / pf.w);
    $('ratioHint').textContent = '내보내기 크기 720×' + exH + ' · 고화질 1080×' + hdH + ' 권장';
    const eh = $('exportHint');
    if (eh) eh.textContent = '브라우저 녹화는 720×' + exH + ' (' + pf.ratio + ') · 30fps 빠른 미리보기용이에요. 업로드용 고화질 1080×' + hdH + ' MP4는 ‘피클에게 MP4 추출 요청 복사’나 ‘기획 → 피클에게 제작 요청 복사’를 붙여넣어 주세요.';

    /* 레이아웃 · 토글 */
    document.querySelectorAll('#layoutSeg .layout-btn').forEach(function (b) { b.classList.toggle('on', b.dataset.layout === pl.layout); });
    $('layoutNow').textContent = pl.layout === 'blur' ? '풀프레임 + 블러 배경' : '꽉 채우기';
    setToggle('safeToggle', !!pl.safeZone);
    setToggle('subtitleToggle', pl.subtitles !== false);

    /* 오디오 · 무드 */
    document.querySelectorAll('#audioSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.audio === pl.audioMode); });
    $('audioNow').textContent = audioModeById(pl.audioMode).label;
    const md = moodOfBgm(state.proj.style.bgm);
    document.querySelectorAll('#moodSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.mood === md.id); });
    $('moodNow').textContent = md.label;

    /* 정보 입력칸 (타이핑 중인 칸은 건드리지 않음) */
    Object.keys(INFO_FIELDS).forEach(function (id) {
      const el = $(id);
      if (!el) return;
      const v = pl.info[INFO_FIELDS[id]] || '';
      if (document.activeElement !== el && el.value !== v) el.value = v;
    });
    renderCompactDraft();
  }

  function renderCompactDraft() {
    const box = $('draftOut');
    if (!box || !state.proj) return;
    const up = state.proj.plan.upload || { titles: [], desc: '', tags: '' };
    const has = (up.titles && up.titles.length) || up.desc || up.tags;
    box.hidden = !has;
    if (!has) return;
    $('draftTitles').innerHTML = (up.titles || []).map(function (t) {
      return '<li><span>' + escapeHtml(t) + '</span><button type="button" class="mini-btn" data-copy-title="' + escapeHtml(t) + '" aria-label="제목 복사">복사</button></li>';
    }).join('');
    $('draftDesc').textContent = up.desc || '';
    $('draftTags').textContent = up.tags || '';
  }

  function setPlan(patch) {
    if (!state.proj) return;
    const pl = state.proj.plan;
    Object.keys(patch).forEach(function (k) { pl[k] = patch[k]; });
    applyStagePlan();
    if ('layout' in patch || 'subtitles' in patch) { lastCutKey = ''; lastCapKey = ''; pendingForce = true; }
    if ('audioMode' in patch) {
      if (state.playing) { if (audioAllowed()) startAudio(); else stopAudio(); }
    }
    touch();
    renderTimeline();
    renderEditor();
    renderPlan();
  }

  function snapshotCuts() {
    return { order: state.proj.order.slice(), cuts: JSON.parse(JSON.stringify(state.proj.cuts)) };
  }
  function restoreCuts(snap) {
    if (!state.proj) return;
    state.proj.order = snap.order.slice();
    state.proj.cuts = JSON.parse(JSON.stringify(snap.cuts));
    if (state.proj.order.indexOf(state.selId) < 0) state.selId = state.proj.order[0] || null;
    clampElapsed(); lastCutKey = ''; lastCapKey = ''; pendingForce = true;
    touch(); renderAll();
  }

  function fitToTarget() {
    if (!state.proj) return;
    const ids = state.proj.order.slice(), n = ids.length;
    if (!n) { toast('컷이 없어 먼저 사진·영상을 추가해 주세요'); return; }
    const T = state.proj.plan.targetSec;
    const minT = +(n * 0.5).toFixed(1), maxT = +(n * 5).toFixed(1);
    if (T < minT - 0.01 || T > maxT + 0.01) {
      toast('컷 ' + n + '개로는 ' + minT + '~' + maxT + '초까지만 맞출 수 있어요');
      return;
    }
    const cur = total();
    if (cur <= 0) return;
    const before = snapshotCuts();
    const want = Math.round(T * 10);
    const ds = ids.map(function (id) { return Math.round(clamp(state.proj.cuts[id].dur * T / cur, 0.5, 5) * 10); });
    let sum = ds.reduce(function (a, b) { return a + b; }, 0), guard = 0;
    while (sum !== want && guard++ < 6000) {
      if (sum < want) {
        let bi = -1, bv = 1e9;
        for (let i = 0; i < n; i++) { if (ds[i] < 50 && ds[i] < bv) { bv = ds[i]; bi = i; } }
        if (bi < 0) break;
        ds[bi]++; sum++;
      } else {
        let bi = -1, bv = -1;
        for (let i = 0; i < n; i++) { if (ds[i] > 5 && ds[i] > bv) { bv = ds[i]; bi = i; } }
        if (bi < 0) break;
        ds[bi]--; sum--;
      }
    }
    if (sum !== want) { toast('목표 길이에 맞추지 못했어요'); return; }
    ids.forEach(function (id, i) { state.proj.cuts[id].dur = +(ds[i] / 10).toFixed(1); });
    clampElapsed(); lastCutKey = ''; lastCapKey = ''; pendingForce = true;
    touch(); renderAll();
    toast('목표 길이 ' + T + '초에 맞췄어요 ⏱', '되돌리기', function () { restoreCuts(before); toast('컷 길이를 되돌렸어요'); });
  }

  function buildPlanDrafts(pl) {
    const info = pl.info || {};
    const store = String(info.store || '').trim();
    const menu = String(info.menu || '').trim();
    const point = String(info.point || '').trim();
    const address = String(info.address || '').trim();
    const hours = String(info.hours || '').trim();
    const summary = String(info.summary || '').trim();
    const cta = String(info.cta || '').trim();
    const N = state.proj.order.length;

    const badge = store ? '📍 ' + store : '';
    const cardLines = [];
    if (store) cardLines.push('🏠 ' + store);
    if (menu) cardLines.push('🍽 ' + menu);
    if (address) cardLines.push('📍 ' + address);
    if (hours) cardLines.push('🕒 ' + hours);
    const card = cardLines.join('\n');

    const caps = [];
    if (summary) caps.push(summary); else if (store) caps.push(store + ' 다녀왔어요!');
    if (menu) caps.push('대표 메뉴 ' + menu);
    if (point) caps.push(point);
    if (address) caps.push('📍 ' + address);
    if (hours) caps.push('🕒 ' + hours);
    if (cta) caps.push(cta);
    const M = caps.length;
    const slots = [];
    for (let z = 0; z < N; z++) slots.push(null);
    if (N > 0 && M > 0) {
      if (M <= N) {
        for (let i = 0; i < M; i++) {
          const idx = M === 1 ? 0 : Math.round(i * (N - 1) / (M - 1));
          slots[idx] = clipText(caps[i], 90);
        }
      } else {
        slots[0] = clipText(caps[0], 90);
        if (N > 1) slots[N - 1] = clipText(caps[M - 1], 90);
        for (let i = 1; i < N - 1; i++) {
          const ci = 1 + Math.round((i / (N - 1)) * (M - 2));
          slots[i] = clipText(caps[Math.min(M - 2, ci)], 90);
        }
      }
    }
    const note = [address, hours].filter(Boolean).join(' · ');
    return { badge: badge, card: card, slots: slots, note: note };
  }

  function buildUploadCopy(pl) {
    const info = pl.info || {};
    const pf = platformById(pl.platform);
    const store = String(info.store || '').trim();
    const menu = String(info.menu || '').trim();
    const point = String(info.point || '').trim();
    const address = String(info.address || '').trim();
    const hours = String(info.hours || '').trim();
    const summary = String(info.summary || '').trim();
    const cta = String(info.cta || '').trim();
    const link = String(info.link || '').trim();
    const base = store || state.proj.name;

    const cands = [];
    if (summary) cands.push(store ? '[' + store + '] ' + summary : summary);
    if (store && menu) cands.push(store + ' ' + menu + ' 솔직 후기');
    else if (menu) cands.push(menu + ' 솔직 후기');
    if (point) cands.push((store ? store + ' — ' : '') + point);
    if (store && address) cands.push(store + ' 위치·영업시간 총정리');
    cands.push(base + ' 다녀왔어요');
    cands.push(base + ' 릴스');
    const titles = [];
    for (let i = 0; i < cands.length && titles.length < 3; i++) {
      const t = clipText(cands[i], 70);
      if (t && titles.indexOf(t) < 0) titles.push(t);
    }

    const dl = [];
    if (summary) dl.push(summary);
    if (point) dl.push('👉 포인트: ' + point);
    if (menu) dl.push('🍽 대표 메뉴: ' + menu);
    if (address) dl.push('📍 위치: ' + address);
    if (hours) dl.push('🕒 영업시간: ' + hours);
    if (link) dl.push('🔗 ' + link);
    if (cta) dl.push(cta);
    const desc = dl.join('\n') || (state.proj.name + ' 릴스');

    const tags = [pf.tag];
    const addTag = function (t) { if (t && t.length > 1 && tags.indexOf(t) < 0) tags.push(t); };
    if (store) addTag('#' + store.replace(/[\s#.,!?~'"()\[\]{}·\/\\-]+/g, ''));
    if (address) {
      address.split(/\s+/).forEach(function (tok) {
        if (/(시|군|구|동|읍|면)$/.test(tok)) addTag('#' + tok.replace(/[^\w가-힣]/g, ''));
      });
    }
    addTag('#맛집'); addTag('#먹방');
    return { titles: titles, desc: desc, tags: tags.slice(0, 8).join(' ') };
  }

  function makePlanDraft() {
    if (!state.proj) return;
    const pl = state.proj.plan;
    const info = pl.info || {};
    if (!String(info.store || '').trim() && !String(info.summary || '').trim() && !String(info.menu || '').trim()) {
      toast('가게명이나 한 줄 요약을 먼저 입력해 주세요');
      try { $('infoStore').focus(); } catch (e) { /* noop */ }
      return;
    }
    if (!state.proj.order.length) { toast('컷을 먼저 추가해 주세요'); return; }
    const before = snapshotCuts();
    const drafts = buildPlanDrafts(pl);
    const N = state.proj.order.length;
    state.proj.order.forEach(function (id, i) {
      const c = state.proj.cuts[id];
      if (drafts.slots[i] != null) c.text = drafts.slots[i];
      c.badge = drafts.badge;
      if (i >= N - Math.min(2, N)) {
        if (drafts.card) c.card = drafts.card;
        if (drafts.note) c.note = drafts.note;
      } else {
        c.card = '';
      }
    });
    pl.upload = buildUploadCopy(pl);
    clampElapsed(); lastCutKey = ''; lastCapKey = ''; pendingForce = true;
    touch(); renderAll();
    toast('자막 · 정보 카드 · 업로드 초안을 만들었어요 ✨', '되돌리기', function () {
      restoreCuts(before);
      if (state.proj) { state.proj.plan.upload = { titles: [], desc: '', tags: '' }; touch(); renderAll(); }
      toast('초안 배치를 되돌렸어요');
    });
  }

  function planRequestText() {
    const p = state.proj, pl = p.plan, pf = platformById(pl.platform);
    const md = moodOfBgm(p.style.bgm);
    const am = audioModeById(pl.audioMode);
    const i = pl.info;
    const exH = Math.round(720 * pf.h / pf.w);
    const hdH = Math.round(1080 * pf.h / pf.w);
    const posLbl = (POSES.find(function (x) { return x[0] === p.style.pos; }) || ['', ''])[1];
    const boxLbl = (BOXES.find(function (x) { return x[0] === p.style.box; }) || ['', ''])[1];
    const L = [];
    L.push('피클아, 워릿 릴스 에디터 「' + p.name + '」에 담긴 기획안대로 영상을 기획·제작해 줘.');
    L.push('');
    L.push('[기획 요약]');
    L.push('- 플랫폼: ' + pf.label + ' (' + pf.ratio + ') · 목표 길이 ' + pl.targetSec + '초 (현재 타임라인 ' + total().toFixed(1) + '초 · ' + p.order.length + '컷)');
    L.push('- 화면: ' + (pl.layout === 'blur' ? '풀프레임 + 블러 배경 (Blur Fill) — 원본이 잘리지 않게 가운데, 배경은 은은한 블러' : '꽉 채우기 (Crop)'));
    L.push('- 오디오 모드: ' + am.label + (am.sub ? ' (' + am.sub + ')' : '') + ' · BGM 무드: ' + md.label + ' (' + bgmById(p.style.bgm).title + ')');
    L.push('- 자막: ' + (pl.subtitles !== false ? '표시' : '숨김') + ' · 글씨체 ' + fontById(p.style.font).ko + ' · 크기 ' + SIZES[p.style.size].label + ' · 위치 ' + posLbl + ' · 스타일 ' + boxLbl);
    L.push('- 세이프존 가이드: ' + (pl.safeZone ? '켜짐 (' + pf.label + ' 기준 상단 ' + Math.round(pf.safe.top * 100) + '% · 하단 ' + Math.round(pf.safe.bottom * 100) + '% · 우측 ' + Math.round(pf.safe.right * 100) + '% 여백)' : '꺼짐'));
    L.push('- 내보내기 크기: 브라우저 720×' + exH + ' · 고화질 1080×' + hdH + ' (30fps)');
    L.push('');
    L.push('[가게·메뉴 정보]');
    L.push('- 가게명/주제: ' + (i.store || '(미입력)'));
    L.push('- 대표 메뉴·가격: ' + (i.menu || '(미입력)'));
    L.push('- 포인트: ' + (i.point || '(미입력)'));
    L.push('- 주소/위치: ' + (i.address || '(미입력)'));
    L.push('- 영업시간/휴무: ' + (i.hours || '(미입력)'));
    L.push('- 한 줄 요약: ' + (i.summary || '(미입력)'));
    L.push('- CTA: ' + (i.cta || '(미입력)'));
    L.push('- 참고 링크: ' + (i.link || '(없음)'));
    L.push('');
    L.push('[업로드 초안]');
    if (pl.upload.titles && pl.upload.titles.length) L.push('제목 후보: ' + pl.upload.titles.map(function (t, k) { return (k + 1) + ') ' + t; }).join(' / '));
    if (pl.upload.desc) L.push('설명란:\n' + pl.upload.desc);
    if (pl.upload.tags) L.push('해시태그: ' + pl.upload.tags);
    if (!pl.upload.titles.length && !pl.upload.desc && !pl.upload.tags) L.push('(아직 초안 없음 — ‘초안 만들기’를 누르면 채워져요)');
    L.push('');
    L.push('[컷 구성]');
    L.push(cutSummaryLines());
    L.push('');
    L.push('[프로젝트 JSON]');
    L.push(JSON.stringify(shareProject()));
    return L.join('\n');
  }

  function selectCut(id, jump) {
    if (!state.proj || !state.proj.cuts[id]) return;
    state.selId = id;
    if (jump) seekToCutStart(id);
    renderTimeline(); renderEditor();
  }

  function moveCut(id, dir) {
    const order = state.proj.order;
    const i = order.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    /* 순서가 바뀌면 그 컷이 선택된 채로 시작 위치로 이동 */
    state.selId = id;
    seekToCutStart(id);
    touch(); renderTimeline(); renderEditor();
  }

  function deleteCut(id) {
    const order = state.proj.order;
    const i = order.indexOf(id);
    if (i < 0) return;
    const removed = state.proj.cuts[id];
    order.splice(i, 1);
    delete state.proj.cuts[id];
    state.selId = order[Math.min(i, order.length - 1)] || null;
    clampElapsed(); lastCutKey = ''; lastCapKey = ''; pendingForce = true;
    touch(); renderAll();
    toast('컷을 삭제했어요', '되돌리기', function () {
      if (!state.proj || state.proj.cuts[id]) return;
      state.proj.cuts[id] = removed;
      state.proj.order.splice(Math.min(i, state.proj.order.length), 0, id);
      state.selId = id;
      touch(); renderAll();
      toast('컷을 되돌렸어요 🍋');
    });
  }

  function nextCutId() { return 'u' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10); }

  function addCut(cut, opts) {
    opts = opts || {};
    if (!state.proj) return null;
    const id = nextCutId();
    state.proj.cuts[id] = normalizeCut(cut);
    let at = -1;
    if (opts.afterSel !== false && state.selId) at = state.proj.order.indexOf(state.selId);
    if (at < 0) at = state.proj.order.length - 1;
    state.proj.order.splice(at + 1, 0, id);
    state.selId = id;
    seekToCutStart(id);
    touch(); renderAll();
    return id;
  }

  /* ------------------------------------------------------------
     11. 사진 · 영상 추가 (파일 선택 / 드래그 앤 드롭)
     ------------------------------------------------------------ */
  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter(function (f) { return /^image\//.test(f.type) || /^video\//.test(f.type); });
    if (!files.length) { toast('사진이나 영상 파일만 넣을 수 있어요'); return; }
    let added = 0, failed = 0, vids = 0;
    for (let k = 0; k < files.length; k++) {
      const f = files[k];
      try {
        if (f.type.indexOf('image/') === 0) {
          const dataUrl = await compressImageFile(f);
          if (!dataUrl) { failed++; continue; }
          addCut({ kind: 'image', media: dataUrl, poster: '', dur: 2.0, text: '', note: '' });
          added++;
        } else {
          const r = await prepareLocalVideo(f);
          localBlobs.add(r.url);
          addCut({ kind: 'video', media: r.url, poster: r.poster, dur: 2.0, text: '', note: '', localOnly: true });
          added++; vids++;
        }
      } catch (e) { failed++; }
    }
    if (added) {
      toast(added + '개를 타임라인에 추가했어요' + (vids ? ' · 영상은 이 기기에서만 재생돼요' : '') + (failed ? ' · ' + failed + '개는 열 수 없었어요' : ''));
    } else { toast('사진을 열 수 없었어요. JPG·PNG·HEIC 등 브라우저가 읽는 형식인지 확인해 주세요'); }
    $('fileInput').value = '';
  }

  /* ------------------------------------------------------------
     12. 캔버스 내보내기 (MediaRecorder)
     ------------------------------------------------------------ */
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    const out = [];
    String(text).split('\n').forEach(function (para) {
      if (!para.trim()) { out.push(''); return; }
      const words = para.split(' ');
      let line = '';
      words.forEach(function (w) {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width <= maxW) { line = test; return; }
        if (line) { out.push(line); line = ''; }
        if (ctx.measureText(w).width <= maxW) { line = w; return; }
        /* 너무 긴 단어는 글자 단위로 */
        let cur = '';
        for (const ch of w) {
          if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; }
          else cur += ch;
        }
        line = cur;
      });
      if (line) out.push(line);
    });
    return out.length ? out : [''];
  }

  function drawCoverTo(ctx, src, sw, sh, dx, dy, dw, dh, zoom) {
    if (!sw || !sh) return false;
    const sr = sw / sh, tr = dw / dh;
    let cw, ch;
    if (sr > tr) { ch = sh / zoom; cw = ch * tr; } else { cw = sw / zoom; ch = cw / tr; }
    const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
    try { ctx.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh); return true; } catch (e) { return false; }
  }
  function drawCoverSource(ctx, src, sw, sh, W, H, zoom) {
    return drawCoverTo(ctx, src, sw, sh, 0, 0, W, H, zoom);
  }
  function drawContainSource(ctx, src, sw, sh, W, H, zoom) {
    if (!sw || !sh) return false;
    const sr = sw / sh, tr = W / H;
    let dw, dh;
    if (sr > tr) { dw = W * zoom; dh = dw / sr; } else { dh = H * zoom; dw = dh * sr; }
    const dx = (W - dw) / 2, dy = (H - dh) / 2;
    try { ctx.drawImage(src, dx, dy, dw, dh); return true; } catch (e) { return false; }
  }
  /* layout: 'crop' = 꽉 채우기, 'blur' = 풀프레임 + 블러 배경 */
  function drawMediaSource(ctx, src, sw, sh, W, H, zoom, layout) {
    if (!sw || !sh) return false;
    if (layout !== 'blur') return drawCoverSource(ctx, src, sw, sh, W, H, zoom);
    /* 1) 배경: 넘치게 채워 블러 */
    ctx.save();
    try { if ('filter' in ctx) ctx.filter = 'blur(' + Math.max(10, Math.round(W * 0.028)) + 'px)'; } catch (e) { /* noop */ }
    const m = W * 0.06;
    drawCoverTo(ctx, src, sw, sh, -m, -m, W + m * 2, H + m * 2, 1);
    ctx.restore();
    /* 2) 은은한 어둠 베일 */
    ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.fillRect(0, 0, W, H);
    /* 3) 가운데 원본 그대로 (안 잘림) */
    return drawContainSource(ctx, src, sw, sh, W, H, zoom);
  }

  function drawBadge(ctx, W, H, S, cut) {
    const text = (cut.badge || '').trim();
    if (!text) return;
    const fs = 14 * S;
    ctx.font = '800 ' + fs + 'px ' + "'Pretendard Variable', Pretendard, sans-serif";
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const maxW = W * 0.72;
    let label = text;
    if (ctx.measureText(label).width > maxW - fs * 1.6) {
      while (label.length > 2 && ctx.measureText(label + '…').width > maxW - fs * 1.6) label = label.slice(0, -1);
      label += '…';
    }
    const tw = ctx.measureText(label).width;
    const padX = fs * 0.72, h = fs * 2.06;
    const x = W * 0.05, y = H * 0.11;
    roundRect(ctx, x, y, tw + padX * 2, h, h / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = Math.max(1, fs * 0.07); ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, x + padX, y + h / 2 + fs * 0.02);
  }

  function drawInfoCard(ctx, W, H, S, cut) {
    const text = (cut.card || '').trim();
    if (!text) return;
    const fs = 16 * S;
    ctx.font = '700 ' + fs + 'px ' + "'Pretendard Variable', Pretendard, sans-serif";
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const padX = fs * 0.85, padY = fs * 0.72, lineH = fs * 1.5;
    const maxW = W * 0.8;
    const lines = wrapLines(ctx, text, maxW - padX * 2);
    let mw = 0;
    lines.forEach(function (l) { mw = Math.max(mw, ctx.measureText(l).width); });
    const bw = Math.min(maxW, Math.max(mw, fs * 2) + padX * 2);
    const bh = lines.length * lineH + padY * 2;
    const x = (W - bw) / 2, y = H * 0.42 - bh / 2;
    roundRect(ctx, x, y, bw, bh, fs * 0.7);
    ctx.fillStyle = 'rgba(255,252,240,0.95)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,77,0.92)'; ctx.lineWidth = Math.max(1.5, fs * 0.1); ctx.stroke();
    ctx.fillStyle = '#15171A';
    lines.forEach(function (l, i) { ctx.fillText(l, W / 2, y + padY + lineH * i + lineH / 2); });
  }

  function drawCaption(ctx, W, H, S, cut, st, font, showText) {
    const text = showText === false ? '' : (cut.text || '').trim();
    if (text) {
      const fs = SIZES[st.size].px * S;
      ctx.font = font.w + ' ' + fs + 'px ' + font.css;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const lineH = fs * 1.24, padX = fs * 0.6, padY = fs * 0.34;
      const maxBoxW = W * 0.86;
      const boxed = st.box !== 'outline';
      const textMaxW = maxBoxW - (boxed ? padX * 2 : 0);
      const lines = wrapLines(ctx, text, textMaxW);
      let maxLine = 0;
      lines.forEach(function (l) { maxLine = Math.max(maxLine, ctx.measureText(l).width); });
      const blockH = lines.length * lineH + (boxed ? padY * 2 : 0);
      const blockW = Math.min(maxBoxW, maxLine + (boxed ? padX * 2 : 0));
      const cx = W / 2;
      let top;
      if (st.pos === 'top') top = H * 0.09;
      else if (st.pos === 'mid') top = H * 0.45 - blockH / 2;
      else top = H * 0.80 - blockH;

      if (boxed) {
        const bg = st.box === 'dark' ? 'rgba(10,10,12,0.62)' : st.box === 'white' ? '#FFFFFF' : '#FFE14D';
        roundRect(ctx, cx - blockW / 2, top, blockW, blockH, fs * 0.42);
        ctx.fillStyle = bg; ctx.fill();
        ctx.fillStyle = st.box === 'dark' ? '#FFFFFF' : '#15171A';
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#000000';
        ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.11; ctx.miterLimit = 2;
      }
      lines.forEach(function (l, i) {
        const y = top + (boxed ? padY : 0) + lineH * i + lineH / 2;
        if (l) {
          if (!boxed) ctx.strokeText(l, cx, y);
          ctx.fillText(l, cx, y);
        }
      });
    }
    /* 하단 작은 고지 */
    const note = (cut.note || '').trim();
    if (note) {
      const fsN = NOTE_PX * S;
      ctx.font = '500 ' + fsN + 'px ' + "'Pretendard Variable', Pretendard, sans-serif";
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const padN = fsN * 0.62, lineH = fsN * 1.32;
      const maxW = W * 0.86 - padN * 2;
      const lines = wrapLines(ctx, note, maxW);
      let mw = 0; lines.forEach(function (l) { mw = Math.max(mw, ctx.measureText(l).width); });
      const bw = Math.min(W * 0.92, Math.max(mw, ctx.measureText(note).width > maxW ? mw : ctx.measureText(note).width) + padN * 2);
      const bh = lines.length * lineH + fsN * 0.42;
      const bottomY = H * 0.954;
      roundRect(ctx, W / 2 - bw / 2, bottomY - bh, bw, bh, fsN * 0.5);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      lines.forEach(function (l, i) { ctx.fillText(l, W / 2, bottomY - bh + fsN * 0.21 + lineH * i + lineH / 2); });
    }
  }

  function drawFrameAt(ctx, W, H, t, ex) {
    const S = W / 540;
    const order = state.proj.order, cuts = state.proj.cuts;
    let acc = 0, idx = order.length - 1, local = 0;
    for (let i = 0; i < order.length; i++) {
      const d = cuts[order[i]].dur;
      if (t < acc + d || i === order.length - 1) { idx = i; local = clamp(t - acc, 0, d); break; }
      acc += d;
    }
    const id = order[idx], cut = cuts[id];
    const st = state.proj.style;
    const font = fontById(st.font);
    const pl = planOf();
    const blur = pl.layout === 'blur';

    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const p = cut.dur > 0 ? clamp(local / cut.dur, 0, 1) : 0;
    const ease = p * p * (3 - 2 * p);
    const zoom = 1 + 0.06 * ease;

    if (cut.kind === 'image') {
      const im = imgEls.get(cut.media);
      if (im) drawMediaSource(ctx, im, im.naturalWidth, im.naturalHeight, W, H, zoom, pl.layout);
    } else {
      const playable = cut.media && !isUnavailable(cut);
      let drew = false;
      if (playable) {
        if (ex.vidId !== id) {
          if (ex.vid) { try { ex.vid.pause(); } catch (e) { /* noop */ } }
          const v = ex.vids[id];
          ex.vid = v || null; ex.vidId = id;
          if (v) {
            try { v.currentTime = 0; } catch (e) { /* noop */ }
            const pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* noop */ });
          }
        }
        if (ex.vid && ex.vid.readyState >= 2 && ex.vid.videoWidth) {
          drew = drawMediaSource(ctx, ex.vid, ex.vid.videoWidth, ex.vid.videoHeight, W, H, 1, pl.layout);
        }
      }
      if (!drew) {
        const posterIm = cut.poster ? imgEls.get(cut.poster) : null;
        if (posterIm) drawMediaSource(ctx, posterIm, posterIm.naturalWidth, posterIm.naturalHeight, W, H, 1, pl.layout);
        else {
          ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = '600 ' + (18 * S) + 'px sans-serif';
          ctx.fillText('영상 미리보기 없음', W / 2, H / 2);
        }
      }
    }

    drawBadge(ctx, W, H, S, cut);
    drawInfoCard(ctx, W, H, S, cut);
    drawCaption(ctx, W, H, S, cut, st, font, pl.subtitles !== false);
  }

  function pickMime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    const cands = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'];
    for (let i = 0; i < cands.length; i++) { try { if (MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) { /* noop */ } }
    return '';
  }

  function showExportProgress(on, label, pct) {
    const box = $('exportProgress');
    box.classList.toggle('on', !!on);
    if (on) {
      $('epLabel').textContent = label || '굽는 중…';
      $('epPct').textContent = Math.round(pct || 0) + '%';
      $('epBar').style.width = Math.round(pct || 0) + '%';
    }
  }

  async function runExport(W, H, FPS) {
    const T = total();
    const font = fontById(state.proj.style.font);
    /* 폰트·이미지 미리 불러오기 */
    try { if (document.fonts && document.fonts.load) await document.fonts.load(font.w + ' ' + Math.round(SIZES[state.proj.style.size].px * (W / 540)) + 'px ' + font.css, '가나다 레몬 123 Aa'); } catch (e) { /* noop */ }
    for (let i = 0; i < state.proj.order.length; i++) {
      const c = state.proj.cuts[state.proj.order[i]];
      if (c.kind === 'image' && c.media) await loadImg(c.media);
      if (c.poster) await loadImg(c.poster);
    }
    if (state.exportCancel) return;

    ensureAudioGraph();
    if (actx && actx.state === 'suspended') { try { await actx.resume(); } catch (e) { /* noop */ } }
    const tr = bgmTrack();
    let useAudio = tr.id !== 'none' && audioAllowed();
    if (useAudio) await prepareAudio();
    if (useAudio && !audio.src) useAudio = false;

    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { alpha: false });
    if (!cv.captureStream) throw new Error('captureStream 미지원');
    const stream = cv.captureStream(FPS);

    if (useAudio && aDest && aGain) {
      try { const at = aDest.stream.getAudioTracks()[0]; if (at) stream.addTrack(at); } catch (e) { /* noop */ }
    }
    const mime = pickMime();
    const opts = { videoBitsPerSecond: 4500000 };
    if (mime) opts.mimeType = mime;
    if (useAudio) opts.audioBitsPerSecond = 128000;
    let rec;
    try { rec = new MediaRecorder(stream, opts); }
    catch (e) { rec = new MediaRecorder(stream); }
    const chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise(function (res) { rec.onstop = res; });

    /* 영상 컷 미리 준비 */
    const ex = { vid: null, vidId: null, vids: {} };
    showExportProgress(true, '영상 컷 준비 중…', 0);
    for (let i = 0; i < state.proj.order.length; i++) {
      const id = state.proj.order[i], c = state.proj.cuts[id];
      if (c.kind === 'video' && c.media && !isUnavailable(c)) {
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = c.media;
        v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none';
        document.body.appendChild(v);
        await new Promise(function (res) {
          let done = false;
          const ok = function () { if (!done) { done = true; res(); } };
          v.addEventListener('loadeddata', ok, { once: true });
          v.addEventListener('error', ok, { once: true });
          try { v.load(); } catch (e) { ok(); }
          setTimeout(ok, 2500);
        });
        ex.vids[id] = v;
      }
    }
    if (state.exportCancel) { Object.keys(ex.vids).forEach(function (k) { try { ex.vids[k].remove(); } catch (e) { /* noop */ } }); return; }

    let audioConnected = false;
    if (useAudio && aGain && aDest) {
      try { aGain.connect(aDest); audioConnected = true; } catch (e) { /* noop */ }
    }
    showExportProgress(true, '굽는 중…', 0);
    try { rec.start(120); } catch (e) { /* noop */ }
    if (useAudio) {
      try { audio.currentTime = 0; const pr = audio.play(); if (pr && pr.catch) pr.catch(function () { /* noop */ }); } catch (e) { /* noop */ }
    }

    const t0 = performance.now();
    await new Promise(function (resolve) {
      function step() {
        if (state.exportCancel) { resolve(); return; }
        const t = (performance.now() - t0) / 1000;
        const tt = Math.min(t, Math.max(0, T - 0.001));
        try { drawFrameAt(ctx, W, H, tt, ex); } catch (e) { /* noop */ }
        showExportProgress(true, '굽는 중…', Math.min(100, Math.round((t / T) * 100)));
        if (t >= T) { resolve(); return; }
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });

    try { rec.stop(); } catch (e) { /* noop */ }
    await stopped;
    if (ex.vid) { try { ex.vid.pause(); } catch (e) { /* noop */ } }
    Object.keys(ex.vids).forEach(function (k) { try { ex.vids[k].pause(); ex.vids[k].remove(); } catch (e) { /* noop */ } });
    if (audioConnected && aGain && aDest) { try { aGain.disconnect(aDest); } catch (e) { /* noop */ } }
    try { audio.pause(); audio.currentTime = 0; } catch (e) { /* noop */ }

    if (state.exportCancel) { toast('내보내기를 취소했어요'); return; }
    const blob = new Blob(chunks, { type: mime || 'video/webm' });
    if (!blob.size) throw new Error('녹화된 데이터가 비어 있어요');
    const ext = (mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    const name = 'worit-reels-' + state.pid + '-' + nowStamp() + '.' + ext;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* noop */ } }, 90000);
    toast('영상 내보내기 완료! ' + name + ' (' + (blob.size / 1048576).toFixed(1) + 'MB)');
  }

  function exportVideo() {
    if (state.exporting) return;
    if (!window.MediaRecorder) {
      toast('이 브라우저는 영상 내보내기를 지원하지 않아요. ‘피클에게 MP4 추출 요청 복사’를 이용해 주세요');
      return;
    }
    if (total() <= 0) { toast('내보낼 컷이 없어요'); return; }
    setPlaying(false);
    state.exporting = true; state.exportCancel = false;
    $('exportBtn').disabled = true; $('copyPromptBtn').disabled = true; $('copyJsonBtn').disabled = true;
    showExportProgress(true, '준비 중…', 0);
    const pf = platformById(planOf().platform);
    const W = 720, H = Math.round(W * pf.h / pf.w), FPS = 30;
    runExport(W, H, FPS).catch(function (err) {
      console.error(err);
      toast('내보내기에 실패했어요: ' + ((err && err.message) || err));
    }).finally(function () {
      state.exporting = false;
      $('exportBtn').disabled = false; $('copyPromptBtn').disabled = false; $('copyJsonBtn').disabled = false;
      showExportProgress(false);
    });
  }

  /* ------------------------------------------------------------
     13. 복사 (JSON · 피클에게 추출 요청)
     ------------------------------------------------------------ */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      const ok = document.execCommand('copy');
      ta.remove(); return ok;
    } catch (e) { return false; }
  }

  function shareProject() {
    const p = state.proj;
    const cuts = {};
    p.order.forEach(function (id) {
      const c = p.cuts[id];
      const media = (c.media || '').indexOf('data:') === 0 ? '(기기에서 추가한 사진 — data URL 생략)'
        : (c.media || '').indexOf('blob:') === 0 ? '(이 기기에서만 재생되는 영상)'
        : (c.media || '');
      const poster = (c.poster || '').indexOf('data:') === 0 ? '' : (c.poster || '');
      cuts[id] = { kind: c.kind, media: media, poster: poster, dur: +(+(c.dur || 0)).toFixed(1), text: c.text || '', note: c.note || '', badge: c.badge || '', card: c.card || '' };
    });
    const pl = p.plan;
    const pf = platformById(pl.platform);
    return {
      id: p.id, name: p.name, totalSec: +total().toFixed(1), order: p.order.slice(), cuts: cuts,
      style: { font: fontById(p.style.font).en, fontKo: fontById(p.style.font).ko, size: p.style.size, pos: p.style.pos, box: p.style.box, bgm: bgmById(p.style.bgm).title },
      plan: {
        platform: pf.label, ratio: pf.ratio, targetSec: pl.targetSec,
        layout: pl.layout === 'blur' ? 'blur_fill' : 'crop', safeZone: !!pl.safeZone, subtitles: pl.subtitles !== false,
        audioMode: audioModeById(pl.audioMode).label, bgmMood: moodOfBgm(p.style.bgm).label,
        info: JSON.parse(JSON.stringify(pl.info)), upload: JSON.parse(JSON.stringify(pl.upload))
      },
      updatedAt: p.updatedAt || Date.now(), by: p.by || ''
    };
  }

  function cutSummaryLines() {
    const p = state.proj;
    return p.order.map(function (id, i) {
      const c = p.cuts[id];
      return (i + 1) + '. [' + (+c.dur).toFixed(1) + '초] ' + (c.kind === 'video' ? '영상 ' : '사진 ') + (c.media || '(빈 컷)') +
        (c.text ? ' — 자막: "' + c.text + '"' : '') + (c.badge ? ' / 배지: "' + c.badge + '"' : '') +
        (c.card ? ' / 카드: "' + c.card.replace(/\n/g, ' | ') + '"' : '') + (c.note ? ' / 고지: "' + c.note + '"' : '');
    }).join('\n');
  }

  function promptText() {
    const p = state.proj;
    const pl = p.plan;
    const pf = platformById(pl.platform);
    const f = fontById(p.style.font);
    const sizeLbl = SIZES[p.style.size].label, posLbl = (POSES.find(function (x) { return x[0] === p.style.pos; }) || ['', ''])[1];
    const boxLbl = (BOXES.find(function (x) { return x[0] === p.style.box; }) || ['', ''])[1];
    const hdH = Math.round(1080 * pf.h / pf.w);
    return '피클아, 워릿 릴스 에디터에서 편집한 「' + p.name + '」 그대로 고화질 MP4(1080×' + hdH + ' · 30fps)로 뽑아 줘.\n' +
      '- 프로젝트: ' + p.id + ' · 총 ' + total().toFixed(1) + '초 · ' + p.order.length + '컷\n' +
      '- 플랫폼: ' + pf.label + ' (' + pf.ratio + ') · 목표 ' + pl.targetSec + '초 · 화면: ' + (pl.layout === 'blur' ? '풀프레임 + 블러 배경' : '꽉 채우기') + ' · 오디오: ' + audioModeById(pl.audioMode).label + ' · 자막: ' + (pl.subtitles !== false ? '표시' : '숨김') + '\n' +
      '- 글씨체: ' + f.ko + ' (' + f.en + ') · 크기: ' + sizeLbl + ' · 위치: ' + posLbl + ' · 스타일: ' + boxLbl + ' · BGM: ' + bgmById(p.style.bgm).title + '\n' +
      '- 파일: work/worit-studio/reels/media/ (또는 https://kongbusy210.github.io/worit-studio/reels/)\n\n' +
      '[컷 구성]\n' + cutSummaryLines() + '\n\n' +
      '[프로젝트 JSON]\n' + JSON.stringify(shareProject());
  }

  /* ------------------------------------------------------------
     14. 이벤트 연결
     ------------------------------------------------------------ */
  function setTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tabbar button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
    document.querySelectorAll('.col-right .panel').forEach(function (p) { p.classList.toggle('active', p.dataset.panel === tab); });
  }

  function bindEvents() {
    bindToastAction();

    /* 플레이어 */
    $('playBtn').addEventListener('click', function () { setPlaying(!state.playing); });
    $('seek').addEventListener('input', function () { seekTo(num(this.value, 0)); });
    $('prevCutBtn').addEventListener('click', function () { jumpCut(-1); });
    $('nextCutBtn').addEventListener('click', function () { jumpCut(1); });
    stage.addEventListener('click', function () { setPlaying(!state.playing); });

    /* 타임라인 */
    $('cutList').addEventListener('click', function (e) {
      const row = e.target.closest('.cut-item');
      if (!row) return;
      const id = row.dataset.id;
      const act = e.target.closest('button[data-act]');
      if (act) {
        e.stopPropagation();
        const a = act.dataset.act;
        if (a === 'up') moveCut(id, -1);
        else if (a === 'down') moveCut(id, 1);
        else if (a === 'del') deleteCut(id);
        return;
      }
      selectCut(id, true);
    });
    $('cutList').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.cut-item');
      if (!row || e.target.closest('button')) return;
      e.preventDefault();
      selectCut(row.dataset.id, true);
    });

    /* 추가 버튼 */
    $('addPhotoBtn').addEventListener('click', function () { $('fileInput').accept = 'image/*'; $('fileInput').click(); });
    $('addVideoBtn').addEventListener('click', function () { $('fileInput').accept = 'video/*'; $('fileInput').click(); });
    $('fileInput').addEventListener('change', function (e) { handleFiles(e.target.files); });
    $('addBlankBtn').addEventListener('click', function () { addCut({ kind: 'image', media: '', poster: '', dur: 1.5, text: '', note: '' }); toast('빈 컷을 추가했어요 — 사진·영상을 넣어 보세요'); });

    /* 선택한 컷 편집 */
    $('cutText').addEventListener('input', function () {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.text = this.value;
      $('cutTextLen').textContent = this.value.length + ' / 90';
      lastCapKey = '';
      touch(); renderTimelineSoon();
    });
    $('cutNote').addEventListener('input', function () {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.note = this.value;
      lastCapKey = '';
      touch(); renderTimelineSoon();
    });
    $('cutBadge').addEventListener('input', function () {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.badge = this.value;
      lastCapKey = '';
      touch();
    });
    $('cutCard').addEventListener('input', function () {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.card = this.value;
      lastCapKey = '';
      touch();
    });
    $('cutDur').addEventListener('input', function () {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.dur = +(clamp(num(this.value, 1), 0.5, 5).toFixed(1));
      $('cutDurVal').textContent = c.dur.toFixed(1) + '초';
      clampElapsed();
      touch(); renderTimelineSoon();
    });
    function stepDur(d) {
      const c = state.proj && state.proj.cuts[state.selId];
      if (!c) return;
      c.dur = +(clamp(c.dur + d, 0.5, 5).toFixed(1));
      $('cutDur').value = String(c.dur);
      $('cutDurVal').textContent = c.dur.toFixed(1) + '초';
      clampElapsed();
      touch(); renderTimelineSoon();
    }
    $('durMinus').addEventListener('click', function () { stepDur(-0.1); });
    $('durPlus').addEventListener('click', function () { stepDur(0.1); });

    /* 글씨체 · 스타일 */
    $('fontGrid').addEventListener('click', function (e) {
      const b = e.target.closest('.font-chip');
      if (b) setStyle('font', b.dataset.font);
    });
    $('sizeSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-size]');
      if (b) setStyle('size', b.dataset.size);
    });
    $('posSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-pos]');
      if (b) setStyle('pos', b.dataset.pos);
    });
    $('boxGrid').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-box]');
      if (b) setStyle('box', b.dataset.box);
    });
    $('bgmList').addEventListener('click', function (e) {
      const b = e.target.closest('.bgm-item');
      if (b) setStyle('bgm', b.dataset.bgm);
    });

    /* 기획 플래너 */
    $('platformSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-platform]');
      if (b) setPlan({ platform: b.dataset.platform });
    });
    $('lenSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-len]');
      if (b) setPlan({ targetSec: +b.dataset.len });
    });
    function applyCustomLen() {
      const v = Math.round(num($('lenCustom').value, NaN));
      if (!isFinite(v)) { toast('5~300초 사이로 입력해 주세요'); return; }
      setPlan({ targetSec: clamp(v, 5, 300) });
    }
    $('lenApplyBtn').addEventListener('click', applyCustomLen);
    $('lenCustom').addEventListener('change', applyCustomLen);
    $('lenCustom').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applyCustomLen(); } });
    $('fitTargetBtn').addEventListener('click', fitToTarget);
    $('layoutSeg').addEventListener('click', function (e) {
      const b = e.target.closest('.layout-btn');
      if (b) setPlan({ layout: b.dataset.layout });
    });
    $('safeToggle').addEventListener('click', function () {
      if (state.proj) setPlan({ safeZone: !state.proj.plan.safeZone });
    });
    $('subtitleToggle').addEventListener('click', function () {
      if (state.proj) setPlan({ subtitles: !(state.proj.plan.subtitles !== false) });
    });
    $('audioSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-audio]');
      if (b) setPlan({ audioMode: b.dataset.audio });
    });
    $('moodSeg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-mood]');
      if (b) setStyle('bgm', moodById(b.dataset.mood).bgm);
    });
    Object.keys(INFO_FIELDS).forEach(function (id) {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', function () {
        if (!state.proj) return;
        state.proj.plan.info[INFO_FIELDS[id]] = this.value;
        touch();
      });
    });
    $('makeDraftBtn').addEventListener('click', makePlanDraft);
    $('copyPlanReqBtn').addEventListener('click', async function () {
      const ok = await copyText(planRequestText());
      toast(ok ? '피클에게 보낼 제작 요청을 복사했어요 📋' : '복사에 실패했어요. 길게 눌러 직접 복사해 주세요');
    });
    $('draftOut').addEventListener('click', async function (e) {
      const ct = e.target.closest('button[data-copy-title]');
      if (ct) {
        const ok = await copyText(ct.dataset.copyTitle || '');
        toast(ok ? '제목을 복사했어요' : '복사에 실패했어요');
        return;
      }
      const cb = e.target.closest('button[data-copy]');
      if (!cb || !state.proj) return;
      const up = state.proj.plan.upload || {};
      const kind = cb.dataset.copy;
      let txt = '';
      if (kind === 'titles') txt = (up.titles || []).join('\n');
      else if (kind === 'desc') txt = up.desc || '';
      else if (kind === 'tags') txt = up.tags || '';
      const ok = await copyText(txt);
      toast(ok ? '복사했어요 📋' : '복사에 실패했어요');
    });

    /* 내보내기 */
    $('exportBtn').addEventListener('click', exportVideo);
    $('exportCancel').addEventListener('click', function () { state.exportCancel = true; });
    $('copyJsonBtn').addEventListener('click', async function () {
      const ok = await copyText(JSON.stringify(shareProject(), null, 2));
      toast(ok ? '프로젝트 JSON을 복사했어요 — 피클에게 붙여넣으면 돼요' : '복사에 실패했어요. 길게 눌러 직접 복사해 주세요');
    });
    $('copyPromptBtn').addEventListener('click', async function () {
      const ok = await copyText(promptText());
      toast(ok ? '피클에게 보낼 MP4 추출 요청을 복사했어요 📋' : '복사에 실패했어요. 길게 눌러 직접 복사해 주세요');
    });

    /* 프로젝트 선택 */
    $('projectSelect').addEventListener('change', function () { openProject(this.value); });
    $('newProjectBtn').addEventListener('click', function () {
      const dlg = $('newDlg');
      $('newName').value = '';
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      setTimeout(function () { try { $('newName').focus(); } catch (e) { /* noop */ } }, 50);
    });
    $('newCancel').addEventListener('click', function () { const dlg = $('newDlg'); if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); });
    $('newForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const dlg = $('newDlg'); if (dlg.close) dlg.close();
      const name = ($('newName').value || '').trim() || '새 릴스';
      const pid = 'reel_' + Date.now().toString(36);
      state.projects[pid] = name;
      openProject(pid).then(function () {
        if (state.proj) state.proj.name = name;
        if (state.proj) { touch(); renderProjectSelect(); }
        toast('「' + name + '」 프로젝트를 만들었어요 🎬');
      });
    });

    /* 동기화 배지: 누르면 지금 바로 동기화 */
    $('syncBadge').addEventListener('click', function () {
      if (!state.fb.base) { toast('지금은 이 기기에만 저장하는 로컬 모드예요'); return; }
      if (state.fb.dirty) { flushNow(); toast('저장 중…'); }
      else { onRemoteEvent(state.pid); toast('최신 상태를 확인했어요'); }
    });

    /* 탭 */
    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });

    /* 드래그 앤 드롭 */
    function hasFiles(e) {
      if (!e.dataTransfer) return false;
      const types = e.dataTransfer.types;
      if (!types) return false;
      for (let i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
      return false;
    }
    let dragDepth = 0;
    window.addEventListener('dragenter', function (e) { if (hasFiles(e)) { dragDepth++; $('dropVeil').classList.add('on'); } });
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('dragleave', function (e) { if (hasFiles(e)) { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('dropVeil').classList.remove('on'); } });
    window.addEventListener('drop', function (e) {
      if (hasFiles(e)) { e.preventDefault(); dragDepth = 0; $('dropVeil').classList.remove('on'); handleFiles(e.dataTransfer.files); }
    });

    /* 첫 터치에 오디오 장치를 미리 깨워 재생 시작 지연을 줄임 */
    const unlockAudio = function () {
      try {
        ensureAudioGraph();
        if (actx && actx.state === 'suspended') { const pp = actx.resume(); if (pp && pp.catch) pp.catch(function () { /* noop */ }); }
        if (state.proj && bgmTrack().id !== 'none' && audioAllowed()) prepareAudio();
      } catch (e) { /* noop */ }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });

    /* 탭이 다시 보일 때 최신 상태 확인 */
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.fb.base && state.proj && !state.fb.dirty) onRemoteEvent(state.pid);
    });
    window.addEventListener('resize', measureStage);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', measureStage);
  }

  /* ------------------------------------------------------------
     15. 시작
     ------------------------------------------------------------ */
  function init() {
    buildFontGrid();
    buildSegs();
    buildPlanUI();
    bindEvents();

    /* 첫 화면: 캐시/기본 프로젝트로 즉시 그리기 (Firebase 응답을 기다리지 않음) */
    let pid = 'lemon_croissant';
    try {
      const m = /(?:^|[#&?])p=([^&]+)/.exec(location.hash || '');
      if (m) pid = decodeURIComponent(m[1]);
      else pid = localStorage.getItem('worit-reels-pid') || pid;
    } catch (e) { /* noop */ }
    state.pid = pid;
    const cached = readCache(pid);
    const seed = cached || (pid === 'lemon_croissant' ? DEFAULT_LEMON : null);
    if (seed) {
      state.proj = normalizeProject(seed, pid, state.projects[pid]);
      if (!state.proj.order.length && pid === 'lemon_croissant') state.proj = normalizeProject(DEFAULT_LEMON, pid);
      state.selId = state.proj.order[0] || null;
      renderAll();
    } else {
      loadLocalOnly();
    }
    measureStage();
    if (window.ResizeObserver) { try { new ResizeObserver(measureStage).observe(stage); } catch (e) { /* noop */ } }
    updatePlayBtn();
    updateSyncBadge();
    requestAnimationFrame(function (t) { rafLast = t; loop(t); });
    setInterval(function () { if (state.fb.state === 'synced') updateSyncBadge(); }, 5000);

    initFirebase();

    /* 개발·검증용 열람창 (읽기 전용 목적) */
    window.__woritReels = { state: state, audio: audio };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
