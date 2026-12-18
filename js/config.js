/**
 * 토익 스터디 대시보드 설정 파일
 *
 * 구글 시트 연동 방법:
 * 1. `apps-script/Code.gs`를 구글 시트 Apps Script에 배포합니다.
 * 2. 발급된 웹 앱 URL (https://script.google.com/macros/s/.../exec)을
 *    아래 APPS_SCRIPT_URL에 붙여넣고 저장 후 GitHub에 push하세요.
 *
 * APPS_SCRIPT_URL이 비어 있으면 자동으로 [데모 모드]로 동작합니다.
 */
export const CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxYPcXrtGVUyFULhaYUzxPgx0T6hRyJMi-7acQOlGSxPlfdLwRD3W4se38BJK5uWY2P/exec',
  STUDY_TITLE: '겨울방학 토익 끝장 스터디',
  TARGET_EXAM_DATE: '2027-02-21',
  DAILY_GOAL_MINUTES: 120,
  REQUIRE_ROOM_CODE: true,
  DEMO_ROOM_CODE: 'toeic2026',
};
