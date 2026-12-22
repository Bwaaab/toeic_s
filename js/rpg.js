/**
 * 밤하늘 픽셀 RPG 계산 엔진
 * - 기존 구글 시트 데이터(DailyLogs, MockExams)로부터
 *   EXP, 레벨, 칭호, 티어, 일일 퀘스트, 업적 뱃지를 자동 계산합니다.
 */

export const TIERS = [
  { key: 'challenger', name: 'CHALLENGER', min: 950, icon: '👑', color: '#FDE047', bg: 'rgba(253, 224, 71, 0.16)' },
  { key: 'master', name: 'MASTER', min: 900, icon: '🔮', color: '#C084FC', bg: 'rgba(192, 132, 252, 0.16)' },
  { key: 'diamond', name: 'DIAMOND', min: 850, icon: '💎', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)' },
  { key: 'platinum', name: 'PLATINUM', min: 800, icon: '💠', color: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.16)' },
  { key: 'gold', name: 'GOLD', min: 700, icon: '🥇', color: '#FBBF24', bg: 'rgba(251, 191, 36, 0.16)' },
  { key: 'silver', name: 'SILVER', min: 600, icon: '🥈', color: '#CBD5E1', bg: 'rgba(203, 213, 225, 0.16)' },
  { key: 'bronze', name: 'BRONZE', min: 1, icon: '🥉', color: '#FDBA74', bg: 'rgba(253, 186, 116, 0.16)' },
  { key: 'unranked', name: 'UNRANKED', min: 0, icon: '🌱', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.12)' },
];

export const TITLES = [
  { minLevel: 25, title: '전설의 토익 마스터' },
  { minLevel: 18, title: '900점 수문장' },
  { minLevel: 12, title: '별빛 길드 에이스' },
  { minLevel: 8, title: '실전 문제 사냥꾼' },
  { minLevel: 4, title: '꾸준한 모험가' },
  { minLevel: 1, title: '토익 견습생' },
];

export const AVATAR_SPRITES = ['🧙', '⚔️', '🏹', '🛡️', '🐱', '🦊', '🦉', '🐉'];

export const ACHIEVEMENT_CATALOG = [
  { id: 'first_step', icon: '🥾', name: '첫 발걸음', desc: '첫 공부 기록을 남김' },
  { id: 'streak_3', icon: '🔥', name: '작심삼일 돌파', desc: '일일 목표 3일 연속 달성' },
  { id: 'streak_7', icon: '☄️', name: '불타는 일주일', desc: '일일 목표 7일 연속 달성' },
  { id: 'hours_10', icon: '⏳', name: '10시간 수련생', desc: '누적 공부 10시간 달성' },
  { id: 'hours_30', icon: '🌙', name: '밤하늘의 현자', desc: '누적 공부 30시간 달성' },
  { id: 'vocab_5', icon: '📖', name: '단어 수집가', desc: '영단어 암기 5회 완료' },
  { id: 'sets_10', icon: '🎧', name: '실전 10세트', desc: 'LC/RC/토스 누적 10세트 돌파' },
  { id: 'tos_5', icon: '🎙️', name: '토스 스피커', desc: '토익 스피킹 누적 5세트 달성' },
  { id: 'first_mock', icon: '📜', name: '실전 입문자', desc: '첫 모의고사 점수 등록' },
  { id: 'score_up_50', icon: '📈', name: '점수 떡상', desc: '모의고사 최고점이 첫 시험보다 +50점 이상 상승' },
  { id: 'score_800', icon: '💠', name: '800 고지 점령', desc: '모의고사 800점 이상 달성' },
  { id: 'score_900', icon: '👑', name: '900 클럽 입성', desc: '모의고사 900점 이상 달성' },
  { id: 'guild_talker', icon: '💬', name: '길드 확성기', desc: '길드 전광판에 응원 메시지 작성' },
];

export function getMemberAvatar(index) {
  return AVATAR_SPRITES[index % AVATAR_SPRITES.length];
}

export function getTierByScore(bestScore) {
  const s = Number(bestScore) || 0;
  for (const tier of TIERS) {
    if (s >= tier.min) return tier;
  }
  return TIERS[TIERS.length - 1];
}

export function getTitleByLevel(level) {
  for (const item of TITLES) {
    if (level >= item.minLevel) return item.title;
  }
  return TITLES[TITLES.length - 1].title;
}

/**
 * 특정 하루 기록(log)에 대한 일일 퀘스트 판정
 */
export function evaluateDailyQuests(log, dailyGoalMinutes = 120) {
  const mins = log ? Number(log.study_minutes) || 0 : 0;
  const vocab = log ? Boolean(log.vocab_done) : false;
  const solved = log
    ? (Number(log.lc_sets) || 0) > 0 ||
      (Number(log.rc_sets) || 0) > 0 ||
      (Number(log.tos_sets) || 0) > 0
    : false;

  const quests = [
    {
      id: 'q_time',
      icon: '⏱',
      label: `${dailyGoalMinutes}분 공부`,
      progressText: `${mins}/${dailyGoalMinutes}분`,
      rewardExp: 100,
      done: mins >= dailyGoalMinutes,
    },
    {
      id: 'q_vocab',
      icon: '📖',
      label: '영단어 암기',
      progressText: vocab ? '완료' : '미완료',
      rewardExp: 50,
      done: vocab,
    },
    {
      id: 'q_practice',
      icon: '⚔️',
      label: '문제 풀이',
      progressText: solved ? '완료' : '미완료',
      rewardExp: 50,
      done: solved,
    },
  ];

  const completedCount = quests.filter((q) => q.done).length;
  const allClear = completedCount === quests.length;
  const questExp =
    quests.reduce((sum, q) => sum + (q.done ? q.rewardExp : 0), 0) +
    (allClear ? 50 : 0);

  return {
    quests,
    completedCount,
    totalCount: quests.length,
    allClear,
    questExp,
  };
}

/**
 * 누적 EXP -> 레벨 변환
 * 레벨 1->2: 200 EXP, 이후 레벨마다 +50 EXP씩 완만하게 증가
 */
export function calcLevelFromExp(totalExp) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalExp));
  let needed = 200;

  while (remaining >= needed) {
    remaining -= needed;
    level++;
    needed = 200 + (level - 1) * 50;
  }

  return {
    level,
    title: getTitleByLevel(level),
    totalExp: Math.floor(totalExp),
    currentExp: remaining,
    nextLevelExp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
  };
}

/**
 * 멤버 한 명의 전체 RPG 프로필(EXP, 레벨, 티어, 업적) 계산
 */
export function computeMemberRpgProfile({
  member,
  memberIndex,
  dailyLogs,
  mockExams,
  messages,
  streak,
  dailyGoalMinutes = 120,
}) {
  const myLogs = dailyLogs.filter((l) => l.member_id === member.member_id);
  const myMocks = mockExams
    .filter((e) => e.member_id === member.member_id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const myMsgs = messages.filter((m) => m.member_id === member.member_id);

  // 1) EXP 합산
  let totalExp = 0;
  let totalMinutes = 0;
  let vocabCount = 0;
  let totalSets = 0;
  let tosTotal = 0;

  for (const log of myLogs) {
    const mins = Number(log.study_minutes) || 0;
    const tos = Number(log.tos_sets) || 0;
    totalMinutes += mins;
    if (log.vocab_done) vocabCount++;
    tosTotal += tos;
    totalSets += (Number(log.lc_sets) || 0) + (Number(log.rc_sets) || 0) + tos;

    // 공부 1분당 1 EXP + 토스 1세트당 30 EXP + 해당 날짜 일퀘 보상
    totalExp += mins + tos * 30;
    totalExp += evaluateDailyQuests(log, dailyGoalMinutes).questExp;
  }

  // 모의고사 1회당 +150 EXP
  totalExp += myMocks.length * 150;

  // 메시지 작성 소소 보너스 (최대 5회까지 +10 EXP)
  totalExp += Math.min(5, myMsgs.length) * 10;

  const levelInfo = calcLevelFromExp(totalExp);

  // 2) 티어 계산 (최고 모의고사 점수 기준)
  const bestScore = myMocks.length
    ? Math.max(...myMocks.map((e) => Number(e.total_score) || 0))
    : 0;
  const latestMock = myMocks.length ? myMocks[myMocks.length - 1] : null;
  const firstScore = myMocks.length ? Number(myMocks[0].total_score) || 0 : 0;
  const tier = getTierByScore(bestScore);

  // 3) 역대 최대 연속 출석일 계산 (한 번 딴 스트릭 업적은 영구 유지)
  const goalDates = Array.from(
    new Set(
      myLogs
        .filter((l) => (Number(l.study_minutes) || 0) >= dailyGoalMinutes && l.date)
        .map((l) => l.date)
    )
  ).sort();

  let maxStreak = streak;
  let run = 0;
  let prevTime = null;
  for (const dStr of goalDates) {
    const t = new Date(`${dStr}T00:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > maxStreak) maxStreak = run;
    prevTime = t;
  }

  const unlockedIds = new Set();
  if (myLogs.some((l) => (Number(l.study_minutes) || 0) > 0)) unlockedIds.add('first_step');
  if (maxStreak >= 3) unlockedIds.add('streak_3');
  if (maxStreak >= 7) unlockedIds.add('streak_7');
  if (totalMinutes >= 600) unlockedIds.add('hours_10');
  if (totalMinutes >= 1800) unlockedIds.add('hours_30');
  if (vocabCount >= 5) unlockedIds.add('vocab_5');
  if (totalSets >= 10) unlockedIds.add('sets_10');
  if (tosTotal >= 5) unlockedIds.add('tos_5');
  if (myMocks.length >= 1) unlockedIds.add('first_mock');
  if (myMocks.length >= 2 && bestScore - firstScore >= 50) unlockedIds.add('score_up_50');
  if (bestScore >= 800) unlockedIds.add('score_800');
  if (bestScore >= 900) unlockedIds.add('score_900');
  if (myMsgs.length >= 1) unlockedIds.add('guild_talker');

  const badges = ACHIEVEMENT_CATALOG.map((b) => ({
    ...b,
    unlocked: unlockedIds.has(b.id),
  }));

  return {
    avatar: getMemberAvatar(memberIndex),
    levelInfo,
    tier,
    bestScore,
    latestMock,
    totalMinutes,
    vocabCount,
    totalSets,
    tosTotal,
    badges,
    unlockedCount: unlockedIds.size,
  };
}
