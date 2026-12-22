import { CONFIG } from './config.js?v=20261222g';

const DEMO_STORAGE_KEY = 'toeic_study_demo_db_v1';

const MEMBER_COLORS = [
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
  '#14B8A6',
];

function formatDateOffset(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createInitialDemoDb() {
  const today = formatDateOffset(0);
  const y1 = formatDateOffset(-1);
  const y2 = formatDateOffset(-2);
  const y3 = formatDateOffset(-3);
  const y5 = formatDateOffset(-5);

  return {
    members: [
      { member_id: 'M_DEMO_1', name: '방장(나)', pin: '1234', target_score: 900, color: '#4F46E5', joined_at: y5 },
      { member_id: 'M_DEMO_2', name: '지민', pin: '1111', target_score: 850, color: '#0EA5E9', joined_at: y5 },
      { member_id: 'M_DEMO_3', name: '현우', pin: '2222', target_score: 800, color: '#10B981', joined_at: y5 },
    ],
    dailyLogs: [
      { log_id: 'L1', date: today, member_id: 'M_DEMO_1', study_minutes: 150, vocab_done: true, lc_sets: 1, rc_sets: 1, part5_count: 30, memo: 'ETS 실전 2회 LC 오답 정리 + 데이 12 암기 완료', updated_at: new Date().toISOString() },
      { log_id: 'L2', date: today, member_id: 'M_DEMO_2', study_minutes: 120, vocab_done: true, lc_sets: 1, rc_sets: 0, part5_count: 40, memo: '아이패드로 Part 5 문법 오답노트 정리!', updated_at: new Date().toISOString() },
      { log_id: 'L3', date: y1, member_id: 'M_DEMO_1', study_minutes: 180, vocab_done: true, lc_sets: 1, rc_sets: 1, part5_count: 30, memo: '모의고사 1세트 풀고 리뷰', updated_at: new Date().toISOString() },
      { log_id: 'L4', date: y1, member_id: 'M_DEMO_2', study_minutes: 90, vocab_done: true, lc_sets: 0, rc_sets: 1, part5_count: 20, memo: 'RC 독해 시간 단축 연습', updated_at: new Date().toISOString() },
      { log_id: 'L5', date: y1, member_id: 'M_DEMO_3', study_minutes: 140, vocab_done: true, lc_sets: 1, rc_sets: 1, part5_count: 30, memo: '단어 2회독 끝!', updated_at: new Date().toISOString() },
      { log_id: 'L6', date: y2, member_id: 'M_DEMO_1', study_minutes: 130, vocab_done: true, lc_sets: 1, rc_sets: 0, part5_count: 30, memo: 'Part 2 우회답변 정리', updated_at: new Date().toISOString() },
      { log_id: 'L7', date: y2, member_id: 'M_DEMO_3', study_minutes: 120, vocab_done: false, lc_sets: 1, rc_sets: 0, part5_count: 20, memo: 'LC 쉐도잉 1시간', updated_at: new Date().toISOString() },
      { log_id: 'L8', date: y3, member_id: 'M_DEMO_2', study_minutes: 160, vocab_done: true, lc_sets: 1, rc_sets: 1, part5_count: 30, memo: '첫 풀세트 완주', updated_at: new Date().toISOString() },
    ],
    mockExams: [
      { exam_id: 'E1', date: y5, member_id: 'M_DEMO_1', title: 'ETS 실전 1회', lc_score: 410, rc_score: 365, total_score: 775, memo: 'Part 7 시간 조금 부족', created_at: y5 },
      { exam_id: 'E2', date: y1, member_id: 'M_DEMO_1', title: 'ETS 실전 2회', lc_score: 435, rc_score: 390, total_score: 825, memo: 'LC 25점 상승!', created_at: y1 },
      { exam_id: 'E3', date: y5, member_id: 'M_DEMO_2', title: 'ETS 실전 1회', lc_score: 380, rc_score: 350, total_score: 730, memo: '첫 진단 모의고사', created_at: y5 },
      { exam_id: 'E4', date: y1, member_id: 'M_DEMO_2', title: 'ETS 실전 2회', lc_score: 405, rc_score: 375, total_score: 780, memo: 'Part 5 정확도 올라감', created_at: y1 },
      { exam_id: 'E5', date: y2, member_id: 'M_DEMO_3', title: '해커스 1000제 1회', lc_score: 370, rc_score: 340, total_score: 710, memo: '단어량 늘려야 함', created_at: y2 },
    ],
    messages: [
      { msg_id: 'MSG1', date: y1, member_id: 'M_DEMO_2', content: '오늘 Part 5 40문제 뿌셨다!! 다들 일퀘 깨자 🔥', created_at: y1 + 'T21:10:00+09:00' },
      { msg_id: 'MSG2', date: today, member_id: 'M_DEMO_1', content: '별빛 길드원들 오늘도 2시간 채우고 자자! 900 가즈아 ✨', created_at: today + 'T00:30:00+09:00' },
    ],
  };
}

function loadDemoDb() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {
    // ignore
  }
  const initial = createInitialDemoDb();
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoDb(db) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

export function isDemoMode() {
  return !CONFIG.APPS_SCRIPT_URL || !CONFIG.APPS_SCRIPT_URL.trim();
}

export async function fetchAllData(inviteCode = '') {
  if (isDemoMode()) {
    if (CONFIG.REQUIRE_ROOM_CODE && String(inviteCode || '').trim() !== CONFIG.DEMO_ROOM_CODE) {
      throw new Error(`유효한 초대장 ID가 필요합니다. (데모 ID: ${CONFIG.DEMO_ROOM_CODE})`);
    }
    const db = loadDemoDb();
    return {
      ok: true,
      requireRoomCode: CONFIG.REQUIRE_ROOM_CODE,
      members: db.members.map(({ pin, ...rest }) => rest),
      dailyLogs: db.dailyLogs,
      mockExams: db.mockExams,
      messages: db.messages || [],
      serverTime: new Date().toISOString(),
    };
  }

  const params = new URLSearchParams({
    invite: String(inviteCode || '').trim(),
    t: String(Date.now()),
  });
  const url = `${CONFIG.APPS_SCRIPT_URL}?${params.toString()}`;
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`서버 응답 오류 (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || '데이터를 불러오지 못했습니다.');
  }
  return data;
}

export async function postAction(payload) {
  if (isDemoMode()) {
    return handleDemoPost(payload);
  }

  // CORS Preflight 우회를 위해 text/plain으로 JSON 문자열 전송
  const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`서버 요청 실패 (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || '요청 처리에 실패했습니다.');
  }
  return data;
}

function handleDemoPost(payload) {
  const db = loadDemoDb();
  const { action } = payload;

  const verify = () => {
    const m = db.members.find((x) => x.member_id === payload.member_id);
    if (!m) throw new Error('존재하지 않는 스터디원입니다.');
    if (String(m.pin) !== String(payload.pin)) {
      throw new Error('4자리 PIN 번호가 일치하지 않습니다.');
    }
    return m;
  };

  if (action === 'register') {
    const code = String(payload.inviteCode || payload.roomCode || '').trim();
    if (CONFIG.REQUIRE_ROOM_CODE && code !== CONFIG.DEMO_ROOM_CODE) {
      throw new Error(`초대장 ID가 올바르지 않습니다. (데모 ID: ${CONFIG.DEMO_ROOM_CODE})`);
    }
    const name = String(payload.name || '').trim();
    const pin = String(payload.pin || '').trim();
    if (!name) throw new Error('닉네임을 입력해 주세요.');
    if (!/^\d{4}$/.test(pin)) throw new Error('PIN은 숫자 4자리로 입력해 주세요.');
    if (db.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('이미 등록된 닉네임입니다. [기존 모험가 입장] 탭을 이용해 주세요.');
    }
    const member = {
      member_id: 'M_' + Date.now(),
      name,
      pin,
      target_score: Math.min(990, Math.max(200, Number(payload.targetScore) || 850)),
      color: MEMBER_COLORS[db.members.length % MEMBER_COLORS.length],
      joined_at: new Date().toISOString(),
      avatar_data: String(payload.avatar_data || ''),
    };
    db.members.push(member);
    saveDemoDb(db);
    const { pin: _pin, ...publicMember } = member;
    return { ok: true, member: publicMember };
  }

  if (action === 'loginByName') {
    const code = String(payload.inviteCode || payload.roomCode || '').trim();
    if (CONFIG.REQUIRE_ROOM_CODE && code !== CONFIG.DEMO_ROOM_CODE) {
      throw new Error(`초대장 ID가 올바르지 않습니다. (데모 ID: ${CONFIG.DEMO_ROOM_CODE})`);
    }
    const name = String(payload.name || '').trim();
    const pin = String(payload.pin || '').trim();
    const m = db.members.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!m) throw new Error('등록되지 않은 닉네임입니다. 처음이라면 [초대권 첫 등록]을 선택해 주세요.');
    if (String(m.pin) !== pin) throw new Error('4자리 PIN 번호가 일치하지 않습니다.');
    const { pin: _pin, ...publicMember } = m;
    return { ok: true, member: publicMember };
  }

  if (action === 'verifyPin') {
    const m = verify();
    const { pin: _pin, ...publicMember } = m;
    return { ok: true, member: publicMember };
  }

  if (action === 'updateAvatar') {
    const m = verify();
    m.avatar_data = String(payload.avatar_data || '');
    saveDemoDb(db);
    return { ok: true, avatar_data: m.avatar_data };
  }

  if (action === 'updateProfile') {
    const m = verify();
    const name = String(payload.name || '').trim();
    if (!name || name.length > 15) throw new Error('닉네임은 1~15자로 입력해 주세요.');
    if (
      db.members.some(
        (other) => other.member_id !== m.member_id && other.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      throw new Error('이미 다른 스터디원이 사용 중인 닉네임입니다.');
    }
    m.name = name;
    m.target_score = Math.min(990, Math.max(200, Number(payload.target_score) || m.target_score || 850));
    m.avatar_data = String(payload.avatar_data || '');
    m.target_exam_date = String(payload.target_exam_date || '');
    saveDemoDb(db);
    const { pin: _pin, ...publicMember } = m;
    return { ok: true, member: publicMember };
  }

  if (action === 'saveDailyLog') {
    verify();
    const existingIdx = db.dailyLogs.findIndex(
      (d) => d.member_id === payload.member_id && d.date === payload.date
    );
    const record = {
      log_id: existingIdx >= 0 ? db.dailyLogs[existingIdx].log_id : 'L_' + Date.now(),
      date: payload.date,
      member_id: payload.member_id,
      study_minutes: Number(payload.study_minutes) || 0,
      vocab_done: Boolean(payload.vocab_done),
      lc_sets: Number(payload.lc_sets) || 0,
      rc_sets: Number(payload.rc_sets) || 0,
      part5_count: Number(payload.part5_count) || 0,
      tos_sets: Number(payload.tos_sets) || 0,
      memo: String(payload.memo || '').trim(),
      updated_at: new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      db.dailyLogs[existingIdx] = record;
    } else {
      db.dailyLogs.push(record);
    }
    saveDemoDb(db);
    return { ok: true, log_id: record.log_id, updated: existingIdx >= 0 };
  }

  if (action === 'addMockExam') {
    verify();
    const lc = Math.max(0, Math.min(495, Number(payload.lc_score) || 0));
    const rc = Math.max(0, Math.min(495, Number(payload.rc_score) || 0));
    const record = {
      exam_id: 'E_' + Date.now(),
      date: payload.date,
      member_id: payload.member_id,
      title: String(payload.title || '').trim(),
      lc_score: lc,
      rc_score: rc,
      total_score: lc + rc,
      memo: String(payload.memo || '').trim(),
      created_at: new Date().toISOString(),
    };
    db.mockExams.push(record);
    saveDemoDb(db);
    return { ok: true, exam_id: record.exam_id, total_score: record.total_score };
  }

  if (action === 'deleteMockExam') {
    verify();
    const idx = db.mockExams.findIndex(
      (x) => x.exam_id === payload.exam_id && x.member_id === payload.member_id
    );
    if (idx < 0) throw new Error('삭제할 기록을 찾을 수 없습니다.');
    db.mockExams.splice(idx, 1);
    saveDemoDb(db);
    return { ok: true };
  }

  if (action === 'addMessage') {
    verify();
    const content = String(payload.content || '').trim().slice(0, 140);
    if (!content) throw new Error('메시지 내용을 입력해 주세요.');
    if (!Array.isArray(db.messages)) db.messages = [];
    const record = {
      msg_id: 'MSG_' + Date.now(),
      date: formatDateOffset(0),
      member_id: payload.member_id,
      content,
      created_at: new Date().toISOString(),
    };
    db.messages.push(record);
    saveDemoDb(db);
    return { ok: true, msg_id: record.msg_id };
  }

  if (action === 'deleteMessage') {
    verify();
    if (!Array.isArray(db.messages)) db.messages = [];
    const idx = db.messages.findIndex(
      (x) => x.msg_id === payload.msg_id && x.member_id === payload.member_id
    );
    if (idx < 0) throw new Error('삭제할 메시지를 찾을 수 없습니다.');
    db.messages.splice(idx, 1);
    saveDemoDb(db);
    return { ok: true };
  }

  throw new Error('지원하지 않는 요청입니다.');
}
