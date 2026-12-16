/* ============================================================
   WORIT STUDIO · 워릿 스튜디오 앱 로직
   - FIREBASE_CONFIG 가 비어 있으면 로컬 데모 모드로 동작
   - 설정이 채워지면 Firebase Realtime Database REST/SSE 로
     /office/agents, /office/messages, /office/tasks 를 실시간 동기화
   ============================================================ */
(function () {
  'use strict';

  /* ------------------------------------------------------------
     1. 기본 정보
     ------------------------------------------------------------ */
  const PEOPLE = {
    pickle: {
      name: '피클', role: '팀장', emoji: '🥒', tone: 'lavender',
      desc: '블로그 브리지 · 순회 · 총괄',
      tags: ['블로그 브리지', '순회', '총괄'],
      team: 'content', gadget: '💻', mug: '🍵'
    },
    muse: {
      name: '뮤즈', role: '인스타', emoji: '🎨', tone: 'pink',
      desc: '@workout_for_eat__ 릴스 · 협찬',
      tags: ['@workout_for_eat__', '릴스', '협찬'],
      team: 'content', gadget: '🎬', mug: '🧋'
    },
    keyring: {
      name: '키링', role: '재무', emoji: '🔑', tone: 'mint',
      desc: '워릿 가계부 · 원서 단어장',
      tags: ['워릿 가계부', '원서 단어장'],
      team: 'ops', gadget: '🧮', mug: '☕'
    },
    buoy: {
      name: '부이', role: '생활', emoji: '🛟', tone: 'sky',
      desc: '서치 · 예약 · 일정',
      tags: ['서치', '예약', '일정'],
      team: 'ops', gadget: '🗓️', mug: '🍹'
    },
    claude: {
      name: '클로드', role: '작가', emoji: '🪶', tone: 'amber',
      desc: '글쓰기 · 중국어',
      tags: ['글쓰기', '중국어'],
      team: 'content', manual: true, gadget: '📖', mug: '☕'
    },
    ceo: {
      name: '대표(워릿)', role: '대표', emoji: '👑', tone: 'lavender',
      desc: '', tags: [], isCeo: true
    }
  };

  const AGENT_IDS = ['pickle', 'muse', 'keyring', 'buoy', 'claude'];
  const PERSONA_IDS = ['ceo', 'pickle', 'muse', 'keyring', 'buoy'];
  const TEAMS = {
    content: { ids: ['pickle', 'muse', 'claude'], membersEl: 'contentMembers', feedEl: 'contentFeed' },
    ops: { ids: ['keyring', 'buoy'], membersEl: 'opsMembers', feedEl: 'opsFeed' }
  };
  const STATUS_LABEL = { working: '일하는 중', idle: '대기 중', done: '오늘 업무 완료', manual: '수동 호출 전용' };
  const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
  const DEMO_KEY = 'worit-studio-demo-v1';
  const QUICK_NOTES = ['오늘 할 일 확인해줘!', '릴스 초안 보고 싶어 👀', '수고했어요 🌸'];

  /* ------------------------------------------------------------
     2. 상태
     ------------------------------------------------------------ */
  const state = {
    agents: {},
    messages: [],
    tasks: [],
    tab: 'floor',
    chatFilter: 'all',
    persona: 'ceo',
    mode: 'demo', // 'demo' | 'firebase'
    sending: false,
    approving: {},
    fb: { status: 'idle', base: null, detail: '', loaded: {}, es: {} }
  };

  /* ------------------------------------------------------------
     3. 유틸
     ------------------------------------------------------------ */
  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function person(author) {
    return PEOPLE[author] || { name: author || '알 수 없음', role: '게스트', emoji: '💬', tone: 'lavender', desc: '' };
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  }

  function dayKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dateDividerLabel(ts) {
    const d = new Date(ts);
    const now = new Date();
    const base = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAY_NAMES[d.getDay()] + '요일';
    if (dayKey(ts) === dayKey(now.getTime())) return '오늘 · ' + base;
    if (d.getFullYear() !== now.getFullYear()) return d.getFullYear() + '년 ' + base;
    return base;
  }

  let toastTimer = null;
  function showToast(text) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ------------------------------------------------------------
     4. 에이전트 상태
     ------------------------------------------------------------ */
  function agentStatus(id) {
    const a = state.agents[id] || {};
    if (PEOPLE[id].manual) return a.status === 'working' ? 'working' : 'manual';
    return ['working', 'idle', 'done'].indexOf(a.status) >= 0 ? a.status : 'idle';
  }

  function statusLabel(id, status) {
    if (PEOPLE[id].manual) return status === 'working' ? '호출되어 일하는 중' : '수동 호출 전용';
    return STATUS_LABEL[status] || '대기 중';
  }

  function defaultAgents(isRemote) {
    const out = {};
    AGENT_IDS.forEach((id) => {
      if (PEOPLE[id].manual) {
        out[id] = { status: 'manual', task: '호출을 기다리고 있어요 (수동 호출 전용)', updatedAt: null };
      } else {
        out[id] = {
          status: 'idle',
          task: isRemote ? '아직 출근 보고가 없어요' : '대기 중이에요',
          updatedAt: null
        };
      }
    });
    return out;
  }

  function normalizeAgents(raw, isRemote) {
    const base = defaultAgents(isRemote);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      AGENT_IDS.forEach((id) => {
        const v = raw[id];
        if (!v || typeof v !== 'object') return;
        const valid = ['working', 'idle', 'done', 'manual'];
        let status = valid.indexOf(v.status) >= 0 ? v.status : base[id].status;
        if (PEOPLE[id].manual) status = status === 'working' ? 'working' : 'manual';
        else if (status === 'manual') status = 'idle';
        base[id] = {
          status: status,
          task: typeof v.task === 'string' && v.task.trim() ? v.task : base[id].task,
          updatedAt: Number(v.updatedAt) || null
        };
      });
    }
    return base;
  }

  function normalizeMessages(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw.map((v, i) => (v && typeof v === 'object' ? Object.assign({}, v, { id: v.id || 'm-' + i }) : null));
    } else if (raw && typeof raw === 'object') {
      list = Object.keys(raw).map((k) => {
        const v = raw[k];
        return v && typeof v === 'object' ? Object.assign({}, v, { id: v.id || k }) : null;
      });
    }
    return list
      .filter(Boolean)
      .map((m) => ({
        id: String(m.id),
        author: typeof m.author === 'string' ? m.author : 'ceo',
        text: String(m.text == null ? '' : m.text),
        ts: Number(m.ts) || Date.now()
      }))
      .filter((m) => m.text.trim())
      .sort((a, b) => a.ts - b.ts);
  }

  function normalizeTasks(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw.map((v, i) => (v && typeof v === 'object' ? Object.assign({}, v, { id: v.id || 't-' + i }) : null));
    } else if (raw && typeof raw === 'object') {
      list = Object.keys(raw).map((k) => {
        const v = raw[k];
        return v && typeof v === 'object' ? Object.assign({}, v, { id: v.id || k }) : null;
      });
    }
    return list
      .filter(Boolean)
      .map((t, i) => ({
        id: String(t.id),
        title: String(t.title == null ? '' : t.title),
        note: t.note == null ? '' : String(t.note),
        from: typeof t.from === 'string' ? t.from : 'pickle',
        status: t.status === 'done' ? 'done' : 'pending',
        createdAt: Number(t.createdAt) || Date.now(),
        doneAt: Number(t.doneAt) || null
      }))
      .filter((t) => t.title.trim());
  }

  /* ------------------------------------------------------------
     5. 로컬 데모 데이터
     ------------------------------------------------------------ */
  function seedDemo() {
    const now = Date.now();
    const m = 60 * 1000;
    return {
      version: 1,
      agents: {
        pickle: { status: 'working', task: '오늘 블로그 순회 목록 점검 중', updatedAt: now - 2 * m },
        muse: { status: 'working', task: '릴스 아이디어 보드 정리 중', updatedAt: now - 4 * m },
        keyring: { status: 'working', task: '12월 가계부 고정비 분류 중', updatedAt: now - 6 * m },
        buoy: { status: 'done', task: '주말 나들이 후보 3곳 서치 완료!', updatedAt: now - 12 * m },
        claude: { status: 'manual', task: '호출을 기다리고 있어요 (수동 호출 전용)', updatedAt: now - 30 * m }
      },
      messages: [
        { id: 'd1', author: 'pickle', text: '좋은 아침이에요, 대표님! 오늘 블로그 순회 체크리스트 준비해뒀어요. 오전 순회부터 차근차근 돌아볼게요 📋', ts: now - 88 * m },
        { id: 'd2', author: 'muse', text: '워릿 인스타 릴스 아이디어 3개 정리했어요 — 맛집 리뷰형 / 간단 레시피형 / 협찬 오픈형! 대표실에서 골라주시면 바로 초안 잡을게요 🎬', ts: now - 67 * m },
        { id: 'd3', author: 'keyring', text: '12월 가계부 고정비 항목 점검 끝났어요. 이번 주 용돈 잔액도 보기 쉽게 정리해뒀습니다 🔑', ts: now - 49 * m },
        { id: 'd4', author: 'buoy', text: '주말 나들이 후보 3곳 서치 완료! 날씨 좋은 토요일 기준으로 예약 가능한 곳인지 한 번 더 확인해둘게요 🛟', ts: now - 26 * m },
        { id: 'd5', author: 'ceo', text: '다들 좋아요! 오늘도 화이팅 ✨', ts: now - 15 * m },
        { id: 'd6', author: 'pickle', text: '넵! 오후 보고도 사내 채팅방에 바로 올릴게요 🫡', ts: now - 12 * m }
      ],
      tasks: [
        { id: 't1', title: '오늘 콘텐츠 캘린더 최종 확인', note: '뮤즈가 정리한 이번 주 릴스·블로그 일정표를 확인해 주세요.', from: 'muse', status: 'pending', createdAt: now - 40 * m },
        { id: 't2', title: '릴스 초안 2건 게시 승인', note: '맛집 리뷰형 · 간단 레시피형 초안이 대표실에 올라와 있어요.', from: 'muse', status: 'pending', createdAt: now - 30 * m },
        { id: 't3', title: '12월 고정비 내역 확인', note: '키링이 분류한 이번 달 고정비 항목을 검토해 주세요.', from: 'keyring', status: 'pending', createdAt: now - 25 * m },
        { id: 't4', title: '주말 예약 후보 1순위 확정', note: '부이가 찾은 후보 3곳 중 어디로 예약할지 골라주세요.', from: 'buoy', status: 'pending', createdAt: now - 18 * m },
        { id: 't5', title: '블로그 이웃 답방 목록 검토', note: '피클이 준비한 오늘의 답방 목록을 확인해 주세요.', from: 'pickle', status: 'done', createdAt: now - 80 * m, doneAt: now - 55 * m }
      ]
    };
  }

  function saveDemo() {
    if (state.mode !== 'demo') return;
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify({
        version: 1,
        agents: state.agents,
        messages: state.messages,
        tasks: state.tasks
      }));
    } catch (e) { /* 저장 실패는 조용히 무시 */ }
  }

  function loadDemoStore() {
    let store = null;
    try {
      store = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null');
    } catch (e) { store = null; }
    if (!store || !store.messages || !store.tasks || !store.agents) {
      store = seedDemo();
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(store)); } catch (e) {}
    }
    state.agents = normalizeAgents(store.agents, false);
    state.messages = normalizeMessages(store.messages);
    state.tasks = normalizeTasks(store.tasks);
  }

  /* ------------------------------------------------------------
     6. 렌더링
     ------------------------------------------------------------ */
  function renderHeader() {
    const working = AGENT_IDS.some((id) => agentStatus(id) === 'working');
    const workBadge = $('workBadge');
    if (workBadge) workBadge.classList.toggle('is-rest', !working);
    if ($('workBadgeText')) $('workBadgeText').textContent = working ? '근무 중' : '휴식 중';
    const d = new Date();
    if ($('todayChip')) {
      $('todayChip').textContent = '오늘 · ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAY_NAMES[d.getDay()] + '요일';
    }
  }

  function renderAgents() {
    const strip = $('agentStrip');
    if (!strip) return;
    strip.innerHTML = AGENT_IDS.map((id) => {
      const meta = PEOPLE[id];
      const status = agentStatus(id);
      const label = statusLabel(id, status);
      const a = state.agents[id] || {};
      return `
        <button type="button" class="agent-card tone-${meta.tone} ${meta.manual ? 'is-manual-card' : ''}"
                data-agent="${id}" title="${esc(meta.name)}의 보고 보기">
          ${meta.manual ? '<span class="agent-manual-badge">수동 호출 전용</span>' : ''}
          <span class="agent-top">
            <span class="agent-avatar" aria-hidden="true">${meta.emoji}</span>
            <span class="agent-status-dot is-${status}" title="${esc(label)}"></span>
          </span>
          <span class="agent-name-row">
            <span class="agent-name">${esc(meta.name)}</span>
            <span class="agent-role">${esc(meta.role)}</span>
          </span>
          <p class="agent-desc">${esc(meta.desc)}</p>
          <span class="agent-state is-${status}"><i class="dot dot-${status}"></i>${esc(label)}</span>
        </button>`;
    }).join('');
  }

  function renderStats() {
    const box = $('stats');
    if (!box) return;
    const active = AGENT_IDS.filter((id) => !PEOPLE[id].manual && ['working', 'idle', 'done'].indexOf(agentStatus(id)) >= 0).length;
    const doneCount = state.tasks.filter((t) => t.status === 'done').length;
    const pendingCount = state.tasks.filter((t) => t.status !== 'done').length;
    const stats = [
      { cls: 'is-lav', num: active, unit: '/5', label: '출근 AI', sub: '클로드 수동 호출' },
      { cls: 'is-mint', num: doneCount, unit: '건', label: '오늘 완료', sub: '승인 완료 기준' },
      { cls: 'is-pink', num: pendingCount, unit: '건', label: '내 차례(워릿 확인)', sub: '대표실에서 확인' },
      { cls: 'is-cream', num: state.messages.length, unit: '개', label: '협업 메모', sub: '사내 채팅방' }
    ];
    box.innerHTML = stats.map((s) => `
      <div class="stat ${s.cls}">
        <div class="stat-num">${s.num}<small>${s.unit}</small></div>
        <div class="stat-label">${esc(s.label)}</div>
        <div class="stat-sub">${esc(s.sub)}</div>
      </div>`).join('');
  }

  function renderFloor() {
    const grid = $('floorGrid');
    if (!grid) return;
    const layout = [
      { cls: 'd-pickle', id: 'pickle' },
      { cls: 'd-muse', id: 'muse' },
      { cls: 'd-claude', id: 'claude' },
      { cls: 'd-keyring', id: 'keyring' },
      { cls: 'd-decor', decor: true },
      { cls: 'd-buoy', id: 'buoy' }
    ];
    grid.innerHTML = layout.map((item) => {
      if (item.decor) {
        return `<div class="floor-decor ${item.cls}" aria-hidden="true"><span class="decor-emoji">☕ 🪴</span>휴게 코너<small>잠깐 쉬어가는 자리</small></div>`;
      }
      const id = item.id;
      const meta = PEOPLE[id];
      const status = agentStatus(id);
      const task = (state.agents[id] && state.agents[id].task) || '대기 중이에요';
      const bubbleCls = meta.manual && status !== 'working' ? 'bubble is-manual-bubble' : 'bubble';
      return `
        <button type="button" class="desk ${item.cls} tone-${meta.tone} ${status === 'working' ? 'is-working' : ''}"
                data-desk-agent="${id}" title="${esc(meta.name)} 책상 · 눌러서 담당 팀 보기">
          <span class="${bubbleCls}">${esc(task)}</span>
          <span class="desk-person">
            <span class="desk-avatar" aria-hidden="true">${meta.emoji}</span>
            <span class="desk-name">${esc(meta.name)} <small>${esc(meta.role)}</small></span>
          </span>
          <span class="desk-table">
            <span class="desk-gadget" aria-hidden="true">${meta.gadget}</span>
            <span class="desk-mug" aria-hidden="true">${meta.mug}</span>
            <span class="desk-status"><i class="dot dot-${status}"></i>${esc(statusLabel(id, status))}</span>
          </span>
        </button>`;
    }).join('');
  }

  function renderChat(opts) {
    opts = opts || {};
    const feed = $('chatFeed');
    const filters = $('chatFilters');
    if (!feed || !filters) return;

    const filterIds = ['all', 'ceo'].concat(AGENT_IDS);
    filters.innerHTML = filterIds.map((id) => {
      const label = id === 'all' ? '전체' : PEOPLE[id].name;
      const on = state.chatFilter === id;
      return `<button type="button" class="filter-chip ${on ? 'active' : ''}" data-filter="${id}" aria-pressed="${on}">${esc(label)}</button>`;
    }).join('');

    const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 140;
    const list = state.messages.filter((m) => state.chatFilter === 'all' || m.author === state.chatFilter);

    if (!list.length) {
      const text = state.chatFilter === 'all'
        ? '아직 나눈 협업 메모가 없어요.<br>아래에서 첫 메모를 남겨보세요!'
        : esc(person(state.chatFilter).name) + '의 메모가 아직 없어요.';
      feed.innerHTML = `<div class="chat-empty"><b>💭</b>${text}</div>`;
      return;
    }

    let html = '';
    let lastDay = '';
    list.forEach((m) => {
      const dk = dayKey(m.ts);
      if (dk !== lastDay) {
        html += `<div class="date-divider"><span>${esc(dateDividerLabel(m.ts))}</span></div>`;
        lastDay = dk;
      }
      const p = person(m.author);
      const self = m.author === 'ceo';
      html += `
        <div class="msg ${self ? 'msg-self' : ''}">
          <span class="msg-avatar tone-${p.tone}" aria-hidden="true">${p.emoji}</span>
          <div class="msg-body">
            <div class="msg-meta">
              <span class="msg-name">${esc(p.name)}</span>
              <span class="msg-role tone-${p.tone}">${esc(p.role)}</span>
              <span class="msg-time">${esc(fmtTime(m.ts))}</span>
            </div>
            <div class="msg-bubble">${esc(m.text)}</div>
          </div>
        </div>`;
    });
    feed.innerHTML = html;

    if (opts.forceScroll || nearBottom) {
      requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
    }
  }

  function taskCardHtml(task, isDone) {
    const p = person(task.from || 'pickle');
    const busy = !!state.approving[task.id];
    const timeText = isDone
      ? (task.doneAt ? fmtTime(task.doneAt) + ' 확인' : '확인 완료')
      : (task.createdAt ? fmtTime(task.createdAt) : '');
    return `
      <article class="task-card tone-${p.tone} ${isDone ? 'is-done' : ''}">
        <div class="task-top">
          <div>
            <h4 class="task-title">${esc(task.title || '제목 없는 업무')}</h4>
            ${task.note ? `<p class="task-note">${esc(task.note)}</p>` : ''}
          </div>
          ${isDone
            ? '<span class="task-done-badge">✓ 확인 완료</span>'
            : `<button type="button" class="task-btn" data-approve="${esc(task.id)}" ${busy ? 'disabled' : ''}>${busy ? '처리 중…' : '확인 완료 ✓'}</button>`}
        </div>
        <div class="task-meta">
          <span class="task-from">${p.emoji} ${esc(p.name)}</span>
          <span>${esc(timeText)}</span>
        </div>
      </article>`;
  }

  function renderCEO() {
    const pendingEl = $('ceoTasksPending');
    const doneEl = $('ceoTasksDone');
    const chip = $('ceoCountChip');
    if (!pendingEl || !doneEl || !chip) return;

    const pending = state.tasks.filter((t) => t.status !== 'done').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const done = state.tasks.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt || b.createdAt || 0) - (a.doneAt || a.createdAt || 0));

    chip.textContent = '확인 대기 ' + pending.length + '건';
    pendingEl.innerHTML = pending.length
      ? pending.map((t) => taskCardHtml(t, false)).join('')
      : '<div class="empty-state"><b>🎉</b>대표님이 확인할 일이 없어요!<br>잠깐 티타임 즐겨주세요 ☕</div>';
    doneEl.innerHTML = done.length
      ? done.map((t) => taskCardHtml(t, true)).join('')
      : '<div class="empty-state"><b>🌱</b>아직 처리 완료된 일이 없어요.</div>';
  }

  function renderTeams() {
    Object.keys(TEAMS).forEach((key) => {
      const team = TEAMS[key];
      const membersEl = $(team.membersEl);
      const feedEl = $(team.feedEl);
      if (!membersEl || !feedEl) return;

      membersEl.innerHTML = team.ids.map((id) => {
        const meta = PEOPLE[id];
        const status = agentStatus(id);
        const task = (state.agents[id] && state.agents[id].task) || '대기 중이에요';
        const tags = (meta.tags || []).map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')
          + (meta.manual ? '<span class="tag tag-manual">수동 호출 전용</span>' : '');
        return `
          <article class="member-card tone-${meta.tone}">
            <div class="member-top">
              <span class="member-avatar" aria-hidden="true">${meta.emoji}</span>
              <div>
                <div class="member-name-row">
                  <span class="member-name">${esc(meta.name)}</span>
                  <span class="member-role">${esc(meta.role)}</span>
                </div>
                <p class="member-desc">${esc(meta.desc)}</p>
              </div>
            </div>
            <span class="member-status"><i class="dot dot-${status}"></i>${esc(statusLabel(id, status))}</span>
            <div class="member-task">📌 ${esc(task)}</div>
            <div class="member-tags">${tags}</div>
          </article>`;
      }).join('');

      const msgs = state.messages.filter((m) => team.ids.indexOf(m.author) >= 0).slice(-4);
      feedEl.innerHTML = msgs.length
        ? msgs.map((m) => {
            const p = person(m.author);
            return `
              <div class="mini-msg tone-${p.tone}">
                <span class="mini-avatar" aria-hidden="true">${p.emoji}</span>
                <div class="mini-body">
                  <div class="mini-meta">
                    <span class="mini-name">${esc(p.name)}</span>
                    <span>${esc(p.role)}</span>
                    <span>${esc(fmtTime(m.ts))}</span>
                  </div>
                  <div class="mini-text">${esc(m.text)}</div>
                </div>
              </div>`;
          }).join('')
        : '<div class="empty-state"><b>💬</b>아직 팀 보고가 없어요.</div>';
    });
  }

  function renderPersonaRow() {
    const row = $('personaRow');
    if (!row) return;
    row.innerHTML = PERSONA_IDS.map((id) => {
      const meta = PEOPLE[id];
      const active = state.persona === id;
      const label = id === 'ceo' ? '대표(워릿)' : meta.name + ' ' + meta.emoji;
      return `<button type="button" class="persona-chip p-${id} ${active ? 'active' : ''}" role="radio" aria-checked="${active}" data-persona="${id}">${esc(label)}</button>`;
    }).join('');
  }

  function renderQuickRow() {
    const row = $('quickRow');
    if (!row) return;
    row.innerHTML = QUICK_NOTES.map((text) => `<button type="button" class="quick-chip" data-quick="${esc(text)}">${esc(text)}</button>`).join('');
  }

  function renderAll(opts) {
    opts = opts || {};
    renderHeader();
    renderAgents();
    renderStats();
    renderFloor();
    renderChat(opts);
    renderCEO();
    renderTeams();
  }

  /* ------------------------------------------------------------
     7. 탭 이동
     ------------------------------------------------------------ */
  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      const on = panel.id === 'panel-' + tab;
      panel.classList.toggle('active', on);
      panel.hidden = !on;
    });
    if (tab === 'chat') renderChat({ forceScroll: true });
    if (tab === 'ceo') renderCEO();
    if (tab === 'content' || tab === 'ops') renderTeams();
  }

  /* ------------------------------------------------------------
     8. Firebase Realtime Database (REST + EventSource)
     ------------------------------------------------------------ */
  function updateModeUI() {
    const badge = $('firebaseBadge');
    const label = $('firebaseBadgeText');
    const chip = $('modeChip');
    const foot = $('footMode');
    if (!badge || !label || !chip || !foot) return;
    const status = state.fb.status;
    badge.classList.remove('is-connected', 'is-error');
    chip.classList.remove('is-connected', 'is-error');

    if (status === 'connected') {
      badge.classList.add('is-connected');
      label.textContent = 'Firebase 연결됨';
      chip.classList.add('is-connected');
      chip.textContent = '● 실시간 DB 연결됨 · Firebase Realtime Database';
      foot.textContent = 'Firebase Realtime Database와 실시간으로 연결되어 있어요. 어느 기기에서 남긴 메모든 이 화면에 바로 나타나요.';
    } else if (status === 'error') {
      badge.classList.add('is-error');
      label.textContent = 'Firebase 연결 오류';
      chip.classList.add('is-error');
      chip.textContent = '연결 오류 · 로컬 데모로 표시 중';
      foot.textContent = 'Firebase에 연결하지 못해 로컬 데모로 표시 중이에요.'
        + (state.fb.detail ? ' (' + state.fb.detail + ')' : '')
        + ' js/firebase-config.js 설정과 Realtime Database 규칙을 확인해 주세요.';
    } else if (status === 'connecting') {
      label.textContent = 'Firebase 연결 중…';
      chip.textContent = '실시간 DB에 연결하는 중…';
      foot.textContent = 'Firebase Realtime Database에 연결하는 중이에요…';
    } else {
      label.textContent = 'Firebase 연결 대기';
      chip.textContent = '로컬 데모로 미리 보는 중';
      foot.innerHTML = '로컬 데모 모드로 동작 중이에요. <code>js/firebase-config.js</code>에 Firebase 설정을 넣으면 실시간으로 연결돼요.';
    }
    badge.title = 'Firebase Realtime Database 연결 상태' + (state.fb.detail ? ' · ' + state.fb.detail : '');
  }

  function enterFirebaseMode() {
    if (state.mode === 'firebase') return;
    state.mode = 'firebase';
    state.agents = defaultAgents(true);
    state.messages = [];
    state.tasks = [];
    state.fb.loaded = {};
  }

  function applyRemote(path, data) {
    if (path === 'agents') {
      state.agents = normalizeAgents(data, true);
    } else if (path === 'messages') {
      state.messages = normalizeMessages(data);
    } else if (path === 'tasks') {
      state.tasks = normalizeTasks(data);
    }
  }

  // /office 전체를 한 번에 읽어 세 영역(agents·tasks·messages)에 반영합니다.
  // (EventSource 스트림도 /office 하나만 열어 연결 수를 아껴요 — 모바일 브라우저의
  //  호스트당 연결 한도(약 6개) 안에서 안정적으로 동작)
  async function refreshOffice() {
    if (!state.fb.base) return;
    try {
      const res = await fetch(state.fb.base + '/office.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = (await res.json()) || {};
      if (state.mode !== 'firebase') enterFirebaseMode();
      applyRemote('agents', data.agents);
      applyRemote('tasks', data.tasks);
      applyRemote('messages', data.messages);
      state.fb.loaded = { agents: true, tasks: true, messages: true };
      if (state.fb.status !== 'connected') {
        state.fb.status = 'connected';
        state.fb.detail = '';
        updateModeUI();
      }
      renderAll();
    } catch (err) {
      if (state.mode !== 'firebase') {
        state.fb.status = 'error';
        state.fb.detail = err && err.message ? err.message : '연결 실패';
        updateModeUI();
      }
    }
  }

  function startOfficeStream() {
    if (typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource(state.fb.base + '/office.json');
      state.fb.es = es;
      let timer = null;
      const scheduleRefresh = () => {
        clearTimeout(timer);
        timer = setTimeout(refreshOffice, 150);
      };
      es.addEventListener('put', scheduleRefresh);
      es.addEventListener('patch', scheduleRefresh);
      es.onmessage = scheduleRefresh;
      es.onopen = () => {
        if (state.fb.status !== 'connected') refreshOffice();
      };
      // onerror: EventSource가 자동으로 재연결을 시도합니다.
    } catch (e) { /* EventSource 미지원 시 초기 fetch 결과만 사용 */ }
  }

  function initFirebase() {
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || Object.keys(cfg).length === 0) {
      state.fb.status = 'idle';
      updateModeUI();
      return;
    }
    let base = cfg.databaseURL || '';
    if (!base && cfg.projectId) base = 'https://' + cfg.projectId + '-default-rtdb.firebaseio.com';
    base = String(base).replace(/\/+$/, '');
    if (!base) {
      state.fb.status = 'error';
      state.fb.detail = 'databaseURL 또는 projectId가 필요해요';
      updateModeUI();
      return;
    }
    state.fb.base = base;
    state.fb.status = 'connecting';
    updateModeUI();
    refreshOffice();
    startOfficeStream();
  }

  async function fbRequest(pathSuffix, options) {
    const res = await fetch(state.fb.base + pathSuffix + '.json', options);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res;
  }

  /* ------------------------------------------------------------
     9. 동작: 메모 보내기 / 승인하기
     ------------------------------------------------------------ */
  async function handleSend() {
    const input = $('msgInput');
    const sendBtn = $('sendBtn');
    if (!input || !sendBtn) return;
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    if (state.sending) return;
    state.sending = true;
    sendBtn.disabled = true;

    const msg = { author: state.persona, text: text, ts: Date.now() };
    try {
      if (state.mode === 'firebase') {
        await fbRequest('/office/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg)
        });
        input.value = '';
        await refreshOffice();
      } else {
        state.messages.push(Object.assign({ id: 'd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) }, msg));
        state.messages = normalizeMessages(state.messages);
        saveDemo();
        input.value = '';
      }
      renderAll({ forceScroll: true });
    } catch (e) {
      showToast('전송하지 못했어요 · Firebase 연결과 DB 규칙을 확인해 주세요');
    } finally {
      state.sending = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  async function approveTask(id) {
    if (!id || state.approving[id]) return;
    state.approving[id] = true;
    renderCEO();
    try {
      if (state.mode === 'firebase') {
        await fbRequest('/office/tasks/' + encodeURIComponent(id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'done', doneAt: Date.now() })
        });
        await refreshOffice();
      } else {
        const task = state.tasks.find((t) => t.id === id);
        if (task) {
          task.status = 'done';
          task.doneAt = Date.now();
          saveDemo();
        }
        renderAll();
      }
      showToast('확인 완료! 대표실에 기록했어요 ✨');
    } catch (e) {
      showToast('처리하지 못했어요 · 잠시 후 다시 시도해 주세요');
    } finally {
      delete state.approving[id];
      renderCEO();
    }
  }

  /* ------------------------------------------------------------
     10. 이벤트 연결
     ------------------------------------------------------------ */
  function bindEvents() {
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    const strip = $('agentStrip');
    if (strip) {
      strip.addEventListener('click', (e) => {
        const card = e.target.closest('[data-agent]');
        if (!card) return;
        state.chatFilter = card.dataset.agent;
        switchTab('chat');
        renderChat({ forceScroll: true });
      });
    }

    const floorGrid = $('floorGrid');
    if (floorGrid) {
      floorGrid.addEventListener('click', (e) => {
        const desk = e.target.closest('[data-desk-agent]');
        if (!desk) return;
        const id = desk.dataset.deskAgent;
        if (PEOPLE[id] && PEOPLE[id].team) switchTab(PEOPLE[id].team);
      });
    }

    const filters = $('chatFilters');
    if (filters) {
      filters.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-filter]');
        if (!chip) return;
        state.chatFilter = chip.dataset.filter;
        renderChat({ forceScroll: true });
      });
    }

    const personaRow = $('personaRow');
    if (personaRow) {
      personaRow.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-persona]');
        if (!chip) return;
        state.persona = chip.dataset.persona;
        renderPersonaRow();
      });
    }

    const quickRow = $('quickRow');
    if (quickRow) {
      quickRow.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-quick]');
        if (!chip) return;
        const input = $('msgInput');
        if (input) {
          input.value = chip.dataset.quick;
          input.focus();
        }
      });
    }

    const sendBtn = $('sendBtn');
    if (sendBtn) sendBtn.addEventListener('click', handleSend);

    const msgInput = $('msgInput');
    if (msgInput) {
      msgInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          handleSend();
        }
      });
    }

    const pendingEl = $('ceoTasksPending');
    if (pendingEl) {
      pendingEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-approve]');
        if (!btn) return;
        approveTask(btn.dataset.approve);
      });
    }

    document.querySelectorAll('[data-goto-chat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.chatFilter = 'all';
        switchTab('chat');
        renderChat({ forceScroll: true });
      });
    });

    // 같은 브라우저의 다른 탭과 데모 데이터 동기화
    window.addEventListener('storage', (e) => {
      if (state.mode !== 'demo' || e.key !== DEMO_KEY || !e.newValue) return;
      try {
        const store = JSON.parse(e.newValue);
        state.agents = normalizeAgents(store.agents, false);
        state.messages = normalizeMessages(store.messages);
        state.tasks = normalizeTasks(store.tasks);
        renderAll();
      } catch (err) { /* 무시 */ }
    });
  }

  /* ------------------------------------------------------------
     11. 시작
     ------------------------------------------------------------ */
  function bootstrap() {
    loadDemoStore();
    renderPersonaRow();
    renderQuickRow();
    bindEvents();
    updateModeUI();
    initFirebase();
    renderAll({ forceScroll: true });
    switchTab('floor');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
