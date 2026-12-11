# 리뷰 — 변환기 소개 "퇴근 20분 전"

결과: `renders/변환기-소개.mp4` · 1920×1080 · 30fps · 38.4초 · 1151프레임 전부 디코드 확인.

## 정한 것
- 고른 줄거리 A "퇴근 20분 전"(STORYLINES.md). 안 만든 것: B 한 장의 견적서가 지나가는 길, C 서른 개의 일 한 칸.
- 앱 화면은 전부 실제 사이트 녹화(`capture/record.mjs`, CDP 스크린캐스트 2880×1620). 커서는 실제 마우스 이벤트를 따라가는 표시를 얹었다.
- 숫자는 녹화 그대로 이어진다: 수량 20→50, 공급가액 1,700,000, 합계 1,870,000 = 부가세 계산 결과.
- 종이(흰색)와 책상(앱 남색) 두 세계. 글꼴은 앱과 같은 Pretendard(OFL).

## 잰 것 / 본 것
- `hyperframes check`: 오류 0. 남긴 경고 — `nested_media_start_basis_ambiguous`(동영상 시작 시각은 의도대로 장면 기준),
  `timeline_track_too_dense`(데모 장면 하나에 녹화 네 토막; 한 장면으로 두는 편이 맞춤이 쉽다).
- 소리: 측정만 했고 들어 보지 않았다. 클릭·Enter 11번이 화면의 클릭 시각과 한 프레임 안에 맞는다.
- 배경음악: "Corporate company introduction video" — Bertsz (Freesound #524308, https://freesound.org/people/Bertsz/sounds/524308/),
  CC0 1.0 — 상업적 사용 가능, 출처 표기 의무 없음(원본 페이지에서 확인, 2026-12-11). Openverse 검색으로 찾았다.
  120bpm. 곡의 20.5초에서 들어가 곡의 끝이 영상의 끝(38.35초)과 맞는다. 종이가 들리는 4.55초에 열리고, 그 앞(부탁·막힘)은 조용하다.
  원곡이 작아(-28 LUFS) +10dB 올렸다.
- 최종 믹스: 통합 -17.3 LUFS, 정수리 -1.2 dBTP, 잘림 없음. 소셜 권장(-16~-14)보다 조금 작다 — 더 올리면 정수리가 -1dBTP 를 넘는다.
- 더 나은 음악이 필요하면 HeyGen 로그인(`npx hyperframes auth login`) 뒤 카탈로그 곡으로 바꿀 수 있다(index.html 의 #bgm 한 줄).

## 가장 약한 곳
- 15초 무렵 Word 편집으로 넘어가기 직전, 엑셀 화면이 1배로 빠진 순간은 글자가 작다(폰에서 읽기 어려움). 다음엔 그 빠지는 동작을 저장 단추로 미는 쪽으로 바꾼다.
- 결과(26–31초)는 메신저 답장이라 조용하다. 시간이 더 있으면 첨부 파일을 눌러 실제로 열린 견적서를 보여 준다.

## 다시 만들 때
1. `npm --prefix web run dev -- --host 127.0.0.1 --port 18574`
2. `node video/capture/record.mjs` → `assets/screen.mp4` 와 `capture/markers.json`(장면·클릭 시각)
3. 시각이 바뀌면 `compositions/demo.html` 의 data-media-start 와 `index.html` 의 효과음 시각을 markers.json 에 맞춘다.
