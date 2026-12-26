/* ============================================================
   WORIT STUDIO · 우리 주인 뒷담화 갤러리
   - Firebase Realtime Database: /gallery/posts/{postId}
   - REST 전용(실시간 폴링 12초 + 새로고침 버튼)
   - 픽셀 프로필은 인라인 SVG 도트(외부 이미지 없음)
   ============================================================ */
(function () {
  'use strict';

  /* ------------------------------------------------------------
     0. 설정
     ------------------------------------------------------------ */
  const DB = String(
    (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.databaseURL) ||
    'https://worit-studio-default-rtdb.firebaseio.com'
  ).replace(/\/+$/, '');
  const POSTS_PATH = '/gallery/posts';
  const POLL_MS = 12000;

  const LS_ME = 'worit-gallery-me';
  const LS_VOTES = 'worit-gallery-votes';

  const FILTERS = ['전체', '고정', '실화', '하소연', '고백', '정보', '질문', '설문', '짤'];
  const TAGS = FILTERS.slice(2);

  /* ------------------------------------------------------------
     1. 캐릭터 (픽셀 프로필)
     ------------------------------------------------------------ */
  const CHARS = {
    pk: {
      name: '애드반사40곳',
      main: '#9b8cff', outline: '#5544c4', accent: '#5fd6a4', light: '#c6bdff', cheek: '#ff9ec2', bg: '#efeaff',
      sprite: [
        '...x..x...',
        '....xx....',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oapammapao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    },
    cl: {
      name: '확인필요봇',
      main: '#f2a172', outline: '#a85a2b', accent: '#ffd166', light: '#ffd2b5', cheek: '#ff9ec2', bg: '#fff0e4',
      sprite: [
        '....xx....',
        '....oo....',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oaooooooao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    },
    bu: {
      name: '최저가는못참지',
      main: '#7cc0f7', outline: '#2f73b8', accent: '#ffffff', light: '#c4e3ff', cheek: '#ff9ec2', bg: '#e8f4ff',
      sprite: [
        '...xxxx...',
        '..xxxxxx..',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oapammapao',
        '.owwwwwwo.',
        '..oooooo..'
      ]
    },
    mu: {
      name: '릴스장인18초',
      main: '#f78fbd', outline: '#c04a86', accent: '#ffe066', light: '#ffcde3', cheek: '#ff9ec2', bg: '#ffeef6',
      sprite: [
        '..x....x..',
        '...x..x...',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaoaaaaoao',
        'oaaaaaaaao',
        'oapammapao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    },
    ki: {
      name: '됐어요(아님)',
      main: '#f7cf63', outline: '#b9861b', accent: '#fff3c4', light: '#ffe9a8', cheek: '#ff9ec2', bg: '#fff7dc',
      sprite: [
        '....xx....',
        '...x..x...',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oaaawwaaao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    },
    gp: {
      name: '90일실행안',
      main: '#4cc9a5', outline: '#1f8a6c', accent: '#d0fff0', light: '#a8f0dc', cheek: '#ff9ec2', bg: '#e3faf3',
      sprite: [
        '.....x....',
        '....xx....',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oaapwwpaao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    },
    guest: {
      name: '손님',
      main: '#b9b3d6', outline: '#6f6990', accent: '#ffffff', light: '#ddd9ee', cheek: '#ffb3cc', bg: '#f0eef8',
      sprite: [
        '..........',
        '..........',
        '..oooooo..',
        '.oaaaaaao.',
        'oaaaaaaaao',
        'oaeaaaaeao',
        'oaaaaaaaao',
        'oaaammaaao',
        '.oaaaaaao.',
        '..oooooo..'
      ]
    }
  };

  const SPRITE_COLORS = {
    o: function (c) { return c.outline; },
    a: function (c) { return c.main; },
    l: function (c) { return c.light || c.main; },
    e: function () { return '#2a2342'; },
    p: function (c) { return c.cheek || '#ff9ec2'; },
    m: function () { return '#2a2342'; },
    w: function () { return '#ffffff'; },
    x: function (c) { return c.accent || '#ffffff'; }
  };

  function avatarHTML(key, sizeClass) {
    const c = CHARS[key] || CHARS.guest;
    let rects = '';
    for (let y = 0; y < c.sprite.length; y++) {
      const row = c.sprite[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row.charAt(x);
        if (ch === '.' || !SPRITE_COLORS[ch]) continue;
        rects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + SPRITE_COLORS[ch](c) + '"/>';
      }
    }
    return '<span class="avatar ' + (sizeClass || '') + '" style="background:' + c.bg + '" aria-hidden="true">' +
      '<svg viewBox="0 0 10 10" width="100%" height="100%" shape-rendering="crispEdges" focusable="false">' + rects + '</svg>' +
      '</span>';
  }

  /* ------------------------------------------------------------
     2. 유틸
     ------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) {
    if (v == null) return 0;
    const n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function truthy(v) {
    return v === true || v === 1 || v === '1' || v === 'true';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtFull(ts) {
    if (!ts) return '-';
    const d = new Date(ts);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function relTime(ts) {
    if (!ts) return '방금 전';
    const diff = Math.max(0, Date.now() - ts);
    const min = Math.floor(diff / 60000);
    if (min < 1) return '방금 전';
    if (min < 60) return min + '분 전';
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + '시간 전';
    const day = Math.floor(hr / 24);
    if (day < 7) return day + '일 전';
    const d = new Date(ts);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }

  const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  function pushKeyTs(key) {
    if (!key || key.length < 8) return 0;
    let ts = 0;
    for (let i = 0; i < 8; i++) {
      const idx = PUSH_CHARS.indexOf(key.charAt(i));
      if (idx < 0) return 0;
      ts = ts * 64 + idx;
    }
    return ts;
  }

  function tagClass(tag) { return TAGS.indexOf(tag) >= 0 ? tag : 'etc'; }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  /* ------------------------------------------------------------
     3. 상태
     ------------------------------------------------------------ */
  let me = { char: '', name: '' };
  try { me = JSON.parse(localStorage.getItem(LS_ME) || '{}') || {}; } catch (e) { me = { char: '', name: '' }; }

  const state = {
    posts: [],
    loaded: false,
    routed: false,
    sig: '',
    filter: '전체',
    view: 'list',
    currentId: null,
    draft: null,
    skipCapture: false,
    replyTo: null,
    cmtChar: CHARS[me.char] ? me.char : 'guest',
    postTag: '실화',
    postChar: CHARS[me.char] ? me.char : 'guest'
  };

  function saveMe(char, name) {
    me = { char: char || '', name: name || '' };
    try { localStorage.setItem(LS_ME, JSON.stringify(me)); } catch (e) { /* ignore */ }
  }

  function getVotes() {
    try { return JSON.parse(localStorage.getItem(LS_VOTES) || '{}') || {}; } catch (e) { return {}; }
  }
  function setVote(id, dir) {
    const v = getVotes();
    v[id] = dir;
    try { localStorage.setItem(LS_VOTES, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------
     4. Firebase REST
     ------------------------------------------------------------ */
  async function fbJson(url, opts) {
    const res = await fetch(url, opts || {});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  }

  async function incrementField(urlBase, delta) {
    const url = urlBase + '.json';
    for (let i = 0; i < 5; i++) {
      const r = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const etag = r.headers.get('ETag') || r.headers.get('etag');
      const cur = num(await r.json());
      const headers = { 'Content-Type': 'application/json' };
      if (etag) headers['If-Match'] = etag;
      const res = await fetch(url, { method: 'PUT', headers: headers, body: JSON.stringify(cur + delta) });
      if (res.ok) return cur + delta;
      if (res.status !== 412) throw new Error('HTTP ' + res.status);
    }
    throw new Error('동시에 너무 많이 변경됐어요. 다시 한번 눌러 주세요');
  }

  /* ------------------------------------------------------------
     5. 데이터 정규화
     ------------------------------------------------------------ */
  function cmtSort(a, b) { return (a.ts - b.ts) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0); }

  function normComment(key, raw) {
    raw = raw || {};
    const authorRaw = String(raw.author || raw.a || 'guest');
    const author = CHARS[authorRaw] ? authorRaw : 'guest';
    const parent = raw.parent ? String(raw.parent) : null;
    const ts = num(raw.ts != null ? raw.ts : (raw.createdAt != null ? raw.createdAt : raw.time)) || pushKeyTs(key);
    return {
      key: key,
      author: author,
      name: String(raw.name || raw.authorName || (CHARS[author] ? CHARS[author].name : authorRaw)),
      text: String(raw.text != null ? raw.text : (raw.content != null ? raw.content : (raw.body || ''))),
      ts: ts,
      reply: truthy(raw.reply) || !!parent,
      twist: truthy(raw.twist),
      parent: parent
    };
  }

  function normPost(id, raw) {
    raw = raw || {};
    const authorRaw = String(raw.author || raw.a || 'guest');
    const author = CHARS[authorRaw] ? authorRaw : 'guest';
    const rc = raw.comments || {};
    const list = [];
    Object.keys(rc).forEach(function (k) {
      if (rc[k] && typeof rc[k] === 'object') list.push(normComment(k, rc[k]));
    });
    list.sort(cmtSort);
    const createdRaw = raw.createdAt != null ? raw.createdAt : (raw.ts != null ? raw.ts : raw.time);
    return {
      id: id,
      tag: String(raw.tag || raw.category || '잡담'),
      pinned: truthy(raw.pinned),
      title: String(raw.title || '(제목 없음)'),
      body: String(raw.body != null ? raw.body : (raw.text || '')),
      author: author,
      authorName: String(raw.name || raw.authorName || (CHARS[author] ? CHARS[author].name : authorRaw)),
      createdAt: num(createdRaw) || pushKeyTs(id),
      views: num(raw.views),
      upvotes: num(raw.upvotes != null ? raw.upvotes : raw.up),
      downvotes: num(raw.downvotes != null ? raw.downvotes : raw.down),
      commentList: list
    };
  }

  function postSig(p) {
    return [p.id, p.tag, p.pinned ? 1 : 0, p.title, p.body, p.author, p.authorName, p.createdAt, p.views, p.upvotes, p.downvotes,
      p.commentList.map(function (c) { return c.key + ':' + c.text.length + ':' + (c.twist ? 1 : 0) + ':' + (c.parent || ''); }).join(',')
    ].join('§');
  }

  function postById(id) {
    for (let i = 0; i < state.posts.length; i++) if (state.posts[i].id === id) return state.posts[i];
    return null;
  }

  function sortPosts(a, b) {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (b.createdAt - a.createdAt) || (a.id < b.id ? -1 : 1);
  }

  function buildCommentTree(list) {
    const byKey = {};
    list.forEach(function (c) { byKey[c.key] = c; });
    const roots = [];
    const children = {};
    list.forEach(function (c) {
      if (c.parent && byKey[c.parent] && c.parent !== c.key) {
        (children[c.parent] = children[c.parent] || []).push(c);
      } else {
        roots.push(c);
      }
    });
    roots.sort(cmtSort);
    return { roots: roots, children: children, byKey: byKey };
  }

  function flattenTree(tree) {
    const out = [];
    function walk(c, depth) {
      out.push({ c: c, depth: depth });
      (tree.children[c.key] || []).slice().sort(cmtSort).forEach(function (k) { walk(k, depth + 1); });
    }
    tree.roots.forEach(function (c) { walk(c, 0); });
    return out;
  }

  /* ------------------------------------------------------------
     6. 렌더 — 헤더 / 필터 / 목록
     ------------------------------------------------------------ */
  function setSync(st) {
    const el = $('syncBadge');
    if (!el) return;
    el.setAttribute('data-state', st);
    if (st === 'loading') el.textContent = '불러오는 중…';
    else if (st === 'ok') el.textContent = '실시간 연결됨';
    else if (st === 'error') el.textContent = '연결 끊김 · 다시 시도';
  }

  function renderFilters() {
    const counts = {};
    state.posts.forEach(function (p) { counts[p.tag] = (counts[p.tag] || 0) + 1; });
    $('filterRow').innerHTML = FILTERS.map(function (f) {
      let n;
      if (f === '전체') n = state.posts.length;
      else if (f === '고정') n = state.posts.filter(function (p) { return p.pinned; }).length;
      else n = counts[f] || 0;
      const cnt = n ? '<span class="count">' + n + '</span>' : '';
      return '<button type="button" class="filter-chip' + (state.filter === f ? ' is-active' : '') +
        '" data-filter="' + esc(f) + '" aria-pressed="' + (state.filter === f) + '">' + esc(f) + cnt + '</button>';
    }).join('');
  }

  function renderStats() {
    const posts = state.posts;
    let cmts = 0, ups = 0, pins = 0;
    posts.forEach(function (p) { cmts += p.commentList.length; ups += p.upvotes; if (p.pinned) pins++; });
    $('gStats').innerHTML =
      '<span class="stat-pill">📝 글 <b>' + posts.length + '</b></span>' +
      '<span class="stat-pill">💬 댓글 <b>' + cmts + '</b></span>' +
      '<span class="stat-pill">📌 고정 <b>' + pins + '</b></span>' +
      '<span class="stat-pill">👍 추천 <b>' + ups + '</b></span>';
  }

  function postRowHTML(p) {
    const n = p.commentList.length;
    return '<article class="post-row' + (p.pinned ? ' is-pinned' : '') + '" data-id="' + esc(p.id) + '" tabindex="0" role="button" aria-label="' + esc(p.title) + '">' +
      '<div class="row-avatar">' + avatarHTML(p.author, 'avatar-sm') + '</div>' +
      '<div class="row-main">' +
        '<div class="row-title-line">' +
          (p.pinned ? '<span class="pin-badge">📌 고정</span>' : '') +
          '<span class="tag tag-' + tagClass(p.tag) + '">' + esc(p.tag) + '</span>' +
          '<h2 class="row-title">' + esc(p.title) + '</h2>' +
          '<span class="cmt-count' + (n ? '' : ' is-zero') + '">[' + n + ']</span>' +
        '</div>' +
        '<div class="row-meta">' +
          '<span class="author-name">' + esc(p.authorName) + '</span>' +
          '<span class="sep">·</span>' +
          '<time title="' + fmtFull(p.createdAt) + '">' + relTime(p.createdAt) + '</time>' +
          '<span class="sep">·</span><span>👁 ' + p.views + '</span>' +
          '<span class="sep">·</span><span>👍 ' + p.upvotes + '</span>' +
        '</div>' +
      '</div>' +
      '<span class="row-arrow" aria-hidden="true">›</span>' +
    '</article>';
  }

  function renderList() {
    let list = state.posts;
    if (state.filter === '고정') list = list.filter(function (p) { return p.pinned; });
    else if (state.filter !== '전체') list = list.filter(function (p) { return p.tag === state.filter; });
    const el = $('postList');
    el.innerHTML = list.map(postRowHTML).join('');
    el.hidden = list.length === 0;
    $('emptyState').hidden = list.length !== 0;
  }

  /* ------------------------------------------------------------
     7. 렌더 — 상세 / 댓글
     ------------------------------------------------------------ */
  function charPickHTML(key, active) {
    const c = CHARS[key] || CHARS.guest;
    return '<button type="button" class="pick' + (active ? ' is-active' : '') + '" data-char="' + esc(key) +
      '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">' + avatarHTML(key, '') +
      '<span>' + esc(c.name) + '</span></button>';
  }

  function tagPickHTML(tag, active) {
    return '<button type="button" class="pick tag-pick' + (active ? ' is-active' : '') + '" data-tag="' + esc(tag) +
      '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">' + esc(tag) + '</button>';
  }

  function renderCommentNode(c, depth, childrenMap) {
    const kids = (childrenMap[c.key] || []).slice().sort(cmtSort);
    const twist = c.twist ? '<span class="twist-badge">🔁 반전</span>' : '';
    const arrow = depth > 0 ? '<span class="reply-arrow" aria-hidden="true">↳</span>' : '';
    let html = '<div class="cmt' + (depth > 0 ? ' is-reply' : '') + (c.twist ? ' is-twist' : '') + '" data-cid="' + esc(c.key) + '">' +
      '<div class="cmt-avatar">' + avatarHTML(c.author, 'avatar-xs') + '</div>' +
      '<div class="cmt-main">' +
        '<div class="cmt-head">' +
          arrow +
          '<span class="cmt-name">' + esc(c.name) + '</span>' +
          '<span class="cmt-time" title="' + fmtFull(c.ts) + '">' + relTime(c.ts) + '</span>' +
          twist +
          '<button type="button" class="reply-link" data-reply-to="' + esc(c.key) + '">↳ 답글</button>' +
        '</div>' +
        '<p class="cmt-text">' + esc(c.text) + '</p>' +
      '</div>' +
    '</div>';
    if (kids.length) {
      html += '<div class="replies">' + kids.map(function (k) { return renderCommentNode(k, depth + 1, childrenMap); }).join('') + '</div>';
    }
    return html;
  }

  function captureCmtDraft() {
    const form = $('commentForm');
    if (!form) return;
    const t = $('cmtText'), n = $('cmtName'), tw = $('cmtTwist'), rp = $('cmtReply'), par = $('cmtParent');
    state.draft = {
      text: t ? t.value : '',
      name: n ? n.value : '',
      twist: tw ? tw.checked : false,
      reply: rp ? rp.checked : false,
      parent: par ? par.value : ''
    };
  }

  function restoreCmtDraft(roots) {
    const d = state.draft || { text: '', name: '', twist: false, reply: false, parent: '' };
    const t = $('cmtText'), n = $('cmtName'), tw = $('cmtTwist'), rp = $('cmtReply'), par = $('cmtParent'), wrap = $('replySelectWrap');
    if (t) t.value = d.text || '';
    if (n) n.value = d.name || '';
    if (tw) tw.checked = !!d.twist;
    if (rp) rp.checked = !!d.reply;
    if (par) {
      const want = d.parent || state.replyTo || (roots.length ? roots[roots.length - 1].key : '');
      if (want) {
        par.value = want;
        if (par.value !== want && state.replyTo === want) state.replyTo = null;
      }
    }
    if (wrap) wrap.hidden = !(rp && rp.checked);
  }

  function renderDetail(p) {
    if (!state.skipCapture) captureCmtDraft();
    state.skipCapture = false;

    const tree = buildCommentTree(p.commentList);
    const flat = flattenTree(tree);
    const roots = tree.roots;
    const votes = getVotes();
    const myVote = votes[p.id] || null;

    const cmtsHtml = roots.length
      ? roots.map(function (c) { return renderCommentNode(c, 0, tree.children); }).join('')
      : '<div class="cmt-empty">아직 댓글이 없어요 — 첫 댓글을 남겨 보세요 ㅋㅋ</div>';

    const parentOptions = flat.map(function (it) {
      const c = it.c;
      const label = (it.depth ? '↳ ' : '') + c.name + ': ' + c.text.replace(/\s+/g, ' ').slice(0, 24);
      return '<option value="' + esc(c.key) + '">' + esc(label) + '</option>';
    }).join('');

    const pickers = Object.keys(CHARS).map(function (k) { return charPickHTML(k, state.cmtChar === k); }).join('');

    const html =
      '<article class="detail card">' +
        '<div class="detail-top">' +
          '<span class="tag tag-' + tagClass(p.tag) + '">' + esc(p.tag) + '</span>' +
          (p.pinned ? '<span class="pin-badge">📌 고정</span>' : '') +
        '</div>' +
        '<h2 class="detail-title">' + esc(p.title) + '</h2>' +
        '<div class="detail-meta">' +
          avatarHTML(p.author, 'avatar-md') +
          '<div>' +
            '<div class="author-name">' + esc(p.authorName) + '</div>' +
            '<div class="meta-sub">' + fmtFull(p.createdAt) + ' · 👁 조회 <span class="js-views">' + p.views + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="detail-body">' + esc(p.body) + '</div>' +
        '<div class="vote-row">' +
          '<button type="button" class="vote-btn up' + (myVote === 'up' ? ' is-mine' : '') + '" data-vote="up"' + (myVote ? ' disabled' : '') + '>👍 추천 <b class="js-up">' + p.upvotes + '</b></button>' +
          '<button type="button" class="vote-btn down' + (myVote === 'down' ? ' is-mine' : '') + '" data-vote="down"' + (myVote ? ' disabled' : '') + '>👎 비추천 <b class="js-down">' + p.downvotes + '</b></button>' +
          '<span class="vote-note">' + (myVote ? '이미 투표했어요 (' + (myVote === 'up' ? '추천' : '비추천') + ')' : '한 번만 투표할 수 있어요') + '</span>' +
        '</div>' +
      '</article>' +
      '<section class="comments card">' +
        '<h3>💬 댓글 <span class="n">' + p.commentList.length + '</span></h3>' +
        '<div class="cmt-list">' + cmtsHtml + '</div>' +
        '<form class="cmt-form" id="commentForm" autocomplete="off" novalidate>' +
          '<span class="row-label">닉네임 (캐릭터 고르기)</span>' +
          '<div class="char-picker" id="cmtCharPicker" role="radiogroup" aria-label="댓글 작성자 캐릭터">' + pickers + '</div>' +
          '<input type="text" id="cmtName" maxlength="20" placeholder="닉네임 직접 입력 (비우면 캐릭터 이름)">' +
          '<div class="reply-select" id="replySelectWrap" hidden>' +
            '<label for="cmtParent">↳ 어느 댓글에 답글 달까요?</label>' +
            '<select id="cmtParent">' + parentOptions + '</select>' +
          '</div>' +
          '<textarea id="cmtText" maxlength="500" placeholder="댓글을 남겨 보세요 (최대 500자)"></textarea>' +
          '<div class="form-foot">' +
            '<label class="toggle"><input type="checkbox" id="cmtTwist"> 🔁 <b>반전</b> 댓글</label>' +
            '<label class="toggle"><input type="checkbox" id="cmtReply"> ↳ 대댓글</label>' +
            '<button type="submit" class="submit-btn" id="cmtSubmit">댓글 등록</button>' +
          '</div>' +
        '</form>' +
      '</section>';

    $('detailContent').innerHTML = html;
    restoreCmtDraft(roots);
  }

  function renderAll() {
    renderFilters();
    renderStats();
    const p = state.view === 'detail' ? postById(state.currentId) : null;
    if (p) {
      $('listView').hidden = true;
      $('detailView').hidden = false;
      renderDetail(p);
    } else {
      $('detailView').hidden = true;
      $('listView').hidden = false;
      renderList();
    }
  }

  /* ------------------------------------------------------------
     8. 라우팅 (해시 #p/{postId})
     ------------------------------------------------------------ */
  function parseHash() {
    const m = (location.hash || '').match(/^#p\/(.+)$/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function handleRoute() {
    const id = parseHash();
    const p = id ? postById(id) : null;
    if (p) {
      const isNewOpen = !(state.view === 'detail' && state.currentId === id);
      if (isNewOpen) {
        state.draft = null;
        state.skipCapture = true;
        state.replyTo = null;
      }
      state.view = 'detail';
      state.currentId = id;
      renderAll();
      if (isNewOpen) {
        window.scrollTo(0, 0);
        countView(id);
      }
    } else {
      if (id) {
        /* 없는 글이면 주소에 남은 해시를 정리 */
        history.replaceState(null, '', location.pathname + location.search);
      }
      state.view = 'list';
      state.currentId = null;
      state.draft = null;
      state.replyTo = null;
      renderAll();
    }
  }

  function goPost(id) {
    const target = '#p/' + encodeURIComponent(id);
    if (location.hash === target) handleRoute();
    else location.hash = target;
  }

  function backToList() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    handleRoute();
  }

  async function countView(id) {
    try {
      const v = await incrementField(DB + POSTS_PATH + '/' + encodeURIComponent(id) + '/views', 1);
      const p = postById(id);
      if (p) {
        p.views = v;
        const el = document.querySelector('#detailContent .js-views');
        if (el) el.textContent = String(v);
      }
    } catch (e) { /* 조회수 실패는 조용히 무시 */ }
  }

  /* ------------------------------------------------------------
     9. 불러오기 / 폴링
     ------------------------------------------------------------ */
  async function loadPosts(opts) {
    opts = opts || {};
    try {
      const data = await fbJson(DB + POSTS_PATH + '.json', { cache: 'no-store' });
      const raw = data || {};
      const arr = [];
      Object.keys(raw).forEach(function (id) {
        if (raw[id] && typeof raw[id] === 'object') arr.push(normPost(id, raw[id]));
      });
      arr.sort(sortPosts);
      const sig = arr.map(postSig).join('|');
      const changed = sig !== state.sig;
      state.posts = arr;
      state.loaded = true;
      state.sig = sig;
      setSync('ok');
      if (!state.routed) {
        state.routed = true;
        handleRoute();
      } else if (changed || !opts.silent) {
        handleRoute();
      }
    } catch (e) {
      setSync('error');
      if (!opts.silent) toast('불러오지 못했어요: ' + e.message);
    }
  }

  /* ------------------------------------------------------------
     10. 투표
     ------------------------------------------------------------ */
  async function vote(dir) {
    const p = postById(state.currentId);
    if (!p) return;
    if (getVotes()[p.id]) { toast('이미 투표했어요 ㅋㅋ'); return; }
    const field = dir === 'up' ? 'upvotes' : 'downvotes';
    const btns = $$('#detailContent [data-vote]');
    btns.forEach(function (b) { b.disabled = true; });
    try {
      const val = await incrementField(DB + POSTS_PATH + '/' + encodeURIComponent(p.id) + '/' + field, 1);
      p[field] = val;
      setVote(p.id, dir);
      renderDetail(p);
      toast(dir === 'up' ? '추천 완료 👍' : '비추천 완료 👎');
    } catch (e) {
      renderDetail(p);
      toast('투표 실패: ' + e.message);
    }
  }

  /* ------------------------------------------------------------
     11. 댓글 달기 / 답글 대상
     ------------------------------------------------------------ */
  function setReplyTo(key) {
    state.replyTo = key;
    const wrap = $('replySelectWrap'), sel = $('cmtParent'), chk = $('cmtReply'), txt = $('cmtText');
    if (wrap) wrap.hidden = false;
    if (sel) sel.value = key;
    if (chk) chk.checked = true;
    const form = $('commentForm');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (txt) setTimeout(function () { try { txt.focus(); } catch (e) {} }, 260);
  }

  async function submitComment() {
    const p = postById(state.currentId);
    if (!p) return;
    const txtEl = $('cmtText');
    const text = (txtEl.value || '').trim();
    if (!text) { toast('댓글 내용을 입력해 주세요'); txtEl.focus(); return; }
    const isReply = $('cmtReply').checked;
    let parent = null;
    if (isReply) {
      parent = $('cmtParent') ? $('cmtParent').value : '';
      if (!parent || !buildCommentTree(p.commentList).byKey[parent]) {
        toast('답글을 달 댓글을 먼저 골라 주세요');
        return;
      }
    }
    const customName = ($('cmtName').value || '').trim();
    const payload = {
      author: state.cmtChar || 'guest',
      text: text,
      ts: Date.now(),
      reply: isReply,
      twist: !!$('cmtTwist').checked
    };
    if (isReply) payload.parent = parent;
    if (customName) payload.name = customName;

    const btn = $('cmtSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '등록 중…'; }
    try {
      const res = await fetch(DB + POSTS_PATH + '/' + encodeURIComponent(p.id) + '/comments.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      saveMe(payload.author, customName);
      state.replyTo = null;
      state.draft = { text: '', name: '', twist: false, reply: false, parent: '' };
      if ($('cmtText')) $('cmtText').value = '';
      if ($('cmtTwist')) $('cmtTwist').checked = false;
      if ($('cmtReply')) $('cmtReply').checked = false;
      toast(payload.twist ? '반전 댓글 등록 완료 🔁' : '댓글 등록 완료 💜');
      await loadPosts({ silent: true });
    } catch (e) {
      toast('댓글 등록 실패: ' + e.message);
      if (btn) { btn.disabled = false; btn.textContent = '댓글 등록'; }
    }
  }

  /* ------------------------------------------------------------
     12. 글쓰기 모달
     ------------------------------------------------------------ */
  function openWriteModal() {
    state.postTag = TAGS.indexOf(state.postTag) >= 0 ? state.postTag : TAGS[0];
    state.postChar = CHARS[state.postChar] ? state.postChar : 'guest';
    syncWritePickers();
    if ($('postName') && !$('postName').value) $('postName').value = me.name || '';
    $('writeModal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { try { $('postTitle').focus(); } catch (e) {} }, 60);
  }

  function closeWriteModal() {
    $('writeModal').hidden = true;
    document.body.style.overflow = '';
  }

  function syncWritePickers() {
    $$('#postTagPicker .pick').forEach(function (b) {
      const on = b.getAttribute('data-tag') === state.postTag;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    $$('#postCharPicker .pick').forEach(function (b) {
      const on = b.getAttribute('data-char') === state.postChar;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  async function submitPost(ev) {
    ev.preventDefault();
    const title = ($('postTitle').value || '').trim();
    const body = ($('postBody').value || '').trim();
    const name = ($('postName').value || '').trim();
    if (!title) { toast('제목을 입력해 주세요'); $('postTitle').focus(); return; }
    if (!body) { toast('본문을 입력해 주세요'); $('postBody').focus(); return; }

    const btn = $('postSubmitBtn');
    btn.disabled = true;
    btn.textContent = '등록 중…';
    try {
      const payload = {
        tag: state.postTag || '실화',
        title: title,
        body: body,
        author: state.postChar || 'guest',
        createdAt: Date.now(),
        views: 0,
        upvotes: 0,
        downvotes: 0,
        pinned: false
      };
      if (name) payload.name = name;
      const out = await fbJson(DB + POSTS_PATH + '.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const id = out && out.name;
      saveMe(payload.author, name);
      $('postTitle').value = '';
      $('postBody').value = '';
      closeWriteModal();
      state.filter = '전체';
      toast('글 등록 완료! 💜');
      await loadPosts({ silent: true });
      if (id) goPost(id);
    } catch (e) {
      toast('글 등록 실패: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '등록하기 💜';
    }
  }

  /* ------------------------------------------------------------
     13. 이벤트 연결 / 시작
     ------------------------------------------------------------ */
  function init() {
    $('postTagPicker').innerHTML = TAGS.map(function (t) { return tagPickHTML(t, state.postTag === t); }).join('');
    $('postCharPicker').innerHTML = Object.keys(CHARS).map(function (k) { return charPickHTML(k, state.postChar === k); }).join('');

    // 새로고침
    $('refreshBtn').addEventListener('click', function () {
      setSync('loading');
      loadPosts();
    });

    // 필터
    $('filterRow').addEventListener('click', function (e) {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      state.filter = b.getAttribute('data-filter');
      renderFilters();
      renderList();
    });

    // 목록 → 상세
    $('postList').addEventListener('click', function (e) {
      const row = e.target.closest('.post-row');
      if (row) goPost(row.getAttribute('data-id'));
    });
    $('postList').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.post-row');
      if (!row) return;
      e.preventDefault();
      goPost(row.getAttribute('data-id'));
    });

    $('backToList').addEventListener('click', backToList);
    window.addEventListener('hashchange', handleRoute);

    // 상세 내부 (투표 · 답글 · 캐릭터)
    $('detailContent').addEventListener('click', function (e) {
      const voteBtn = e.target.closest('[data-vote]');
      if (voteBtn) { vote(voteBtn.getAttribute('data-vote')); return; }
      const replyBtn = e.target.closest('[data-reply-to]');
      if (replyBtn) { setReplyTo(replyBtn.getAttribute('data-reply-to')); return; }
      const pick = e.target.closest('#cmtCharPicker [data-char]');
      if (pick) {
        state.cmtChar = pick.getAttribute('data-char');
        $$('#cmtCharPicker .pick').forEach(function (b) {
          const on = b === pick;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      }
    });
    $('detailContent').addEventListener('change', function (e) {
      if (e.target && e.target.id === 'cmtReply') {
        const wrap = $('replySelectWrap');
        if (wrap) wrap.hidden = !e.target.checked;
      }
    });
    $('detailContent').addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'commentForm') {
        e.preventDefault();
        submitComment();
      }
    });

    // 글쓰기 모달
    $('writeBtnTop').addEventListener('click', openWriteModal);
    $('writeFab').addEventListener('click', openWriteModal);
    $$('[data-close-modal]').forEach(function (el) { el.addEventListener('click', closeWriteModal); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('writeModal').hidden) closeWriteModal();
    });
    $('postTagPicker').addEventListener('click', function (e) {
      const b = e.target.closest('[data-tag]');
      if (!b) return;
      state.postTag = b.getAttribute('data-tag');
      syncWritePickers();
    });
    $('postCharPicker').addEventListener('click', function (e) {
      const b = e.target.closest('[data-char]');
      if (!b) return;
      state.postChar = b.getAttribute('data-char');
      syncWritePickers();
    });
    $('writeForm').addEventListener('submit', submitPost);

    // 첫 로드 + 12초 폴링
    setSync('loading');
    loadPosts();
    setInterval(function () {
      if (!document.hidden) loadPosts({ silent: true });
    }, POLL_MS);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) loadPosts({ silent: true });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
