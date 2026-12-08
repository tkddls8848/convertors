/**
 * Word 찾아 바꾸기 — 같은 양식으로 만든 문서 여러 개에서 회사 이름·연도·담당자를 한 번에 바꾼다.
 *
 * 문서마다 `docx-edit.ts` 의 찾아 바꾸기를 차례로 적용한다. 양식은 그대로이고 찾은 글자만
 * 바뀐다. 여러 파일이면 ZIP 하나로도 묶어 준다.
 */
import { zipSync } from 'fflate';

import { reason } from '../../shared/errors';
import { comma, filePicker, need, outputs, size, statusLine, stem, toolSection, yieldToPaint } from '../../shared/kit';
import { openDocx, planReplace, saveDocx } from './docx-edit';

const LIMITS = { files: 50, bytes: 30 * 1024 * 1024, pairs: 20 };
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function docxReplaceTool(): HTMLElement {
  const tool = toolSection('conv-docx-replace', `
    <h2>Word 찾아 바꾸기</h2>
    <p class="conv-note">Word 문서(.docx) 여러 개에서 같은 말을 한 번에 바꿉니다. 본문·표·머리글·바닥글을 모두 찾고,
      양식은 그대로 둔 채 찾은 글자만 바꿉니다. 파일은 이 기기를 벗어나지 않습니다. 한 번에 ${LIMITS.files}개, 파일마다 30MB까지.</p>
    <label class="conv-drop" for="docx-replace-files">
      <input id="docx-replace-files" type="file" multiple accept=".docx,${DOCX_MIME}" />
      <span>Word 파일(.docx)들을 고르거나 여기에 끌어다 놓으세요</span>
    </label>
    <ul class="conv-notes docx-replace-files" aria-label="고른 파일"></ul>
    <p class="conv-actions"><button type="button" data-action="clear" hidden>고른 파일 비우기</button></p>
    <fieldset class="docx-replace-pairs">
      <legend>바꿀 말</legend>
      <div class="docx-replace-rows"></div>
      <div class="conv-actions">
        <button type="button" data-action="add">+ 한 줄 더</button>
        <label class="conv-check"><input type="checkbox" id="docx-replace-case" /> 대소문자 구분</label>
        <label class="conv-check"><input type="checkbox" id="docx-replace-word" /> 낱말 단위로만</label>
      </div>
    </fieldset>
    <div class="conv-actions">
      <button type="button" class="conv-download" data-action="run" disabled>바꾸기</button>
    </div>
    <div class="conv-results">
      <p class="conv-status" role="status" aria-live="polite"></p>
      <ul class="conv-notes docx-replace-report" aria-label="파일별 결과"></ul>
      <div class="conv-outputs conv-actions docx-replace-outputs" aria-label="저장 결과"></div>
    </div>
  `);

  const input = need<HTMLInputElement>(tool, '#docx-replace-files');
  const fileList = need<HTMLUListElement>(tool, '.docx-replace-files');
  const rows = need<HTMLElement>(tool, '.docx-replace-rows');
  const addButton = need<HTMLButtonElement>(tool, '[data-action="add"]');
  const clearButton = need<HTMLButtonElement>(tool, '[data-action="clear"]');
  const runButton = need<HTMLButtonElement>(tool, '[data-action="run"]');
  const caseField = need<HTMLInputElement>(tool, '#docx-replace-case');
  const wordField = need<HTMLInputElement>(tool, '#docx-replace-word');
  const say = statusLine(need(tool, '.conv-status'));
  const report = need<HTMLUListElement>(tool, '.docx-replace-report');
  const out = outputs(need(tool, '.docx-replace-outputs'));

  let files: File[] = [];
  let busy = false;
  let rowCount = 0;

  const pairs = (): Array<{ find: string; replace: string }> =>
    [...rows.querySelectorAll<HTMLElement>('.docx-replace-row')]
      .map(row => ({ find: row.querySelector<HTMLInputElement>('[data-role="find"]')!.value, replace: row.querySelector<HTMLInputElement>('[data-role="replace"]')!.value }))
      .filter(pair => pair.find);
  const update = (): void => { runButton.disabled = busy || !files.length || !pairs().length; };

  const addRow = (): void => {
    if (rows.children.length >= LIMITS.pairs) { say(`바꿀 말은 ${LIMITS.pairs}줄까지입니다.`, 'error'); return; }
    rowCount++;
    const row = document.createElement('div');
    row.className = 'docx-replace-row';
    row.innerHTML = `
      <label>찾을 말 <input type="text" data-role="find" autocomplete="off" /></label>
      <span aria-hidden="true">→</span>
      <label>바꿀 말 <input type="text" data-role="replace" autocomplete="off" /></label>
      <button type="button" data-role="remove" aria-label="${rowCount}번째 줄 지우기">지우기</button>`;
    row.querySelector('[data-role="remove"]')!.addEventListener('click', () => {
      row.remove();
      if (!rows.children.length) addRow();
      update();
    });
    rows.append(row);
    update();
  };
  rows.addEventListener('input', update);
  addButton.addEventListener('click', () => {
    addRow();
    rows.lastElementChild?.querySelector<HTMLInputElement>('input')?.focus();
  });
  addRow();

  const receive = (picked: File[]): void => {
    out.clear();
    report.replaceChildren();
    const docx = picked.filter(f => /\.docx$/i.test(f.name));
    const skipped = picked.length - docx.length;
    const merged = [...files, ...docx].filter((f, i, all) => all.findIndex(g => g.name === f.name && g.size === f.size) === i);
    const tooBig = merged.filter(f => f.size > LIMITS.bytes);
    files = merged.filter(f => f.size <= LIMITS.bytes).slice(0, LIMITS.files);
    fileList.replaceChildren(...files.map(f => {
      const li = document.createElement('li');
      li.textContent = `${f.name} (${size(f.size)})`;
      return li;
    }));
    const notes = [
      skipped ? `.docx 가 아닌 ${skipped}개는 뺐습니다(.doc 은 Word 에서 .docx 로 저장해 주세요).` : '',
      tooBig.length ? `30MB 를 넘는 ${tooBig.length}개는 뺐습니다.` : '',
      merged.length - tooBig.length > LIMITS.files ? `한 번에 ${LIMITS.files}개까지만 받았습니다.` : '',
    ].filter(Boolean).join(' ');
    clearButton.hidden = !files.length;
    say(notes || `파일 ${files.length}개를 골랐습니다. 바꿀 말을 적고 "바꾸기"를 누르세요.`, notes ? 'error' : undefined);
    update();
  };

  runButton.addEventListener('click', () => void (async () => {
    const list = pairs();
    if (!files.length || !list.length) return;
    busy = true;
    update();
    out.clear();
    report.replaceChildren();
    const options = { matchCase: caseField.checked, wholeWord: wordField.checked };
    const results: Array<{ name: string; bytes: Uint8Array }> = [];
    let total = 0;
    try {
      for (const [index, file] of files.entries()) {
        say(`${index + 1}/${files.length} ${file.name} 바꾸는 중…`);
        await yieldToPaint();
        const li = document.createElement('li');
        try {
          let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
          let count = 0;
          const problems: string[] = [];
          for (const pair of list) {
            const doc = openDocx(bytes);
            const plan = planReplace(doc, pair.find, pair.replace, options);
            if (!plan.count) continue;
            const saved = saveDocx(doc, plan.plan);
            if (saved.written) bytes = saved.bytes;
            count += plan.count;
            if (saved.problems.length) problems.push(`"${pair.find}" 문단 ${saved.problems.length}개는 탭·줄바꿈에 걸쳐 못 바꿈`);
          }
          total += count;
          li.textContent = `${file.name}: ${comma(count)}곳 바꿈${problems.length ? ` · ${problems.join(', ')}` : ''}`;
          if (problems.length) li.dataset['tone'] = 'error';
          if (count) results.push({ name: `${stem(file.name)}-바꿈.docx`, bytes });
        } catch (error) {
          li.textContent = `${file.name}: 열지 못했습니다 — ${reason(error)}`;
          li.dataset['tone'] = 'error';
        }
        report.append(li);
      }
      if (!results.length) { say('바꾼 곳이 없습니다. 찾을 말과 옵션을 확인해 주세요.', 'error'); return; }
      for (const result of results) out.add(result.bytes, result.name, DOCX_MIME);
      if (results.length > 1) {
        const zip = zipSync(Object.fromEntries(results.map(r => [r.name, [r.bytes, { level: 0 }]])));
        out.add(zip, 'Word-바꿈.zip', 'application/zip', `한꺼번에 받기: Word-바꿈.zip (${results.length}개 · ${size(zip.length)})`);
      }
      say(`파일 ${results.length}개에서 모두 ${comma(total)}곳을 바꿨습니다. 아래 링크로 내려받으세요.`, 'ok');
    } finally {
      busy = false;
      update();
    }
  })());

  clearButton.addEventListener('click', () => {
    files = [];
    receive([]);
    say('고른 파일을 비웠습니다.');
  });
  filePicker(input, receive, () => busy);
  return tool;
}
