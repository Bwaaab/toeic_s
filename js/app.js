import { CONFIG } from './config.js?v=20261222g';
import { fetchAllData, postAction, isDemoMode } from './api.js?v=20261222g';
import { renderStudyTimeChart, renderMockScoreChart } from './charts.js?v=20261222g';
import { computeMemberRpgProfile, evaluateDailyQuests } from './rpg.js?v=20261222g';

const AUTH_STORAGE_KEY = 'toeic_study_current_user_v1';
const CACHE_STORAGE_KEY = 'toeic_study_cache_v1';
const INSTALL_DISMISSED_KEY = 'toeic_install_dismissed_v1';
const EXAM_DATE_PREF_KEY = 'toeic_study_exam_dates_v1';

let deferredInstallPrompt = null;
let installPopupShownThisSession = false;
let lastSilentSyncAt = 0;

function saveCache() {
  try {
    localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({
        members: state.members,
        dailyLogs: state.dailyLogs,
        mockExams: state.mockExams,
        messages: state.messages,
        requireRoomCode: state.requireRoomCode,
      })
    );
  } catch (_) {
    // ignore quota errors
  }
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.members)) return false;
    state.members = data.members;
    state.dailyLogs = data.dailyLogs || [];
    state.mockExams = data.mockExams || [];
    state.messages = data.messages || [];
    if (typeof data.requireRoomCode === 'boolean') {
      state.requireRoomCode = data.requireRoomCode;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function clearCache() {
  localStorage.removeItem(CACHE_STORAGE_KEY);
}

const state = {
  members: [],
  dailyLogs: [],
  mockExams: [],
  messages: [],
  requireRoomCode: CONFIG.REQUIRE_ROOM_CODE,
  currentUser: null, // { member_id, pin, inviteCode }
  showMsgHistory: false,
  pendingGateAvatar: '',
  pendingModalAvatar: '',
};

function compressAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('이미지 파일만 선택할 수 있습니다.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('지원하지 않는 이미지 형식입니다.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // 중앙 정사각형 크롭
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 38000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderAvatarHtml(member, fallbackEmoji) {
  if (member && member.avatar_data && member.avatar_data.startsWith('data:image/')) {
    return `<img src="${escapeHtml(member.avatar_data)}" alt="${escapeHtml(member.name)}" />`;
  }
  return fallbackEmoji || '🧙';
}

function setPreviewBox(elId, dataUrl, fallbackEmoji = '🧙') {
  const box = document.getElementById(elId);
  if (!box) return;
  if (dataUrl && dataUrl.startsWith('data:image/')) {
    box.innerHTML = `<img src="${escapeHtml(dataUrl)}" alt="프로필 미리보기" />`;
  } else {
    box.textContent = fallbackEmoji;
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPastDates(days) {
  const list = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    list.push(`${y}-${m}-${day}`);
  }
  return list;
}

function formatMinutes(mins) {
  const m = Number(mins) || 0;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}분`;
  if (r === 0) return `${h}시간`;
  return `${h}시간 ${r}분`;
}

function getMemberById(id) {
  return state.members.find((m) => m.member_id === id) || null;
}

function getCurrentMember() {
  if (!state.currentUser) return null;
  return getMemberById(state.currentUser.member_id);
}

function loadSavedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.member_id && parsed.pin && parsed.inviteCode) {
        state.currentUser = parsed;
      }
    }
  } catch (_) {
    // ignore
  }
}

function saveAuth(member_id, pin, inviteCode) {
  state.currentUser = {
    member_id,
    pin,
    inviteCode: inviteCode || (state.currentUser ? state.currentUser.inviteCode : ''),
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state.currentUser));
}

function clearAuth() {
  state.currentUser = null;
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

function showInviteGate() {
  document.getElementById('inviteGate').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
}

function showAppShell() {
  document.getElementById('inviteGate').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  maybeShowInstallPopup();
}

function getMobileInstallEnv() {
  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isKakao = /KAKAOTALK/i.test(ua);
  const isTouch =
    window.matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints || 0) > 0;
  const isMobile =
    isIOS || isAndroid || /Mobi|Tablet/i.test(ua) || (isTouch && window.innerWidth <= 1180);
  return { isStandalone, isIOS, isAndroid, isKakao, isMobile };
}

function updateInstallHeaderButton() {
  const btn = document.getElementById('installHeaderBtn');
  if (!btn) return;
  const env = getMobileInstallEnv();
  const shouldShow = !env.isStandalone && (env.isMobile || Boolean(deferredInstallPrompt));
  btn.classList.toggle('hidden', !shouldShow);
}

function openInstallModal() {
  renderInstallModalBody();
  document.getElementById('installModal').classList.remove('hidden');
}

function renderInstallModalBody() {
  const body = document.getElementById('installModalBody');
  if (!body) return;
  const { isIOS, isKakao } = getMobileInstallEnv();

  if (deferredInstallPrompt) {
    body.innerHTML = `
      <button id="installNativeBtn" type="button" class="btn btn-gold btn-lg btn-block pixel-font">
        ⬇️ 바로 설치하기
      </button>
    `;
    document.getElementById('installNativeBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      closeInstallModal();
      if (choice && choice.outcome === 'accepted') {
        localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
        showToast('📱 홈 화면에 설치되었습니다!');
      }
    });
    return;
  }

  if (isKakao) {
    body.innerHTML = `
      <div class="install-steps">
        <div class="install-step-item">
          <span class="install-step-num pixel-font">1</span>
          <span>카카오톡 화면 우측 하단 <strong>⋮</strong> → <strong>다른 브라우저로 열기</strong></span>
        </div>
        <div class="install-step-item">
          <span class="install-step-num pixel-font">2</span>
          <span>${isIOS ? 'Safari에서 <strong>공유(⬆️) → 홈 화면에 추가</strong>' : 'Chrome에서 <strong>바로 설치하기</strong> 누르기'}</span>
        </div>
      </div>
    `;
    return;
  }

  if (isIOS) {
    body.innerHTML = `
      <div class="install-steps">
        <div class="install-step-item">
          <span class="install-step-num pixel-font">1</span>
          <span>Safari ${window.innerWidth >= 700 ? '상단' : '하단'}의 <strong>공유 버튼 (⬆️)</strong> 누르기</span>
        </div>
        <div class="install-step-item">
          <span class="install-step-num pixel-font">2</span>
          <span>메뉴를 올려서 <strong>홈 화면에 추가 ➕</strong> 선택</span>
        </div>
      </div>
    `;
    return;
  }

  body.innerHTML = `
    <div class="install-steps">
      <div class="install-step-item">
        <span class="install-step-num pixel-font">1</span>
        <span>브라우저 우측 상단 <strong>메뉴 (⋮)</strong> 누르기</span>
      </div>
      <div class="install-step-item">
        <span class="install-step-num pixel-font">2</span>
        <span><strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong> 선택</span>
      </div>
    </div>
  `;
}

function maybeShowInstallPopup() {
  updateInstallHeaderButton();
  if (installPopupShownThisSession) return;
  if (localStorage.getItem(INSTALL_DISMISSED_KEY) === '1') return;
  const env = getMobileInstallEnv();
  if ((!env.isMobile && !deferredInstallPrompt) || env.isStandalone) return;

  installPopupShownThisSession = true;
  openInstallModal();
}

function closeInstallModal() {
  document.getElementById('installModal').classList.add('hidden');
}

function switchGateTab(tab) {
  const isLogin = tab === 'login';
  document.getElementById('gateTabLogin').classList.toggle('active', isLogin);
  document.getElementById('gateTabRegister').classList.toggle('active', !isLogin);
  document.getElementById('gateLoginForm').classList.toggle('hidden', !isLogin);
  document.getElementById('gateRegisterForm').classList.toggle('hidden', isLogin);
}

function showToast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3200);
}

function setLoading(isLoading) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !isLoading);
}

function calcStreak(memberId) {
  const goal = CONFIG.DAILY_GOAL_MINUTES;
  const activeDates = new Set(
    state.dailyLogs
      .filter((l) => l.member_id === memberId && l.study_minutes >= goal)
      .map((l) => l.date)
  );
  let streak = 0;
  const cursor = new Date();
  const todayStr = getTodayStr();
  if (!activeDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;
    if (activeDates.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function getAllMemberProfiles() {
  const today = getTodayStr();
  const last7 = new Set(getPastDates(7));

  return state.members.map((member, index) => {
    const streak = calcStreak(member.member_id);
    const rpg = computeMemberRpgProfile({
      member,
      memberIndex: index,
      dailyLogs: state.dailyLogs,
      mockExams: state.mockExams,
      messages: state.messages,
      streak,
      dailyGoalMinutes: CONFIG.DAILY_GOAL_MINUTES,
    });
    const logs = state.dailyLogs.filter((l) => l.member_id === member.member_id);
    const weekMin = logs
      .filter((l) => last7.has(l.date))
      .reduce((s, l) => s + (Number(l.study_minutes) || 0), 0);
    const todayLog = logs.find((l) => l.date === today) || null;
    const todayQuest = evaluateDailyQuests(todayLog, CONFIG.DAILY_GOAL_MINUTES);

    return {
      member,
      streak,
      weekMin,
      todayLog,
      todayQuest,
      ...rpg,
    };
  });
}

function getLocalExamDatePref(memberId) {
  if (!memberId) return '';
  try {
    const map = JSON.parse(localStorage.getItem(EXAM_DATE_PREF_KEY) || '{}');
    return String(map[memberId] || '');
  } catch (_) {
    return '';
  }
}

function setLocalExamDatePref(memberId, dateStr) {
  if (!memberId) return;
  try {
    const map = JSON.parse(localStorage.getItem(EXAM_DATE_PREF_KEY) || '{}');
    map[memberId] = String(dateStr || '');
    localStorage.setItem(EXAM_DATE_PREF_KEY, JSON.stringify(map));
  } catch (_) {
    // ignore
  }
}

function formatExamOptionLabel(dateStr) {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const d = new Date(`${dateStr}T00:00:00`);
  const dow = days[d.getDay()] || '';
  return `${dateStr} (${dow})`;
}

function getNextExamDateStr() {
  const todayStr = getTodayStr();
  const cur = getCurrentMember();
  const customDate =
    (cur && cur.target_exam_date) ||
    (cur && getLocalExamDatePref(cur.member_id)) ||
    '';
  if (customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate)) {
    return customDate;
  }
  const list = Array.isArray(CONFIG.OFFICIAL_EXAM_DATES) ? CONFIG.OFFICIAL_EXAM_DATES : [];
  const next = list.find((d) => d >= todayStr);
  return next || CONFIG.TARGET_EXAM_DATE;
}

function updateHeaderMeta() {
  document.getElementById('studyTitle').textContent = CONFIG.STUDY_TITLE;
  document.title = CONFIG.STUDY_TITLE;

  const nextExamDate = getNextExamDateStr();
  const target = new Date(`${nextExamDate}T00:00:00`);
  const today = new Date(`${getTodayStr()}T00:00:00`);
  const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
  const shortDate = nextExamDate.slice(5).replace('-', '/');
  const ddayEl = document.getElementById('ddayBadge');
  if (diffDays > 0) {
    ddayEl.textContent = `D-${diffDays} (${shortDate})`;
    ddayEl.title = `다음 토익 정기시험: ${nextExamDate}`;
  } else if (diffDays === 0) {
    ddayEl.textContent = `🔥 D-Day (${shortDate})`;
  } else {
    ddayEl.textContent = `D+${Math.abs(diffDays)}`;
  }

  const modeBadge = document.getElementById('modeBadge');
  const demoBanner = document.getElementById('demoBanner');
  if (isDemoMode()) {
    modeBadge.textContent = '데모';
    modeBadge.className = 'badge badge-warning';
    modeBadge.classList.remove('hidden');
    demoBanner.classList.remove('hidden');
  } else {
    modeBadge.classList.add('hidden');
    demoBanner.classList.add('hidden');
  }
}

function updateProfileUI(profiles) {
  const member = getCurrentMember();
  const nameEl = document.getElementById('profileName');
  const dotEl = document.getElementById('profileDot');
  const authorDisplay = document.getElementById('logAuthorDisplay');

  if (member) {
    const p = profiles.find((x) => x.member.member_id === member.member_id);
    const lvText = p ? `Lv.${p.levelInfo.level} ` : '';
    nameEl.textContent = `${lvText}${member.name}`;
    dotEl.style.background = member.color || '#38BDF8';
    authorDisplay.innerHTML = `<span class="avatar-dot" style="background:${escapeHtml(member.color)}"></span> ${escapeHtml(lvText + member.name)} (목표 ${member.target_score}점)`;
  } else {
    nameEl.textContent = '로그인 / 등록';
    dotEl.style.background = '#94a3b8';
    authorDisplay.textContent = '우측 상단에서 모험가 아이디를 선택해 주세요';
  }
}

function renderShoutbox() {
  const feedBox = document.getElementById('messageFeedBox');
  const countBadge = document.getElementById('msgCountBadge');
  const currentId = state.currentUser ? state.currentUser.member_id : null;

  const sorted = [...state.messages].sort((a, b) =>
    (b.created_at || b.date || '').localeCompare(a.created_at || a.date || '')
  );

  countBadge.textContent = String(sorted.length);

  if (sorted.length === 0) {
    feedBox.innerHTML = `<span class="dialogue-empty">첫 메시지를 남겨보세요.</span>`;
    return;
  }

  feedBox.innerHTML = sorted
    .slice(0, 15)
    .map((msg) => {
      const authorIdx = state.members.findIndex((m) => m.member_id === msg.member_id);
      const author = authorIdx >= 0 ? state.members[authorIdx] : null;
      const isMine = currentId && msg.member_id === currentId;
      const dateShort = msg.date ? msg.date.slice(5).replace('-', '/') : '';
      return `
        <div class="msg-feed-item">
          <div class="msg-feed-left">
            <div class="avatar-mini" style="width:24px; height:24px; font-size:0.75rem; background:${escapeHtml(author ? author.color : '#334155')}">
              ${renderAvatarHtml(author, '🧙')}
            </div>
            <div class="msg-feed-body">
              <strong class="msg-feed-author pixel-font" style="color:${escapeHtml(author ? author.color : '#38BDF8')}">${escapeHtml(author ? author.name : '길드원')}</strong>
              <span class="msg-feed-text">${escapeHtml(msg.content)}</span>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
            <span class="dialogue-time">${escapeHtml(dateShort)}</span>
            ${isMine ? `<button type="button" class="btn btn-danger-ghost" style="padding:2px 5px; min-height:24px;" data-delete-msg="${escapeHtml(msg.msg_id)}">✕</button>` : ''}
          </div>
        </div>
      `;
    })
    .join('');
}

function renderDailyQuestBoard(profiles) {
  const listEl = document.getElementById('dailyQuestList');
  const progressBadge = document.getElementById('questProgressBadge');
  const allClearBadge = document.getElementById('questAllClearBadge');

  const currentMember = getCurrentMember();
  const profile = currentMember
    ? profiles.find((p) => p.member.member_id === currentMember.member_id)
    : null;

  const evalResult = profile
    ? profile.todayQuest
    : evaluateDailyQuests(null, CONFIG.DAILY_GOAL_MINUTES);

  progressBadge.textContent = `${evalResult.completedCount}/${evalResult.totalCount}`;
  allClearBadge.classList.toggle('hidden', !evalResult.allClear);

  listEl.innerHTML = evalResult.quests
    .map(
      (q) => `
      <div class="quest-item ${q.done ? 'quest-done' : ''}">
        <div class="quest-left">
          <span class="quest-icon">${q.icon}</span>
          <div>
            <div class="quest-title">${escapeHtml(q.label)}</div>
            <div class="quest-sub">${escapeHtml(q.progressText)}</div>
          </div>
        </div>
        <span class="quest-status pixel-font ${q.done ? 'done' : 'todo'}">
          ${q.done ? 'CLEAR' : `+${q.rewardExp}`}
        </span>
      </div>
    `
    )
    .join('');
}

function renderDashboard(profiles) {
  const today = getTodayStr();
  const todayLogs = state.dailyLogs.filter((l) => l.date === today && l.study_minutes > 0);

  renderShoutbox();
  renderDailyQuestBoard(profiles);

  // 1단 왼쪽: 컴팩트 길드 랭킹 (총 EXP 순)
  const summaryBadge = document.getElementById('rankingSummaryBadge');
  summaryBadge.textContent = `오늘 ${todayLogs.length}/${state.members.length}명 완료`;

  const rankListEl = document.getElementById('compactLeaderboardList');
  const ranked = [...profiles].sort((a, b) => b.levelInfo.totalExp - a.levelInfo.totalExp);
  const medals = ['🥇', '🥈', '🥉'];

  if (ranked.length === 0) {
    rankListEl.innerHTML = `<p class="member-empty" style="padding:12px 4px;">아직 등록된 모험가가 없습니다.</p>`;
  } else {
    rankListEl.innerHTML = ranked
      .map(
        (p, idx) => `
        <div class="compact-rank-row">
          <div class="compact-rank-left">
            <span class="rank-medal pixel-font" style="min-width:24px; text-align:center;">${medals[idx] || `${idx + 1}`}</span>
            <div class="avatar-mini" style="background:${escapeHtml(p.member.color)}">${renderAvatarHtml(p.member, p.avatar)}</div>
            <div style="min-width:0;">
              <div class="compact-rank-name">${escapeHtml(p.member.name)}</div>
              <div class="feed-meta">
                <span class="pixel-font text-gold">Lv.${p.levelInfo.level}</span>
                · ${formatMinutes(p.totalMinutes)}
                ${p.streak > 0 ? `· 🔥${p.streak}일` : ''}
              </div>
            </div>
          </div>
          <div class="compact-rank-right">
            <span class="tier-pill pixel-font" style="color:${p.tier.color}; background:${p.tier.bg};">
              ${p.tier.icon} ${p.tier.name}
            </span>
          </div>
        </div>
      `
      )
      .join('');
  }

  // 길드원 상태창 카드
  const cardsGrid = document.getElementById('todayCardsGrid');
  if (profiles.length === 0) {
    cardsGrid.innerHTML = `<div class="rpg-box">아직 길드원이 없습니다. 우측 상단 <strong>로그인 / 등록</strong> 버튼으로 모험가를 등록해 보세요!</div>`;
  } else {
    cardsGrid.innerHTML = profiles
      .map((p) => {
        const { member, avatar, levelInfo, tier, todayLog, todayQuest, badges, unlockedCount } = p;
        const isGoal = todayLog && todayLog.study_minutes >= CONFIG.DAILY_GOAL_MINUTES;
        const unlockedIcons = badges
          .filter((b) => b.unlocked)
          .slice(0, 6)
          .map((b) => `<span class="mini-badge" title="${escapeHtml(b.name)}: ${escapeHtml(b.desc)}">${b.icon}</span>`)
          .join('');

        const detailsHtml = todayLog
          ? `
            <div class="member-stats-row">
              <span class="stat-pill highlight">⏱ ${formatMinutes(todayLog.study_minutes)}</span>
              ${todayLog.vocab_done ? '<span class="stat-pill vocab-ok">📖 단어 ✓</span>' : ''}
              ${todayLog.lc_sets ? `<span class="stat-pill">🎧 LC ${todayLog.lc_sets}</span>` : ''}
              ${todayLog.rc_sets ? `<span class="stat-pill">📄 RC ${todayLog.rc_sets}</span>` : ''}
              ${todayLog.tos_sets ? `<span class="stat-pill">🎙️ 토스 ${todayLog.tos_sets}</span>` : ''}
              ${todayQuest.allClear ? '<span class="stat-pill vocab-ok pixel-font">일퀘 ALL CLEAR</span>' : ''}
            </div>
            ${todayLog.memo ? `<p class="member-memo">${escapeHtml(todayLog.memo)}</p>` : ''}
          `
          : `<p class="member-empty">미기록</p>`;

        return `
          <article class="member-card ${isGoal ? 'done-goal' : ''}">
            <div class="member-card-top">
              <div class="member-identity">
                <div class="avatar-pixel" style="background:${escapeHtml(member.color)}">${renderAvatarHtml(member, avatar)}</div>
                <div>
                  <div class="member-name-row">
                    <span class="member-name">${escapeHtml(member.name)}</span>
                    <span class="lv-pill pixel-font">Lv.${levelInfo.level}</span>
                  </div>
                  <div class="member-title-sub">${escapeHtml(levelInfo.title)} · 목표 ${member.target_score}점</div>
                </div>
              </div>
              <span class="tier-pill pixel-font" style="color:${tier.color}; background:${tier.bg};">
                ${tier.icon} ${tier.name}
              </span>
            </div>

            <div class="exp-block">
              <div class="exp-meta">
                <span class="pixel-font">EXP ${levelInfo.currentExp} / ${levelInfo.nextLevelExp}</span>
                <span>누적 ${levelInfo.totalExp} EXP</span>
              </div>
              <div class="exp-track">
                <div class="exp-fill" style="width:${levelInfo.progressPct}%;"></div>
              </div>
            </div>

            ${detailsHtml}

            ${unlockedCount > 0 ? `<div class="mini-badges-row"><span>뱃지 ${unlockedCount}/${badges.length}</span>${unlockedIcons}</div>` : ''}
          </article>
        `;
      })
      .join('');
  }

  renderStudyTimeChart(state.members, state.dailyLogs);
  renderMockScoreChart(state.members, state.mockExams);
}

function renderRecentFeed() {
  const feedEl = document.getElementById('recentFeedList');
  const sorted = [...state.dailyLogs]
    .sort((a, b) => (b.date + (b.updated_at || '')).localeCompare(a.date + (a.updated_at || '')))
    .slice(0, 8);

  if (sorted.length === 0) {
    feedEl.innerHTML = `<p class="member-empty">아직 등록된 수련 기록이 없습니다.</p>`;
    return;
  }

  feedEl.innerHTML = sorted
    .map((log) => {
      const m = getMemberById(log.member_id);
      const name = m ? m.name : '알 수 없음';
      const color = m ? m.color : '#64748b';
      const q = evaluateDailyQuests(log, CONFIG.DAILY_GOAL_MINUTES);
      const earnedExp = (Number(log.study_minutes) || 0) + (Number(log.tos_sets) || 0) * 30 + q.questExp;
      return `
        <div class="feed-item">
          <div class="feed-top">
            <div>
              <span class="avatar-dot" style="background:${escapeHtml(color)}; margin-right:6px;"></span>
              <strong>${escapeHtml(name)}</strong>
              <span class="badge badge-gold pixel-font" style="margin-left:6px;">+${earnedExp} EXP</span>
            </div>
            <span class="feed-meta">${escapeHtml(log.date)}</span>
          </div>
          <div class="feed-meta">
            ⏱ ${formatMinutes(log.study_minutes)} · ${log.vocab_done ? '단어 ✓ · ' : ''}LC ${log.lc_sets} · RC ${log.rc_sets}${log.tos_sets ? ` · 토스 ${log.tos_sets}` : ''}
          </div>
          ${log.memo ? `<div style="margin-top:6px; font-size:0.85rem; color:#e2e8f0;">${escapeHtml(log.memo)}</div>` : ''}
        </div>
      `;
    })
    .join('');
}

function renderMocksSection(profiles) {
  const filterSelect = document.getElementById('mockFilterMember');
  const prevVal = filterSelect.value || 'all';
  filterSelect.innerHTML =
    `<option value="all">전체 모험가</option>` +
    state.members
      .map((m) => `<option value="${escapeHtml(m.member_id)}">${escapeHtml(m.name)}</option>`)
      .join('');
  filterSelect.value = state.members.some((m) => m.member_id === prevVal) ? prevVal : 'all';

  const progressList = document.getElementById('targetProgressList');
  progressList.innerHTML = profiles
    .map((p) => {
      const pct = Math.min(100, Math.round((p.bestScore / p.member.target_score) * 100));
      return `
        <div class="progress-item">
          <div class="progress-head">
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span class="avatar-mini" style="width:24px; height:24px; font-size:0.75rem; background:${escapeHtml(p.member.color)}">${renderAvatarHtml(p.member, p.avatar)}</span>
              ${escapeHtml(p.member.name)}
              <span class="tier-pill pixel-font" style="color:${p.tier.color}; background:${p.tier.bg};">${p.tier.icon} ${p.tier.name}</span>
            </span>
            <span>${p.bestScore ? `${p.bestScore}점` : '미응시'} / ${p.member.target_score}점 (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:${escapeHtml(p.member.color)};"></div>
          </div>
        </div>
      `;
    })
    .join('');

  renderMockTable();
}

function renderMockTable() {
  const filterVal = document.getElementById('mockFilterMember').value;
  const tbody = document.getElementById('mockTableBody');
  const currentId = state.currentUser ? state.currentUser.member_id : null;

  const filtered = state.mockExams
    .filter((e) => filterVal === 'all' || e.member_id === filterVal)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#94a3b8; padding:24px;">등록된 모의고사 기록이 없습니다.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((exam) => {
      const m = getMemberById(exam.member_id);
      const isMine = currentId && exam.member_id === currentId;
      return `
        <tr>
          <td>${escapeHtml(exam.date)}</td>
          <td>
            <span class="avatar-dot" style="background:${escapeHtml(m ? m.color : '#64748b')}; margin-right:6px;"></span>
            <strong>${escapeHtml(m ? m.name : '알 수 없음')}</strong>
          </td>
          <td>${escapeHtml(exam.title)}</td>
          <td>${exam.lc_score}</td>
          <td>${exam.rc_score}</td>
          <td><strong class="pixel-font text-gold">${exam.total_score}점</strong></td>
          <td style="white-space:normal; min-width:160px;">${escapeHtml(exam.memo || '-')}</td>
          <td>
            ${isMine ? `<button type="button" class="btn btn-danger-ghost" data-delete-mock="${escapeHtml(exam.exam_id)}">삭제</button>` : '-'}
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderBadgesSection(profiles) {
  const select = document.getElementById('badgeMemberSelect');
  const grid = document.getElementById('badgeGrid');

  if (profiles.length === 0) {
    select.innerHTML = '';
    grid.innerHTML = `<p class="member-empty">등록된 모험가가 없습니다.</p>`;
    return;
  }

  const prev = select.value;
  select.innerHTML = profiles
    .map((p) => `<option value="${escapeHtml(p.member.member_id)}">${escapeHtml(p.member.name)} (${p.unlockedCount}/${p.badges.length})</option>`)
    .join('');

  if (profiles.some((p) => p.member.member_id === prev)) {
    select.value = prev;
  } else if (state.currentUser && profiles.some((p) => p.member.member_id === state.currentUser.member_id)) {
    select.value = state.currentUser.member_id;
  }

  const target = profiles.find((p) => p.member.member_id === select.value) || profiles[0];

  grid.innerHTML = target.badges
    .map(
      (b) => `
      <div class="badge-card ${b.unlocked ? 'unlocked' : 'locked'}">
        <div class="badge-icon-lg">${b.icon}</div>
        <div>
          <div class="badge-name pixel-font">${escapeHtml(b.name)} ${b.unlocked ? '✨' : '🔒'}</div>
          <div class="badge-desc">${escapeHtml(b.desc)}</div>
        </div>
      </div>
    `
    )
    .join('');
}

function renderAttendanceTable() {
  const table = document.getElementById('attendanceTable');
  const dates = getPastDates(14);
  const goal = CONFIG.DAILY_GOAL_MINUTES;

  const headerCells = dates
    .map((d) => `<th>${d.slice(5).replace('-', '/')}</th>`)
    .join('');

  const bodyRows = state.members
    .map((m) => {
      let achievedDays = 0;
      const cells = dates
        .map((dateStr) => {
          const log = state.dailyLogs.find(
            (l) => l.member_id === m.member_id && l.date === dateStr
          );
          if (log && log.study_minutes >= goal) {
            achievedDays++;
            return `<td><div class="att-cell att-goal" title="${dateStr}: ${formatMinutes(log.study_minutes)}">${(log.study_minutes / 60).toFixed(1)}h</div></td>`;
          }
          if (log && log.study_minutes > 0) {
            return `<td><div class="att-cell att-partial" title="${dateStr}: ${formatMinutes(log.study_minutes)}">${(log.study_minutes / 60).toFixed(1)}h</div></td>`;
          }
          return `<td><div class="att-cell att-none" title="${dateStr}: 미기록">-</div></td>`;
        })
        .join('');

      return `
        <tr>
          <td>
            <span class="avatar-dot" style="background:${escapeHtml(m.color)}; margin-right:6px;"></span>
            ${escapeHtml(m.name)}
          </td>
          ${cells}
          <td class="pixel-font text-mint">${achievedDays} / 14일</td>
        </tr>
      `;
    })
    .join('');

  table.innerHTML = `
    <thead>
      <tr>
        <th>모험가</th>
        ${headerCells}
        <th>목표 달성</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  `;
}

function prefillDailyLogForm() {
  const dateStr = document.getElementById('logDate').value;
  const member = getCurrentMember();
  const minInput = document.getElementById('studyMinutes');
  const vocabInput = document.getElementById('vocabDone');
  const lcInput = document.getElementById('lcSets');
  const rcInput = document.getElementById('rcSets');
  const tosInput = document.getElementById('tosSets');
  const memoInput = document.getElementById('logMemo');

  if (!member) return;
  const existing = state.dailyLogs.find(
    (l) => l.member_id === member.member_id && l.date === dateStr
  );
  if (existing) {
    minInput.value = existing.study_minutes;
    vocabInput.checked = Boolean(existing.vocab_done);
    lcInput.value = existing.lc_sets;
    rcInput.value = existing.rc_sets;
    tosInput.value = existing.tos_sets || 0;
    memoInput.value = existing.memo || '';
  } else {
    minInput.value = 0;
    vocabInput.checked = false;
    lcInput.value = 0;
    rcInput.value = 0;
    tosInput.value = 0;
    memoInput.value = '';
  }
  updateHoursPreview();
}

function updateHoursPreview() {
  const mins = Number(document.getElementById('studyMinutes').value) || 0;
  document.getElementById('studyHoursPreview').textContent = `(${formatMinutes(mins)} · +${mins} EXP)`;
}

function updateTotalScorePreview() {
  const lc = Number(document.getElementById('lcScore').value) || 0;
  const rc = Number(document.getElementById('rcScore').value) || 0;
  document.getElementById('totalScorePreview').textContent = lc + rc;
}

function openAuthModal() {
  const cur = getCurrentMember();
  if (!cur) {
    showInviteGate();
    return;
  }
  state.pendingModalAvatar = cur.avatar_data || '';
  setPreviewBox('modalAvatarPreview', state.pendingModalAvatar, '🧙');
  document.getElementById('settingsName').value = cur.name || '';
  document.getElementById('settingsTarget').value = cur.target_score || 850;

  // 공식 토익 시험 일정 드롭다운 채우기
  const examSelect = document.getElementById('settingsExamDate');
  const todayStr = getTodayStr();
  const upcoming = (CONFIG.OFFICIAL_EXAM_DATES || []).filter((d) => d >= todayStr);
  const currentSelected = cur.target_exam_date || getLocalExamDatePref(cur.member_id) || '';

  const options = [
    `<option value="">자동 (가장 가까운 공식 시험)</option>`,
    ...upcoming.map((d) => `<option value="${d}">${formatExamOptionLabel(d)}</option>`),
  ];
  if (currentSelected && !upcoming.includes(currentSelected)) {
    options.splice(1, 0, `<option value="${escapeHtml(currentSelected)}">${formatExamOptionLabel(currentSelected)}</option>`);
  }
  examSelect.innerHTML = options.join('');
  examSelect.value = currentSelected;

  document.getElementById('authModal').classList.remove('hidden');
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
}

function switchMainTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
}

function renderAll() {
  const profiles = getAllMemberProfiles();
  updateHeaderMeta();
  updateProfileUI(profiles);
  renderDashboard(profiles);
  renderRecentFeed();
  renderMocksSection(profiles);
  renderBadgesSection(profiles);
  renderAttendanceTable();
  prefillDailyLogForm();
}

async function refreshData(silent = false) {
  if (!state.currentUser || !state.currentUser.inviteCode) {
    showInviteGate();
    return false;
  }
  if (!silent) setLoading(true);
  try {
    const data = await fetchAllData(state.currentUser.inviteCode);
    state.members = data.members || [];
    state.dailyLogs = data.dailyLogs || [];
    state.mockExams = data.mockExams || [];
    state.messages = data.messages || [];
    state.requireRoomCode =
      typeof data.requireRoomCode === 'boolean' ? data.requireRoomCode : CONFIG.REQUIRE_ROOM_CODE;

    if (!getMemberById(state.currentUser.member_id)) {
      clearAuth();
      clearCache();
      showInviteGate();
      showToast('저장된 모험가 정보를 찾을 수 없습니다. 초대권으로 다시 입장해 주세요.', true);
      return false;
    }

    saveCache();
    showAppShell();
    renderAll();
    return true;
  } catch (err) {
    if (!silent) {
      clearAuth();
      clearCache();
      showInviteGate();
      showToast(err.message || '초대장 인증에 실패했습니다. 다시 입장해 주세요.', true);
    }
    return false;
  } finally {
    if (!silent) setLoading(false);
  }
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
  });

  document.getElementById('quickCheckinBtn').addEventListener('click', () => {
    switchMainTab('checkin');
    if (!getCurrentMember()) openAuthModal();
  });

  document.getElementById('refreshBtn').addEventListener('click', async () => {
    await refreshData();
    showToast('길드 현황을 최신 상태로 불러왔습니다 ✨');
  });

  document.getElementById('profileBtn').addEventListener('click', () => openAuthModal());
  document.getElementById('logoutBtn').addEventListener('click', () => {
    if (!window.confirm('초대권 화면으로 나가시겠습니까?')) return;
    clearAuth();
    clearCache();
    state.members = [];
    state.dailyLogs = [];
    state.mockExams = [];
    state.messages = [];
    showInviteGate();
    showToast('초대권 화면으로 이동했습니다.');
  });

  // 초대권 게이트 탭 전환
  document.getElementById('gateTabLogin').addEventListener('click', () => switchGateTab('login'));
  document.getElementById('gateTabRegister').addEventListener('click', () => switchGateTab('register'));

  // 초대권 게이트: 기존 모험가 입장
  document.getElementById('gateLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inviteCode = document.getElementById('gateLoginInvite').value.trim();
    const name = document.getElementById('gateLoginName').value.trim();
    const pin = document.getElementById('gateLoginPin').value.trim();

    setLoading(true);
    try {
      const res = await postAction({ action: 'loginByName', inviteCode, name, pin });
      saveAuth(res.member.member_id, pin, inviteCode);
      document.getElementById('gateLoginPin').value = '';
      const ok = await refreshData(true);
      if (ok) {
        showToast(`🚪 ${res.member.name}님, 토익 스터디에 입장했습니다!`);
      }
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 초대권 게이트: 프로필 사진 업로드/초기화
  document.getElementById('gateRegAvatarInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      state.pendingGateAvatar = dataUrl;
      setPreviewBox('gateRegAvatarPreview', dataUrl, '🧙');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('gateRegAvatarClear').addEventListener('click', () => {
    state.pendingGateAvatar = '';
    document.getElementById('gateRegAvatarInput').value = '';
    setPreviewBox('gateRegAvatarPreview', '', '🧙');
  });

  // 초대권 게이트: 초대권 첫 등록
  document.getElementById('gateRegisterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inviteCode = document.getElementById('gateRegInvite').value.trim();
    const name = document.getElementById('gateRegName').value.trim();
    const pin = document.getElementById('gateRegPin').value.trim();
    const targetScore = Number(document.getElementById('gateRegTarget').value) || 850;

    setLoading(true);
    try {
      const res = await postAction({
        action: 'register',
        inviteCode,
        roomCode: inviteCode,
        name,
        pin,
        targetScore,
        avatar_data: state.pendingGateAvatar,
      });
      saveAuth(res.member.member_id, pin, inviteCode);
      state.pendingGateAvatar = '';
      document.getElementById('gateRegPin').value = '';
      const ok = await refreshData(true);
      if (ok) {
        showToast(`✨ ${res.member.name}님이 토익 스터디에 합류했습니다!`);
      }
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });
  document.getElementById('closeAuthModal').addEventListener('click', closeAuthModal);
  document.getElementById('authModal').addEventListener('click', (e) => {
    if (e.target.id === 'authModal') closeAuthModal();
  });

  // 내 프로필 설정 (사진 / 닉네임 / 목표 점수)
  document.getElementById('modalAvatarInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      state.pendingModalAvatar = dataUrl;
      setPreviewBox('modalAvatarPreview', dataUrl, '🧙');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('modalAvatarClear').addEventListener('click', () => {
    state.pendingModalAvatar = '';
    document.getElementById('modalAvatarInput').value = '';
    setPreviewBox('modalAvatarPreview', '', '🧙');
  });

  document.getElementById('profileSettingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = getCurrentMember();
    if (!state.currentUser || !cur) {
      showInviteGate();
      return;
    }
    const newName = document.getElementById('settingsName').value.trim();
    const newTarget = Math.min(990, Math.max(200, Number(document.getElementById('settingsTarget').value) || 850));
    const newExamDate = document.getElementById('settingsExamDate').value;
    if (!newName || newName.length > 15) {
      showToast('닉네임은 1~15자로 입력해 주세요.', true);
      return;
    }

    const prev = {
      name: cur.name,
      target_score: cur.target_score,
      avatar_data: cur.avatar_data,
      target_exam_date: cur.target_exam_date || '',
    };

    cur.name = newName;
    cur.target_score = newTarget;
    cur.avatar_data = state.pendingModalAvatar;
    cur.target_exam_date = newExamDate;
    setLocalExamDatePref(cur.member_id, newExamDate);
    closeAuthModal();
    saveCache();
    renderAll();

    try {
      await postAction({
        action: 'updateProfile',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        name: newName,
        target_score: newTarget,
        avatar_data: state.pendingModalAvatar,
        target_exam_date: newExamDate,
      });
      showToast('⚙️ 프로필이 저장되었습니다!');
    } catch (err) {
      cur.name = prev.name;
      cur.target_score = prev.target_score;
      cur.avatar_data = prev.avatar_data;
      cur.target_exam_date = prev.target_exam_date;
      setLocalExamDatePref(cur.member_id, prev.target_exam_date);
      saveCache();
      renderAll();
      showToast(err.message, true);
    }
  });

  // 모바일 설치 팝업 열기/닫기
  document.getElementById('installHeaderBtn').addEventListener('click', openInstallModal);
  document.getElementById('installLaterBtn').addEventListener('click', closeInstallModal);
  document.getElementById('installNeverBtn').addEventListener('click', () => {
    localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    closeInstallModal();
  });
  document.getElementById('installModal').addEventListener('click', (e) => {
    if (e.target.id === 'installModal') closeInstallModal();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallHeaderButton();
    const shell = document.getElementById('appShell');
    const modal = document.getElementById('installModal');
    if (modal && !modal.classList.contains('hidden')) {
      renderInstallModalBody();
    } else if (
      shell &&
      !shell.classList.contains('hidden') &&
      !installPopupShownThisSession &&
      localStorage.getItem(INSTALL_DISMISSED_KEY) !== '1'
    ) {
      maybeShowInstallPopup();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    closeInstallModal();
    updateInstallHeaderButton();
  });

  // 앱/탭으로 복귀 시 조용히 백그라운드 동기화 (최소 30초 간격)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!state.currentUser || !state.currentUser.inviteCode) return;
    const now = Date.now();
    if (now - lastSilentSyncAt < 30000) return;
    lastSilentSyncAt = now;
    refreshData(true);
  });

  // 길드 전광판 메시지 전송 (낙관적 즉시 반영, 스피너 없음)
  document.getElementById('messageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !getCurrentMember()) {
      openAuthModal();
      showToast('먼저 모험가 아이디로 로그인해 주세요.', true);
      return;
    }
    const input = document.getElementById('messageInput');
    const content = input.value.trim();
    if (!content) return;

    const tempId = 'TEMP_' + Date.now();
    const optimisticMsg = {
      msg_id: tempId,
      date: getTodayStr(),
      member_id: state.currentUser.member_id,
      content,
      created_at: new Date().toISOString(),
    };
    state.messages.push(optimisticMsg);
    input.value = '';
    saveCache();
    renderShoutbox();

    try {
      const res = await postAction({
        action: 'addMessage',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        content,
      });
      if (res && res.msg_id) {
        optimisticMsg.msg_id = res.msg_id;
        saveCache();
        renderShoutbox();
      }
    } catch (err) {
      state.messages = state.messages.filter((m) => m.msg_id !== tempId);
      saveCache();
      renderShoutbox();
      showToast(err.message, true);
    }
  });

  // 길드 전광판 메시지 삭제 (낙관적 즉시 반영, 스피너 없음)
  document.getElementById('messageFeedBox').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-msg]');
    if (!btn || !state.currentUser) return;
    const msgId = btn.dataset.deleteMsg;
    const prevMessages = [...state.messages];
    state.messages = state.messages.filter((m) => m.msg_id !== msgId);
    saveCache();
    renderShoutbox();

    if (msgId.startsWith('TEMP_')) return;

    try {
      await postAction({
        action: 'deleteMessage',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        msg_id: msgId,
      });
    } catch (err) {
      state.messages = prevMessages;
      saveCache();
      renderShoutbox();
      showToast(err.message, true);
    }
  });

  // 퀵 시간 버튼
  document.querySelectorAll('[data-add-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById('studyMinutes');
      const add = Number(btn.dataset.addMin);
      input.value = Math.min(1440, (Number(input.value) || 0) + add);
      updateHoursPreview();
    });
  });

  document.querySelector('[data-reset-min]').addEventListener('click', () => {
    document.getElementById('studyMinutes').value = 0;
    updateHoursPreview();
  });

  document.getElementById('studyMinutes').addEventListener('input', updateHoursPreview);
  document.getElementById('logDate').addEventListener('change', prefillDailyLogForm);

  // 스텝퍼 버튼
  document.querySelectorAll('[data-step-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.stepTarget);
      const step = Number(btn.dataset.step);
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 999;
      input.value = Math.max(min, Math.min(max, (Number(input.value) || 0) + step));
    });
  });

  // 오늘 수련 저장 (단일 통신 + 로컬 즉시 반영)
  document.getElementById('dailyLogForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !getCurrentMember()) {
      openAuthModal();
      showToast('먼저 모험가 아이디를 선택하거나 등록해 주세요.', true);
      return;
    }

    const prevProfile = getAllMemberProfiles().find(
      (p) => p.member.member_id === state.currentUser.member_id
    );
    const prevLevel = prevProfile ? prevProfile.levelInfo.level : 1;

    const payload = {
      action: 'saveDailyLog',
      member_id: state.currentUser.member_id,
      pin: state.currentUser.pin,
      date: document.getElementById('logDate').value,
      study_minutes: Number(document.getElementById('studyMinutes').value) || 0,
      vocab_done: document.getElementById('vocabDone').checked,
      lc_sets: Number(document.getElementById('lcSets').value) || 0,
      rc_sets: Number(document.getElementById('rcSets').value) || 0,
      part5_count: 0,
      tos_sets: Number(document.getElementById('tosSets').value) || 0,
      memo: document.getElementById('logMemo').value.trim(),
    };

    setLoading(true);
    try {
      const res = await postAction(payload);
      const idx = state.dailyLogs.findIndex(
        (l) => l.member_id === payload.member_id && l.date === payload.date
      );
      const updatedLog = {
        log_id: (res && res.log_id) || (idx >= 0 ? state.dailyLogs[idx].log_id : 'L_' + Date.now()),
        date: payload.date,
        member_id: payload.member_id,
        study_minutes: payload.study_minutes,
        vocab_done: payload.vocab_done,
        lc_sets: payload.lc_sets,
        rc_sets: payload.rc_sets,
        part5_count: 0,
        tos_sets: payload.tos_sets,
        memo: payload.memo,
        updated_at: new Date().toISOString(),
      };
      if (idx >= 0) {
        state.dailyLogs[idx] = updatedLog;
      } else {
        state.dailyLogs.push(updatedLog);
      }
      saveCache();
      renderAll();

      const nextProfile = getAllMemberProfiles().find(
        (p) => p.member.member_id === state.currentUser.member_id
      );
      if (nextProfile && nextProfile.levelInfo.level > prevLevel) {
        showToast(`🎉 LEVEL UP! Lv.${nextProfile.levelInfo.level} (${nextProfile.levelInfo.title}) 달성!`);
      } else {
        showToast('⚔️ 수련 기록 저장 완료! EXP가 반영되었습니다 ✨');
      }
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 모의고사 점수
  document.getElementById('lcScore').addEventListener('input', updateTotalScorePreview);
  document.getElementById('rcScore').addEventListener('input', updateTotalScorePreview);
  document.getElementById('mockFilterMember').addEventListener('change', renderMockTable);
  document.getElementById('badgeMemberSelect').addEventListener('change', () => {
    renderBadgesSection(getAllMemberProfiles());
  });

  document.getElementById('mockExamForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !getCurrentMember()) {
      openAuthModal();
      showToast('먼저 모험가 아이디를 선택하거나 등록해 주세요.', true);
      return;
    }

    const payload = {
      action: 'addMockExam',
      member_id: state.currentUser.member_id,
      pin: state.currentUser.pin,
      date: document.getElementById('mockDate').value,
      title: document.getElementById('mockTitle').value.trim(),
      lc_score: Number(document.getElementById('lcScore').value) || 0,
      rc_score: Number(document.getElementById('rcScore').value) || 0,
      memo: document.getElementById('mockMemo').value.trim(),
    };

    setLoading(true);
    try {
      const res = await postAction(payload);
      state.mockExams.push({
        exam_id: (res && res.exam_id) || 'E_' + Date.now(),
        date: payload.date,
        member_id: payload.member_id,
        title: payload.title,
        lc_score: payload.lc_score,
        rc_score: payload.rc_score,
        total_score: payload.lc_score + payload.rc_score,
        memo: payload.memo,
        created_at: new Date().toISOString(),
      });
      document.getElementById('mockTitle').value = '';
      document.getElementById('mockMemo').value = '';
      saveCache();
      renderAll();
      showToast('🏅 승급전 점수 등록 완료! (+150 EXP)');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('mockTableBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-mock]');
    if (!btn || !state.currentUser) return;
    if (!window.confirm('이 모의고사 기록을 삭제할까요?')) return;

    const examId = btn.dataset.deleteMock;
    const prevMocks = [...state.mockExams];
    state.mockExams = state.mockExams.filter((x) => x.exam_id !== examId);
    saveCache();
    renderAll();

    try {
      await postAction({
        action: 'deleteMockExam',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        exam_id: examId,
      });
      showToast('모의고사 기록을 삭제했습니다.');
    } catch (err) {
      state.mockExams = prevMocks;
      saveCache();
      renderAll();
      showToast(err.message, true);
    }
  });
}

async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  const today = getTodayStr();
  document.getElementById('logDate').value = today;
  document.getElementById('mockDate').value = today;
  document.getElementById('gateTitle').textContent = CONFIG.STUDY_TITLE;
  document.title = CONFIG.STUDY_TITLE;
  updateHoursPreview();
  updateTotalScorePreview();
  loadSavedAuth();
  bindEvents();

  if (state.currentUser && state.currentUser.inviteCode) {
    // 로컬 캐시가 있으면 0.1초 만에 즉시 화면 표시 후 백그라운드 동기화
    const hasCache = loadCache() && Boolean(getMemberById(state.currentUser.member_id));
    if (hasCache) {
      showAppShell();
      renderAll();
      refreshData(true);
    } else {
      await refreshData();
    }
  } else {
    showInviteGate();
  }
}

document.addEventListener('DOMContentLoaded', init);
