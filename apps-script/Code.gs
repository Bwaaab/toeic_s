/**
 * 토익 스터디 대시보드 - Google Apps Script 백엔드
 *
 * 사용 방법:
 * 1. 구글 시트 상단 메뉴 [확장 프로그램] -> [Apps Script] 열기
 * 2. 기존 코드를 모두 지우고 이 파일 내용을 전체 붙여넣기 후 저장 (Ctrl+S)
 * 3. 상단 함수 선택에서 `setupSheets` 선택 후 [실행] 버튼 클릭 (최초 1회 권한 허용)
 * 4. 우측 상단 [배포] -> [새 배포] -> 유형: [웹 앱]
 *    - 다음 사용자 권한으로 실행: 나
 *    - 액세스 권한이 있는 사용자: 모든 사용자
 * 5. 생성된 웹 앱 URL을 `js/config.js`의 `APPS_SCRIPT_URL`에 붙여넣기
 */

const SPREADSHEET_ID = '1wUc1J5rMKtyUu9GhkfzEN_aI2iQPgC9BGivoVlP-VGE';

// 스터디 입장 코드 (외부인 무작위 가입 방지용, 빈 문자열 ''로 두면 비활성화)
const ROOM_CODE = 'toeic2026';

const TIMEZONE = 'Asia/Seoul';

const SHEET_SCHEMAS = {
  Members: ['member_id', 'name', 'pin', 'target_score', 'color', 'joined_at'],
  DailyLogs: [
    'log_id',
    'date',
    'member_id',
    'study_minutes',
    'vocab_done',
    'lc_sets',
    'rc_sets',
    'part5_count',
    'memo',
    'updated_at',
  ],
  MockExams: [
    'exam_id',
    'date',
    'member_id',
    'title',
    'lc_score',
    'rc_score',
    'total_score',
    'memo',
    'created_at',
  ],
  Messages: [
    'msg_id',
    'date',
    'member_id',
    'content',
    'created_at',
  ],
};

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

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

/**
 * 최초 1회 실행: 필요한 3개 시트(Members, DailyLogs, MockExams)와 헤더 자동 생성
 */
function setupSheets() {
  const ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SHEET_SCHEMAS[sheetName];
    const firstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    const isEmpty = firstRow.every(function (cell) {
      return cell === '' || cell === null;
    });
    if (isEmpty) {
      const headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#EEF2FF');
      sheet.setFrozenRows(1);
    }
  });
  return '시트 초기 세팅 완료: Members, DailyLogs, MockExams, Messages';
}

function ensureSheets_() {
  const ss = getSpreadsheet_();
  let missing = false;
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    if (!ss.getSheetByName(name)) missing = true;
  });
  if (missing) setupSheets();
  return ss;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function formatDateValue_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  return String(val).trim().slice(0, 10);
}

function formatTimestampValue_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    return Utilities.formatDate(val, TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  return String(val);
}

function readSheetObjects_(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(function (c) { return c === '' || c === null; })) continue;
    const obj = { _rowIndex: i + 1 };
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = row[j];
    }
    rows.push(obj);
  }
  return rows;
}

function doGet() {
  try {
    const ss = ensureSheets_();

    const members = readSheetObjects_(ss, 'Members').map(function (m) {
      return {
        member_id: String(m.member_id),
        name: String(m.name),
        target_score: Number(m.target_score) || 850,
        color: String(m.color || '#4F46E5'),
        joined_at: formatTimestampValue_(m.joined_at),
      };
    });

    const dailyLogs = readSheetObjects_(ss, 'DailyLogs').map(function (d) {
      return {
        log_id: String(d.log_id),
        date: formatDateValue_(d.date),
        member_id: String(d.member_id),
        study_minutes: Number(d.study_minutes) || 0,
        vocab_done: d.vocab_done === true || String(d.vocab_done).toUpperCase() === 'TRUE',
        lc_sets: Number(d.lc_sets) || 0,
        rc_sets: Number(d.rc_sets) || 0,
        part5_count: Number(d.part5_count) || 0,
        memo: String(d.memo || ''),
        updated_at: formatTimestampValue_(d.updated_at),
      };
    });

    const mockExams = readSheetObjects_(ss, 'MockExams').map(function (x) {
      return {
        exam_id: String(x.exam_id),
        date: formatDateValue_(x.date),
        member_id: String(x.member_id),
        title: String(x.title || ''),
        lc_score: Number(x.lc_score) || 0,
        rc_score: Number(x.rc_score) || 0,
        total_score: Number(x.total_score) || 0,
        memo: String(x.memo || ''),
        created_at: formatTimestampValue_(x.created_at),
      };
    });

    const messages = readSheetObjects_(ss, 'Messages').map(function (msg) {
      return {
        msg_id: String(msg.msg_id),
        date: formatDateValue_(msg.date),
        member_id: String(msg.member_id),
        content: String(msg.content || ''),
        created_at: formatTimestampValue_(msg.created_at),
      };
    });

    return jsonResponse_({
      ok: true,
      requireRoomCode: Boolean(ROOM_CODE),
      members: members,
      dailyLogs: dailyLogs,
      mockExams: mockExams,
      messages: messages,
      serverTime: Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX"),
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function findAndVerifyMember_(ss, memberId, pin) {
  const members = readSheetObjects_(ss, 'Members');
  const found = members.find(function (m) {
    return String(m.member_id) === String(memberId);
  });
  if (!found) {
    throw new Error('존재하지 않는 스터디원입니다.');
  }
  if (String(found.pin).trim() !== String(pin).trim()) {
    throw new Error('4자리 PIN 번호가 일치하지 않습니다.');
  }
  return found;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = ensureSheets_();
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = payload.action;
    const nowIso = Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

    if (action === 'register') {
      if (ROOM_CODE && String(payload.roomCode || '').trim() !== ROOM_CODE) {
        return jsonResponse_({ ok: false, error: '스터디 입장 코드가 올바르지 않습니다.' });
      }
      const name = String(payload.name || '').trim();
      const pin = String(payload.pin || '').trim();
      const targetScore = Math.min(990, Math.max(200, Number(payload.targetScore) || 850));

      if (!name || name.length > 15) {
        return jsonResponse_({ ok: false, error: '닉네임은 1~15자로 입력해 주세요.' });
      }
      if (!/^\d{4}$/.test(pin)) {
        return jsonResponse_({ ok: false, error: 'PIN은 숫자 4자리로 입력해 주세요.' });
      }

      const existing = readSheetObjects_(ss, 'Members');
      const dup = existing.find(function (m) {
        return String(m.name).trim().toLowerCase() === name.toLowerCase();
      });
      if (dup) {
        return jsonResponse_({ ok: false, error: '이미 사용 중인 닉네임입니다. 기존 멤버에서 선택해 주세요.' });
      }

      const memberId = 'M' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
      const color = payload.color || MEMBER_COLORS[existing.length % MEMBER_COLORS.length];

      const sheet = ss.getSheetByName('Members');
      sheet.appendRow([memberId, name, "'" + pin, targetScore, color, nowIso]);

      return jsonResponse_({
        ok: true,
        member: {
          member_id: memberId,
          name: name,
          target_score: targetScore,
          color: color,
          joined_at: nowIso,
        },
      });
    }

    if (action === 'verifyPin') {
      const m = findAndVerifyMember_(ss, payload.member_id, payload.pin);
      return jsonResponse_({
        ok: true,
        member: {
          member_id: String(m.member_id),
          name: String(m.name),
          target_score: Number(m.target_score) || 850,
          color: String(m.color || '#4F46E5'),
          joined_at: formatTimestampValue_(m.joined_at),
        },
      });
    }

    if (action === 'saveDailyLog') {
      findAndVerifyMember_(ss, payload.member_id, payload.pin);
      const dateStr = formatDateValue_(payload.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return jsonResponse_({ ok: false, error: '올바른 날짜 형식(YYYY-MM-DD)이 아닙니다.' });
      }

      const studyMinutes = Math.max(0, Math.min(1440, Number(payload.study_minutes) || 0));
      const vocabDone = Boolean(payload.vocab_done);
      const lcSets = Math.max(0, Number(payload.lc_sets) || 0);
      const rcSets = Math.max(0, Number(payload.rc_sets) || 0);
      const part5Count = Math.max(0, Number(payload.part5_count) || 0);
      const memo = String(payload.memo || '').trim().slice(0, 300);

      const sheet = ss.getSheetByName('DailyLogs');
      const existingLogs = readSheetObjects_(ss, 'DailyLogs');
      const match = existingLogs.find(function (d) {
        return String(d.member_id) === String(payload.member_id) && formatDateValue_(d.date) === dateStr;
      });

      if (match) {
        sheet.getRange(match._rowIndex, 1, 1, 10).setValues([[
          match.log_id,
          "'" + dateStr,
          payload.member_id,
          studyMinutes,
          vocabDone,
          lcSets,
          rcSets,
          part5Count,
          memo,
          nowIso,
        ]]);
        return jsonResponse_({ ok: true, log_id: match.log_id, updated: true });
      } else {
        const logId = 'L' + Date.now() + Math.floor(Math.random() * 90 + 10);
        sheet.appendRow([
          logId,
          "'" + dateStr,
          payload.member_id,
          studyMinutes,
          vocabDone,
          lcSets,
          rcSets,
          part5Count,
          memo,
          nowIso,
        ]);
        return jsonResponse_({ ok: true, log_id: logId, updated: false });
      }
    }

    if (action === 'addMockExam') {
      findAndVerifyMember_(ss, payload.member_id, payload.pin);
      const dateStr = formatDateValue_(payload.date);
      const title = String(payload.title || '').trim().slice(0, 80);
      const lcScore = Math.max(0, Math.min(495, Number(payload.lc_score) || 0));
      const rcScore = Math.max(0, Math.min(495, Number(payload.rc_score) || 0));
      const totalScore = lcScore + rcScore;
      const memo = String(payload.memo || '').trim().slice(0, 300);

      if (!title) {
        return jsonResponse_({ ok: false, error: '모의고사 회차/교재명을 입력해 주세요.' });
      }

      const examId = 'E' + Date.now() + Math.floor(Math.random() * 90 + 10);
      const sheet = ss.getSheetByName('MockExams');
      sheet.appendRow([
        examId,
        "'" + dateStr,
        payload.member_id,
        title,
        lcScore,
        rcScore,
        totalScore,
        memo,
        nowIso,
      ]);

      return jsonResponse_({ ok: true, exam_id: examId, total_score: totalScore });
    }

    if (action === 'deleteMockExam') {
      findAndVerifyMember_(ss, payload.member_id, payload.pin);
      const exams = readSheetObjects_(ss, 'MockExams');
      const target = exams.find(function (x) {
        return String(x.exam_id) === String(payload.exam_id) && String(x.member_id) === String(payload.member_id);
      });
      if (!target) {
        return jsonResponse_({ ok: false, error: '삭제할 기록을 찾을 수 없거나 권한이 없습니다.' });
      }
      ss.getSheetByName('MockExams').deleteRow(target._rowIndex);
      return jsonResponse_({ ok: true });
    }

    if (action === 'addMessage') {
      findAndVerifyMember_(ss, payload.member_id, payload.pin);
      const content = String(payload.content || '').trim().slice(0, 140);
      if (!content) {
        return jsonResponse_({ ok: false, error: '메시지 내용을 입력해 주세요.' });
      }
      const dateStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
      const msgId = 'MSG' + Date.now() + Math.floor(Math.random() * 90 + 10);
      ss.getSheetByName('Messages').appendRow([
        msgId,
        "'" + dateStr,
        payload.member_id,
        content,
        nowIso,
      ]);
      return jsonResponse_({ ok: true, msg_id: msgId });
    }

    if (action === 'deleteMessage') {
      findAndVerifyMember_(ss, payload.member_id, payload.pin);
      const msgs = readSheetObjects_(ss, 'Messages');
      const target = msgs.find(function (x) {
        return String(x.msg_id) === String(payload.msg_id) && String(x.member_id) === String(payload.member_id);
      });
      if (!target) {
        return jsonResponse_({ ok: false, error: '삭제할 메시지를 찾을 수 없거나 권한이 없습니다.' });
      }
      ss.getSheetByName('Messages').deleteRow(target._rowIndex);
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: false, error: '지원하지 않는 요청입니다: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  } finally {
    lock.releaseLock();
  }
}
