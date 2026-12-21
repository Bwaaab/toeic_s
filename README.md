# 🎯 겨울방학 토익 끝장 스터디 대시보드

아이패드(친구들)와 노트북(본인)에서 링크 하나로 접속해 서로의 공부 시간, 단어 암기, 모의고사 점수, 14일 출석부를 실시간 공유하는 **GitHub Pages + Google Sheets** 스터디 트래커입니다.

---

## 1단계. 구글 시트에 Apps Script 배포하기 (방장만 1회)

1. 생성해 둔 구글 시트를 엽니다:
   - `https://docs.google.com/spreadsheets/d/1wUc1J5rMKtyUu9GhkfzEN_aI2iQPgC9BGivoVlP-VGE/edit`
2. 상단 메뉴에서 **확장 프로그램 → Apps Script**를 클릭합니다.
3. 편집기에 있는 기본 코드를 모두 지우고, 이 프로젝트의 `apps-script/Code.gs` 내용을 전체 복사해 붙여넣습니다.
   - 스터디 입장 코드를 바꾸고 싶다면 상단의 `const ROOM_CODE = 'toeic2026';` 값을 원하는 코드로 수정하세요.
4. **저장 (Ctrl+S)** 후, 상단 실행 대상 함수 드롭다운에서 **`setupSheets`**를 선택하고 **실행** 버튼을 누릅니다.
   - 처음 실행 시 구글 권한 허용 창이 뜹니다 → `권한 검토 → 본인 계정 선택 → 고급 → (프로젝트명)(안전하지 않음)으로 이동 → 허용`
   - 실행이 끝나면 시트 하단에 `Members`, `DailyLogs`, `MockExams` 3개 탭이 자동 생성됩니다.
5. 우측 상단 **배포 → 새 배포**를 클릭합니다.
   - 유형 선택(톱니바퀴): **웹 앱**
   - 다음 사용자 권한으로 실행: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
6. **배포**를 누르고 발급된 **웹 앱 URL**(`https://script.google.com/macros/s/.../exec`)을 복사합니다.

> **이미 배포한 상태에서 업데이트(길드 전광판 `Messages` 탭 추가)하는 방법:**
> 1. Apps Script 편집기에 새 `apps-script/Code.gs`를 덮어쓰기 후 저장 (`Ctrl+S`)
> 2. 우측 상단 **배포 → 배포 관리** → 연필 아이콘(수정) → 버전: **새 버전** 선택 → **배포** 클릭
> *(기존 웹 앱 URL과 시트 데이터는 그대로 유지되며, `Messages` 탭이 자동 생성됩니다!)*

---

## 2단계. 웹 앱 URL 연결하기

`js/config.js` 파일을 열고 복사한 URL을 붙여넣습니다:

```javascript
export const CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/여기에_복사한_URL/exec',
  STUDY_TITLE: '겨울방학 토익 끝장 스터디',
  TARGET_EXAM_DATE: '2027-02-21',
  DAILY_GOAL_MINUTES: 120,
  REQUIRE_ROOM_CODE: true,
  DEMO_ROOM_CODE: 'toeic2026',
};
```

> `APPS_SCRIPT_URL`이 비어 있으면 자동으로 **데모 모드**(브라우저 로컬 저장)로 실행되어 화면을 미리 테스트할 수 있습니다.

---

## 3단계. GitHub Pages로 배포하기

1. GitHub에서 새 저장소(예: `toeic-study`)를 생성합니다.
2. `d:\토익공부` 폴더에서 아래 명령으로 업로드합니다:
   ```bash
   git init
   git add .
   git commit -m "Initial TOEIC study dashboard"
   git branch -M main
   git remote add origin https://github.com/내아이디/toeic-study.git
   git push -u origin main
   ```
3. GitHub 저장소 페이지 → **Settings → Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` / `/ (root)` 선택 후 **Save**
4. 1~2분 뒤 `https://내아이디.github.io/toeic-study/` 주소로 접속 가능합니다!

---

## 💡 친구들 사용법 (아이패드 팁)
1. 카톡방에 공유된 GitHub Pages 링크를 **Safari**로 엽니다.
2. 우측 상단 **아이디 선택 / 등록** → **새로 등록하기**에서 입장 코드(`toeic2026`) + 닉네임 + 4자리 PIN + 목표 점수를 입력합니다. *(한 번 로그인하면 기기에 자동 저장됩니다.)*
3. Safari 상단 **공유 버튼 → 홈 화면에 추가**를 누르면 아이패드 홈 화면에 전용 앱 아이콘처럼 띄워두고 매일 원탭으로 기록할 수 있습니다!
