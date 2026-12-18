import { CONFIG } from './config.js';
import { fetchAllData, postAction, isDemoMode } from './api.js';
import { renderStudyTimeChart, renderMockScoreChart } from './charts.js';

const AUTH_STORAGE_KEY = 'toeic_study_current_user_v1';

const state = {
  members: [],
  dailyLogs: [],
  mockExams: [],
  requireRoomCode: CONFIG.REQUIRE_ROOM_CODE,
  currentUser: null, // { member_id, pin }
};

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
      if (parsed && parsed.member_id && parsed.pin) {
        state.currentUser = parsed;
      }
    }
  } catch (_) {
    // ignore
  }
}

function saveAuth(member_id, pin) {
  state.currentUser = { member_id, pin };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state.currentUser));
}

function showToast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3000);
}

function setLoading(isLoading) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !isLoading);
}

function updateHeaderMeta() {
  document.getElementById('studyTitle').textContent = CONFIG.STUDY_TITLE;
  document.title = CONFIG.STUDY_TITLE;

  // D-Day 계산
  const target = new Date(`${CONFIG.TARGET_EXAM_DATE}T00:00:00`);
  const today = new Date(`${getTodayStr()}T00:00:00`);
  const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
  const ddayEl = document.getElementById('ddayBadge');
  if (diffDays > 0) {
    ddayEl.textContent = `시험 D-${diffDays} (${CONFIG.TARGET_EXAM_DATE})`;
  } else if (diffDays === 0) {
    ddayEl.textContent = '🔥 오늘이 시험 D-Day!';
  } else {
    ddayEl.textContent = `시험 D+${Math.abs(diffDays)}`;
  }

  // 모드 배지
  const modeBadge = document.getElementById('modeBadge');
  const demoBanner = document.getElementById('demoBanner');
  if (isDemoMode()) {
    modeBadge.textContent = '데모 모드';
    modeBadge.className = 'badge badge-warning';
    demoBanner.classList.remove('hidden');
  } else {
    modeBadge.textContent = '구글 시트 실시간 연동';
    modeBadge.className = 'badge badge-success';
    demoBanner.classList.add('hidden');
  }

  document.getElementById('kpiDailyGoalSub').textContent = `일일 목표 ${CONFIG.DAILY_GOAL_MINUTES}분 기준`;
}

function updateProfileUI() {
  const member = getCurrentMember();
  const nameEl = document.getElementById('profileName');
  const dotEl = document.getElementById('profileDot');
  const authorDisplay = document.getElementById('logAuthorDisplay');

  if (member) {
    nameEl.textContent = member.name;
    dotEl.style.background = member.color || '#4F46E5';
    authorDisplay.innerHTML = `<span class="avatar-dot" style="background:${escapeHtml(member.color)}"></span> ${escapeHtml(member.name)} (목표 ${member.target_score}점)`;
  } else {
    nameEl.textContent = '아이디 선택 / 등록';
    dotEl.style.background = '#94a3b8';
    authorDisplay.textContent = '우측 상단에서 아이디를 먼저 선택해 주세요';
  }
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
  // 오늘 아직 안 했어도 어제까지 연속이면 어제부터 계산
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

function renderDashboard() {
  const today = getTodayStr();
  const last7 = new Set(getPastDates(7));
  const todayLogs = state.dailyLogs.filter((l) => l.date === today && l.study_minutes > 0);

  // KPI 1: 오늘 인증
  document.getElementById('kpiTodayCount').textContent = `${todayLogs.length} / ${state.members.length}명`;
  document.getElementById('kpiTodayDate').textContent = `${today} 기준`;

  // KPI 2: 최근 7일 팀 총 공부시간
  const weekLogs = state.dailyLogs.filter((l) => last7.has(l.date));
  const totalWeekMin = weekLogs.reduce((acc, l) => acc + (Number(l.study_minutes) || 0), 0);
  document.getElementById('kpiWeekHours').textContent = `${(totalWeekMin / 60).toFixed(1)}시간`;

  // KPI 3: 최고 모의고사
  if (state.mockExams.length > 0) {
    const topMock = [...state.mockExams].sort((a, b) => b.total_score - a.total_score)[0];
    const holder = getMemberById(topMock.member_id);
    document.getElementById('kpiTopMock').textContent = `${topMock.total_score}점`;
    document.getElementById('kpiTopMockHolder').textContent = `${holder ? holder.name : '알 수 없음'} · ${topMock.title}`;
  } else {
    document.getElementById('kpiTopMock').textContent = '-';
    document.getElementById('kpiTopMockHolder').textContent = '기록 대기 중';
  }

  // 멤버별 주간/누적 집계
  const memberStats = state.members.map((m) => {
    const logs = state.dailyLogs.filter((l) => l.member_id === m.member_id);
    const totalMin = logs.reduce((s, l) => s + (Number(l.study_minutes) || 0), 0);
    const weekMin = logs
      .filter((l) => last7.has(l.date))
      .reduce((s, l) => s + (Number(l.study_minutes) || 0), 0);
    const mocks = state.mockExams
      .filter((e) => e.member_id === m.member_id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const latestMock = mocks[0] || null;
    const todayLog = logs.find((l) => l.date === today) || null;
    return {
      member: m,
      totalMin,
      weekMin,
      streak: calcStreak(m.member_id),
      latestMock,
      todayLog,
    };
  });

  // KPI 4: 이번 주 공부왕
  const sortedByWeek = [...memberStats].sort((a, b) => b.weekMin - a.weekMin);
  if (sortedByWeek.length > 0 && sortedByWeek[0].weekMin > 0) {
    document.getElementById('kpiLeaderName').textContent = sortedByWeek[0].member.name;
    document.getElementById('kpiLeaderTime').textContent = `최근 7일 ${formatMinutes(sortedByWeek[0].weekMin)}`;
  } else {
    document.getElementById('kpiLeaderName').textContent = '-';
    document.getElementById('kpiLeaderTime').textContent = '첫 기록을 남겨보세요!';
  }

  // 오늘의 스터디 현황 카드
  const cardsGrid = document.getElementById('todayCardsGrid');
  if (state.members.length === 0) {
    cardsGrid.innerHTML = `<div class="card">아직 등록된 스터디원이 없습니다. 우측 상단 <strong>아이디 선택 / 등록</strong> 버튼으로 시작해 보세요!</div>`;
  } else {
    cardsGrid.innerHTML = memberStats
      .map(({ member, todayLog }) => {
        const isGoal = todayLog && todayLog.study_minutes >= CONFIG.DAILY_GOAL_MINUTES;
        const statusBadge = isGoal
          ? `<span class="badge badge-success">목표 달성 ✓</span>`
          : todayLog && todayLog.study_minutes > 0
            ? `<span class="badge badge-warning">진행 중</span>`
            : `<span class="badge badge-neutral">미인증</span>`;

        const detailsHtml = todayLog
          ? `
            <div class="member-stats-row">
              <span class="stat-pill highlight">⏱ ${formatMinutes(todayLog.study_minutes)}</span>
              ${todayLog.vocab_done ? '<span class="stat-pill vocab-ok">📖 단어 완료</span>' : ''}
              ${todayLog.lc_sets ? `<span class="stat-pill">🎧 LC ${todayLog.lc_sets}세트</span>` : ''}
              ${todayLog.rc_sets ? `<span class="stat-pill">📄 RC ${todayLog.rc_sets}세트</span>` : ''}
              ${todayLog.part5_count ? `<span class="stat-pill">⚡ P5 ${todayLog.part5_count}제</span>` : ''}
            </div>
            ${todayLog.memo ? `<p class="member-memo">${escapeHtml(todayLog.memo)}</p>` : ''}
          `
          : `<p class="member-empty">아직 오늘 기록이 올라오지 않았어요.</p>`;

        return `
          <article class="member-card ${isGoal ? 'done-goal' : ''}">
            <div class="member-card-top">
              <div class="member-identity">
                <div class="avatar-circle" style="background:${escapeHtml(member.color)}">${escapeHtml(member.name.slice(0, 1))}</div>
                <div>
                  <div class="member-name">${escapeHtml(member.name)}</div>
                  <div class="member-target">목표 ${member.target_score}점</div>
                </div>
              </div>
              ${statusBadge}
            </div>
            ${detailsHtml}
          </article>
        `;
      })
      .join('');
  }

  // 누적 랭킹 테이블
  const leaderboardBody = document.getElementById('leaderboardBody');
  const ranked = [...memberStats].sort((a, b) => b.totalMin - a.totalMin);
  const medals = ['🥇', '🥈', '🥉'];
  leaderboardBody.innerHTML = ranked
    .map((item, idx) => {
      const mockText = item.latestMock
        ? `<strong>${item.latestMock.total_score}점</strong> / ${item.member.target_score}점`
        : `- / ${item.member.target_score}점`;
      return `
        <tr>
          <td><span class="rank-medal">${medals[idx] || `${idx + 1}위`}</span></td>
          <td>
            <span class="avatar-dot" style="background:${escapeHtml(item.member.color)}; margin-right:6px;"></span>
            <strong>${escapeHtml(item.member.name)}</strong>
          </td>
          <td><strong>${formatMinutes(item.totalMin)}</strong></td>
          <td>${formatMinutes(item.weekMin)}</td>
          <td>${item.streak > 0 ? `🔥 ${item.streak}일 연속` : '-'}</td>
          <td>${mockText}</td>
        </tr>
      `;
    })
    .join('');

  // 차트 렌더링
  renderStudyTimeChart(state.members, state.dailyLogs);
  renderMockScoreChart(state.members, state.mockExams);
}

function renderRecentFeed() {
  const feedEl = document.getElementById('recentFeedList');
  const sorted = [...state.dailyLogs]
    .sort((a, b) => (b.date + (b.updated_at || '')).localeCompare(a.date + (a.updated_at || '')))
    .slice(0, 8);

  if (sorted.length === 0) {
    feedEl.innerHTML = `<p class="member-empty">아직 등록된 공부 기록이 없습니다.</p>`;
    return;
  }

  feedEl.innerHTML = sorted
    .map((log) => {
      const m = getMemberById(log.member_id);
      const name = m ? m.name : '알 수 없음';
      const color = m ? m.color : '#64748b';
      return `
        <div class="feed-item">
          <div class="feed-top">
            <div>
              <span class="avatar-dot" style="background:${escapeHtml(color)}; margin-right:6px;"></span>
              <strong>${escapeHtml(name)}</strong>
              <span class="badge badge-primary" style="margin-left:6px;">${formatMinutes(log.study_minutes)}</span>
            </div>
            <span class="feed-meta">${escapeHtml(log.date)}</span>
          </div>
          <div class="feed-meta">
            ${log.vocab_done ? '단어 ✓ · ' : ''}LC ${log.lc_sets} · RC ${log.rc_sets} · P5 ${log.part5_count}문제
          </div>
          ${log.memo ? `<div style="margin-top:6px; font-size:0.86rem;">${escapeHtml(log.memo)}</div>` : ''}
        </div>
      `;
    })
    .join('');
}

function renderMocksSection() {
  // 필터 드롭다운 갱신
  const filterSelect = document.getElementById('mockFilterMember');
  const prevVal = filterSelect.value || 'all';
  filterSelect.innerHTML =
    `<option value="all">전체 멤버</option>` +
    state.members
      .map((m) => `<option value="${escapeHtml(m.member_id)}">${escapeHtml(m.name)}</option>`)
      .join('');
  filterSelect.value = state.members.some((m) => m.member_id === prevVal) ? prevVal : 'all';

  // 목표 점수 달성 게이지
  const progressList = document.getElementById('targetProgressList');
  progressList.innerHTML = state.members
    .map((m) => {
      const exams = state.mockExams
        .filter((e) => e.member_id === m.member_id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const best = exams.length ? Math.max(...exams.map((e) => e.total_score)) : 0;
      const pct = Math.min(100, Math.round((best / m.target_score) * 100));
      return `
        <div class="progress-item">
          <div class="progress-head">
            <span>
              <span class="avatar-dot" style="background:${escapeHtml(m.color)}; margin-right:6px;"></span>
              ${escapeHtml(m.name)}
            </span>
            <span>${best ? `${best}점` : '미응시'} / 목표 ${m.target_score}점 (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:${escapeHtml(m.color)};"></div>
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
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#64748b; padding:24px;">등록된 모의고사 기록이 없습니다.</td></tr>`;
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
          <td><strong style="color:var(--primary);">${exam.total_score}점</strong></td>
          <td style="white-space:normal; min-width:160px;">${escapeHtml(exam.memo || '-')}</td>
          <td>
            ${isMine ? `<button type="button" class="btn btn-danger-ghost" data-delete-mock="${escapeHtml(exam.exam_id)}">삭제</button>` : '-'}
          </td>
        </tr>
      `;
    })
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
          <td><strong>${achievedDays} / 14일</strong></td>
        </tr>
      `;
    })
    .join('');

  table.innerHTML = `
    <thead>
      <tr>
        <th>이름</th>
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
  const p5Input = document.getElementById('part5Count');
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
    p5Input.value = existing.part5_count;
    memoInput.value = existing.memo || '';
  } else {
    minInput.value = 0;
    vocabInput.checked = false;
    lcInput.value = 0;
    rcInput.value = 0;
    p5Input.value = 0;
    memoInput.value = '';
  }
  updateHoursPreview();
}

function updateHoursPreview() {
  const mins = Number(document.getElementById('studyMinutes').value) || 0;
  document.getElementById('studyHoursPreview').textContent = `(${formatMinutes(mins)})`;
}

function updateTotalScorePreview() {
  const lc = Number(document.getElementById('lcScore').value) || 0;
  const rc = Number(document.getElementById('rcScore').value) || 0;
  document.getElementById('totalScorePreview').textContent = lc + rc;
}

function openAuthModal(defaultTab = 'existing') {
  const modal = document.getElementById('authModal');
  const select = document.getElementById('existingMemberSelect');
  select.innerHTML = state.members
    .map((m) => `<option value="${escapeHtml(m.member_id)}">${escapeHtml(m.name)}</option>`)
    .join('');

  if (state.currentUser && state.members.some((m) => m.member_id === state.currentUser.member_id)) {
    select.value = state.currentUser.member_id;
  }

  document.getElementById('roomCodeGroup').classList.toggle('hidden', !state.requireRoomCode);
  document.getElementById('regRoomCode').required = Boolean(state.requireRoomCode);

  const tabToOpen = state.members.length === 0 ? 'register' : defaultTab;
  switchAuthTab(tabToOpen);
  modal.classList.remove('hidden');
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
  document.getElementById('loginPin').value = '';
  document.getElementById('regPin').value = '';
}

function switchAuthTab(tab) {
  const isExisting = tab === 'existing';
  document.getElementById('authTabExisting').classList.toggle('active', isExisting);
  document.getElementById('authTabRegister').classList.toggle('active', !isExisting);
  document.getElementById('loginForm').classList.toggle('hidden', !isExisting);
  document.getElementById('registerForm').classList.toggle('hidden', isExisting);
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
  updateHeaderMeta();
  updateProfileUI();
  renderDashboard();
  renderRecentFeed();
  renderMocksSection();
  renderAttendanceTable();
  prefillDailyLogForm();
}

async function refreshData(silent = false) {
  if (!silent) setLoading(true);
  try {
    const data = await fetchAllData();
    state.members = data.members || [];
    state.dailyLogs = data.dailyLogs || [];
    state.mockExams = data.mockExams || [];
    state.requireRoomCode =
      typeof data.requireRoomCode === 'boolean' ? data.requireRoomCode : CONFIG.REQUIRE_ROOM_CODE;

    // 저장된 currentUser가 시트에 없으면 해제
    if (state.currentUser && !getMemberById(state.currentUser.member_id)) {
      state.currentUser = null;
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }

    renderAll();
  } catch (err) {
    showToast(err.message || '데이터를 불러오지 못했습니다.', true);
  } finally {
    if (!silent) setLoading(false);
  }
}

function bindEvents() {
  // 메인 탭 전환
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
  });

  document.getElementById('quickCheckinBtn').addEventListener('click', () => {
    switchMainTab('checkin');
    if (!getCurrentMember()) openAuthModal();
  });

  document.getElementById('refreshBtn').addEventListener('click', async () => {
    await refreshData();
    showToast('최신 기록으로 새로고침했습니다.');
  });

  document.getElementById('profileBtn').addEventListener('click', () => openAuthModal());
  document.getElementById('closeAuthModal').addEventListener('click', closeAuthModal);
  document.getElementById('authModal').addEventListener('click', (e) => {
    if (e.target.id === 'authModal') closeAuthModal();
  });

  document.getElementById('authTabExisting').addEventListener('click', () => switchAuthTab('existing'));
  document.getElementById('authTabRegister').addEventListener('click', () => switchAuthTab('register'));

  // 기존 멤버 로그인
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const member_id = document.getElementById('existingMemberSelect').value;
    const pin = document.getElementById('loginPin').value.trim();
    if (!member_id) return;

    setLoading(true);
    try {
      const res = await postAction({ action: 'verifyPin', member_id, pin });
      saveAuth(res.member.member_id, pin);
      closeAuthModal();
      updateProfileUI();
      prefillDailyLogForm();
      renderMockTable();
      showToast(`${res.member.name}님으로 로그인되었습니다!`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 신규 멤버 등록
  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const roomCode = document.getElementById('regRoomCode').value.trim();
    const name = document.getElementById('regName').value.trim();
    const pin = document.getElementById('regPin').value.trim();
    const targetScore = Number(document.getElementById('regTarget').value) || 850;

    setLoading(true);
    try {
      const res = await postAction({
        action: 'register',
        roomCode,
        name,
        pin,
        targetScore,
      });
      saveAuth(res.member.member_id, pin);
      closeAuthModal();
      await refreshData(true);
      showToast(`${res.member.name}님 환영합니다! 등록이 완료되었습니다.`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 공부 시간 퀵 버튼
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

  // 오늘 기록 저장
  document.getElementById('dailyLogForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !getCurrentMember()) {
      openAuthModal();
      showToast('먼저 내 아이디를 선택하거나 등록해 주세요.', true);
      return;
    }

    setLoading(true);
    try {
      await postAction({
        action: 'saveDailyLog',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        date: document.getElementById('logDate').value,
        study_minutes: Number(document.getElementById('studyMinutes').value) || 0,
        vocab_done: document.getElementById('vocabDone').checked,
        lc_sets: Number(document.getElementById('lcSets').value) || 0,
        rc_sets: Number(document.getElementById('rcSets').value) || 0,
        part5_count: Number(document.getElementById('part5Count').value) || 0,
        memo: document.getElementById('logMemo').value.trim(),
      });
      await refreshData(true);
      showToast('오늘 공부 기록이 저장되었습니다! 🔥');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 모의고사 총점 실시간 계산
  document.getElementById('lcScore').addEventListener('input', updateTotalScorePreview);
  document.getElementById('rcScore').addEventListener('input', updateTotalScorePreview);
  document.getElementById('mockFilterMember').addEventListener('change', renderMockTable);

  // 모의고사 등록
  document.getElementById('mockExamForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !getCurrentMember()) {
      openAuthModal();
      showToast('먼저 내 아이디를 선택하거나 등록해 주세요.', true);
      return;
    }

    setLoading(true);
    try {
      await postAction({
        action: 'addMockExam',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        date: document.getElementById('mockDate').value,
        title: document.getElementById('mockTitle').value.trim(),
        lc_score: Number(document.getElementById('lcScore').value) || 0,
        rc_score: Number(document.getElementById('rcScore').value) || 0,
        memo: document.getElementById('mockMemo').value.trim(),
      });
      document.getElementById('mockTitle').value = '';
      document.getElementById('mockMemo').value = '';
      await refreshData(true);
      showToast('모의고사 점수가 등록되었습니다! 📈');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });

  // 모의고사 삭제
  document.getElementById('mockTableBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-mock]');
    if (!btn || !state.currentUser) return;
    if (!window.confirm('이 모의고사 기록을 삭제할까요?')) return;

    setLoading(true);
    try {
      await postAction({
        action: 'deleteMockExam',
        member_id: state.currentUser.member_id,
        pin: state.currentUser.pin,
        exam_id: btn.dataset.deleteMock,
      });
      await refreshData(true);
      showToast('모의고사 기록을 삭제했습니다.');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
  });
}

async function init() {
  const today = getTodayStr();
  document.getElementById('logDate').value = today;
  document.getElementById('mockDate').value = today;
  updateHoursPreview();
  updateTotalScorePreview();
  loadSavedAuth();
  bindEvents();
  await refreshData();
}

document.addEventListener('DOMContentLoaded', init);
