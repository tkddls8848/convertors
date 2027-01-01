/**
 * 엑셀처럼 편집 — 칸 고르기·수식·서식·병합·행 열 넣기까지 엑셀과 비슷한 화면에서 표를 다룬다.
 *
 * 화면은 FortuneSheet(MIT)가 그리고, 파일은 `sheet-editor-io.ts` 가 오간다. 모두 브라우저
 * 안에서 끝난다. 저장은 .xlsx 를 새로 쓰는 것이라, 편집기가 모르는 것(그림·차트·조건부
 * 서식·인쇄 설정)은 빠진다 — 화면에 그렇게 적는다. 양식을 그대로 지켜야 하면 "엑셀 편집".
 */
import '@fortune-sheet/react/dist/index.css';

import type { Sheet } from '@fortune-sheet/core';
import { Workbook } from '@fortune-sheet/react';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

import { reason } from '../../shared/errors';
import { filePicker, need, outputs, size, statusLine, stem, toolSection } from '../../shared/kit';
import { blankSheets, fromOther, fromXlsx, prepareForEditor, toXlsx } from './sheet-editor-io';

const LIMIT = 20 * 1024 * 1024;
/** 편집기에는 ₩ 그림이 없어 모르는 통화는 ¥ 로 그린다. 그 그림의 선만 바꿔 준다(16×16 격자). */
const WON = 'M2.5 3h1.6l1.3 7.2L7.2 3h1.6l1.8 7.2L11.9 3h1.6l-2.1 10H9.8L8 5.9 6.2 13H4.6zM1.5 6.1h13v1h-13zM1.5 8.5h13v1h-13z';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

export function sheetEditorTool(): HTMLElement {
  const tool = toolSection('conv-sheet-editor', `
    <h2>엑셀처럼 편집</h2>
    <p class="conv-note">엑셀과 비슷한 화면에서 표를 만들고 고칩니다 — 수식(SUM·IF·VLOOKUP 등), 글꼴·색·테두리, 칸 합치기,
      행·열 넣기와 지우기, 시트 더하기. 파일은 이 기기를 벗어나지 않습니다. .xlsx·.xls·.ods·.csv 를 열고 .xlsx 로 저장합니다. 20MB까지.</p>
    <details class="conv-more"><summary>알아 둘 것</summary>
      <ul class="conv-notes">
        <li>저장하면 .xlsx 를 <strong>새로 씁니다.</strong> 그림·차트·조건부 서식·데이터 유효성·인쇄 설정·메모는 담기지 않습니다.
          회사 양식을 한 칸도 바꾸면 안 되는 견적서는 <strong>엑셀 편집</strong>(값만 바꾸는 도구)을 쓰세요.</li>
        <li>.xls·.ods·.csv 는 값과 수식만 옮겨 옵니다(서식은 빠집니다).</li>
        <li>도구 막대와 오른쪽 단추 메뉴는 영어로 나옵니다(편집기에 한국어 번역이 없습니다).</li>
        <li>단축키: 복사 <kbd>Ctrl</kbd>+<kbd>C</kbd>, 붙여넣기 <kbd>Ctrl</kbd>+<kbd>V</kbd>, 되돌리기 <kbd>Ctrl</kbd>+<kbd>Z</kbd>, 굵게 <kbd>Ctrl</kbd>+<kbd>B</kbd>.</li>
      </ul>
    </details>
    <label class="conv-drop" for="sheet-editor-file">
      <input id="sheet-editor-file" type="file" accept=".xlsx,.xls,.ods,.csv,${XLSX_MIME},application/vnd.ms-excel,text/csv" />
      <span>엑셀 파일을 고르거나 여기에 끌어다 놓으세요</span>
    </label>
    <div class="conv-actions sheet-editor-bar">
      <button type="button" data-action="new">새 표 만들기</button>
      <button type="button" class="conv-download" data-action="save" disabled>.xlsx 로 저장</button>
      <button type="button" data-action="full" aria-pressed="false" disabled>크게 보기</button>
    </div>
    <div class="conv-results">
      <p class="conv-status" role="status" aria-live="polite"></p>
      <div class="conv-outputs conv-actions sheet-editor-outputs" aria-label="저장 결과"></div>
    </div>
    <div class="sheet-editor-host" hidden>
      <button type="button" class="sheet-editor-close" data-action="exit-full" hidden>크게 보기 끝내기 (Esc)</button>
      <div class="sheet-editor-canvas" role="application" aria-label="표 편집 화면"></div>
    </div>
  `);

  const input = need<HTMLInputElement>(tool, '#sheet-editor-file');
  const say = statusLine(need(tool, '.conv-status'));
  const out = outputs(need(tool, '.sheet-editor-outputs'));
  const host = need<HTMLElement>(tool, '.sheet-editor-host');
  const canvas = need<HTMLElement>(tool, '.sheet-editor-canvas');
  const newButton = need<HTMLButtonElement>(tool, '[data-action="new"]');
  const saveButton = need<HTMLButtonElement>(tool, '[data-action="save"]');
  const fullButton = need<HTMLButtonElement>(tool, '[data-action="full"]');
  const exitButton = need<HTMLButtonElement>(tool, '[data-action="exit-full"]');

  const root = createRoot(canvas);
  // 편집기 손잡이. 라이브러리 형식이 이 저장소의 엄격한 설정과 어긋나 필요한 것만 적는다.
  let api: { getAllSheets(): Sheet[] } | null = null;
  let name = '새 표';
  let generation = 0;
  let dirty = false;
  let latest: Sheet[] = [];

  // 고친 것을 저장하지 않고 떠나려 하면 묻는다.
  window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });

  const mount = (sheets: Sheet[], title: string): void => {
    name = title;
    generation++;
    latest = sheets;
    dirty = false;
    out.clear();
    host.hidden = false;
    saveButton.disabled = false;
    fullButton.disabled = false;
    // key 를 바꿔 편집기를 새로 세운다 — 앞 파일의 되돌리기 기록이 섞이지 않게.
    root.render(createElement(Workbook, {
      key: generation,
      ref: ((instance: { getAllSheets(): Sheet[] } | null) => { api = instance; }) as never,
      data: prepareForEditor(sheets),
      forceCalculation: true,
      lang: 'en',
      showFormulaBar: true,
      currency: '₩',
      onChange: (data: Sheet[]) => { latest = data; dirty = true; },
    }));
    const drawWon = (tries: number): void => {
      const icon = canvas.querySelector('symbol#currency-format path');
      if (icon) icon.setAttribute('d', WON);
      else if (tries) setTimeout(() => drawWon(tries - 1), 50);
    };
    drawWon(40);
  };

  const open = async (picked: File[]): Promise<void> => {
    const chosen = picked[0];
    if (!chosen) return;
    if (!/\.(xlsx|xls|ods|csv)$/i.test(chosen.name)) { say('.xlsx·.xls·.ods·.csv 파일만 열 수 있습니다.', 'error'); return; }
    if (chosen.size > LIMIT) { say(`파일이 너무 큽니다(${size(chosen.size)}). 20MB까지 엽니다.`, 'error'); return; }
    if (dirty && !confirm('저장하지 않은 고침이 있습니다. 새 파일을 열까요?')) return;
    say(`${chosen.name} 여는 중…`);
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      const zip = ZIP_SIGNATURE.every((b, i) => bytes[i] === b) && /\.xlsx$/i.test(chosen.name);
      const sheets = zip ? await fromXlsx(bytes) : fromOther(bytes);
      mount(sheets, stem(chosen.name));
      say(`${chosen.name} · 시트 ${sheets.length}개를 열었습니다. 다 고쳤으면 ".xlsx 로 저장"을 누르세요.`, 'ok');
    } catch (error) {
      say(`열지 못했습니다: ${reason(error)}`, 'error');
    }
  };

  const setFull = (on: boolean): void => {
    host.classList.toggle('is-full', on);
    document.documentElement.classList.toggle('sheet-editor-locked', on);
    fullButton.setAttribute('aria-pressed', String(on));
    exitButton.hidden = !on;
    // 편집기는 창 크기가 바뀐 것을 듣고 다시 그린다.
    window.dispatchEvent(new Event('resize'));
    if (on) exitButton.focus();
    else fullButton.focus();
  };

  newButton.addEventListener('click', () => {
    if (dirty && !confirm('저장하지 않은 고침이 있습니다. 새 표를 만들까요?')) return;
    mount(blankSheets(), '새 표');
    say('새 표를 만들었습니다. 칸을 눌러 적으세요.', 'ok');
  });
  fullButton.addEventListener('click', () => setFull(!host.classList.contains('is-full')));
  exitButton.addEventListener('click', () => setFull(false));
  host.addEventListener('keydown', event => { if (event.key === 'Escape' && host.classList.contains('is-full')) setFull(false); });

  saveButton.addEventListener('click', () => void (async () => {
    saveButton.disabled = true;
    say('저장하는 중…');
    try {
      const sheets = api?.getAllSheets() ?? latest;
      const bytes = await toXlsx(sheets);
      out.clear();
      out.add(bytes, `${name}.xlsx`, XLSX_MIME);
      dirty = false;
      say('저장했습니다. 아래 링크로 내려받으세요.', 'ok');
    } catch (error) {
      say(`저장하지 못했습니다: ${reason(error)}`, 'error');
    } finally {
      saveButton.disabled = false;
    }
  })());

  filePicker(input, files => { void open(files); });
  return tool;
}
