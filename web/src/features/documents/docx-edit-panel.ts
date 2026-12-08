/**
 * Word 편집 — Word 가 없는 곳(휴대폰·남의 PC)에서 계약서·공문의 이름·날짜·금액을 급히 고친다.
 *
 * 문서를 문단 단위로 보여 주고, 문단을 누르면 그 자리에서 고친다. 표는 표 모양 그대로
 * 보여 빈 칸에 글자를 채울 수 있다. 찾아 바꾸기로 같은 말을 문서 전체에서 한 번에 바꾼다.
 * 저장은 원본 XML 의 글자만 바꾼다(`docx-edit.ts`) — 양식은 그대로 남는다.
 */
import { reason } from '../../shared/errors';
import { comma, filePicker, need, outputs, size, statusLine, stem, toolSection } from '../../shared/kit';
import { openDocx, planReplace, previewText, saveDocx, type DocxDocument, type DocxPart, type Paragraph } from './docx-edit';

const LIMIT = 30 * 1024 * 1024;
const MAX_SHOWN = 3000;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const PART_TITLE: Record<DocxPart['kind'], string> = { body: '본문', header: '머리글', footer: '바닥글' };

export function docxEditTool(): HTMLElement {
  const tool = toolSection('conv-docx-edit', `
    <h2>Word 편집</h2>
    <p class="conv-note">Word 문서(.docx)의 <strong>글자</strong>를 고치거나 찾아 바꿉니다. 표의 빈 칸도 채울 수 있습니다.
      글꼴·굵기·표·머리글·번호 같은 양식은 원본 그대로 두고 바꾼 글자만 바꿉니다. 파일은 이 기기를 벗어나지 않습니다. 30MB까지.</p>
    <details class="conv-more"><summary>안 되는 것</summary>
      <ul class="conv-notes">
        <li>문단·표 행 더하기와 지우기, 글꼴·크기·색 바꾸기, 그림 넣기.</li>
        <li>탭과 줄바꿈 기호는 지우거나 새로 넣지 못합니다(그 앞뒤 글자는 고칠 수 있습니다).</li>
        <li>새로 넣은 글자는 바로 앞 글자(빈 문단이면 그 문단 기호)의 서식을 따릅니다.</li>
        <li>옛 Word 형식(.doc), 암호가 걸린 문서. .doc 은 Word·한글에서 .docx 로 저장한 뒤 올려 주세요.</li>
        <li>각주·메모·변경 내용 추적 중 지운 글자는 보이지 않고 고치지 않습니다.</li>
      </ul>
    </details>
    <label class="conv-drop" for="docx-edit-file">
      <input id="docx-edit-file" type="file" accept=".docx,${DOCX_MIME}" />
      <span>Word 파일(.docx)을 고르거나 여기에 끌어다 놓으세요</span>
    </label>
    <div class="conv-results">
      <p class="conv-status" role="status" aria-live="polite"></p>
      <ul class="conv-notes docx-edit-problems" aria-label="고치지 못한 문단"></ul>
      <div class="conv-outputs conv-actions docx-edit-outputs" aria-label="저장 결과"></div>
    </div>
    <div class="docx-edit-tools" hidden>
      <fieldset class="docx-edit-replace">
        <legend>찾아 바꾸기</legend>
        <label>찾을 말 <input type="text" id="docx-edit-find" autocomplete="off" /></label>
        <label>바꿀 말 <input type="text" id="docx-edit-with" autocomplete="off" /></label>
        <label class="conv-check"><input type="checkbox" id="docx-edit-case" /> 대소문자 구분</label>
        <button type="button" data-action="replace" disabled>모두 바꾸기</button>
      </fieldset>
      <div class="conv-actions docx-edit-bar">
        <button type="button" class="conv-download" data-action="save" disabled>고친 파일 저장</button>
        <button type="button" data-action="undo" disabled>모두 되돌리기</button>
      </div>
      <p class="conv-note">문단을 눌러 고치세요. <kbd>Enter</kbd> 로 마치고 <kbd>Esc</kbd> 로 취소합니다. 고친 문단은 색으로 표시됩니다.</p>
    </div>
    <div class="docx-edit-doc" hidden></div>
  `);

  const input = need<HTMLInputElement>(tool, '#docx-edit-file');
  const say = statusLine(need(tool, '.conv-status'));
  const problemList = need<HTMLUListElement>(tool, '.docx-edit-problems');
  const out = outputs(need(tool, '.docx-edit-outputs'));
  const tools = need<HTMLElement>(tool, '.docx-edit-tools');
  const view = need<HTMLElement>(tool, '.docx-edit-doc');
  const findField = need<HTMLInputElement>(tool, '#docx-edit-find');
  const withField = need<HTMLInputElement>(tool, '#docx-edit-with');
  const caseField = need<HTMLInputElement>(tool, '#docx-edit-case');
  const replaceButton = need<HTMLButtonElement>(tool, '[data-action="replace"]');
  const saveButton = need<HTMLButtonElement>(tool, '[data-action="save"]');
  const undoButton = need<HTMLButtonElement>(tool, '[data-action="undo"]');

  let file: { name: string } | null = null;
  let doc: DocxDocument | null = null;
  const edits = new Map<string, string>();
  const buttons = new Map<string, HTMLButtonElement>();

  const current = (p: Paragraph): string => edits.get(p.id) ?? p.text;
  const refresh = (): void => {
    saveButton.disabled = edits.size === 0;
    undoButton.disabled = edits.size === 0;
  };
  const label = (p: Paragraph): string =>
    p.table ? `표 ${p.table.index + 1}의 ${p.table.row + 1}행 ${p.table.cell + 1}칸` : PART_TITLE[p.kind];

  const paint = (p: Paragraph): void => {
    const button = buttons.get(p.id);
    if (!button) return;
    const text = current(p);
    button.textContent = text || ' ';
    button.dataset['empty'] = text ? '' : 'yes';
    button.toggleAttribute('data-edited', edits.has(p.id));
    button.setAttribute('aria-label', `${label(p)}: ${text || '빈 칸'} 고치기`);
  };

  const setText = (p: Paragraph, text: string): void => {
    if (text === p.text) edits.delete(p.id); else edits.set(p.id, text);
    paint(p);
  };

  const startEdit = (p: Paragraph): void => {
    const button = buttons.get(p.id);
    if (!button) return;
    const field = document.createElement('textarea');
    field.className = 'docx-edit-input';
    field.value = current(p);
    field.rows = Math.min(8, Math.max(1, Math.ceil(field.value.length / 60)));
    field.setAttribute('aria-label', `${label(p)} 새 글`);
    let finished = false;
    const finish = (keep: boolean): void => {
      if (finished) return;
      finished = true;
      if (keep) {
        // 원래 있던 탭·줄바꿈 수와 다르게 새 줄을 넣으면 저장에서 막힌다 — 여기서 미리 줄인다.
        const original = current(p);
        let text = field.value;
        const newlines = (s: string): number => (s.match(/\n/g) ?? []).length;
        if (newlines(text) > newlines(original)) text = text.replace(/\n/g, ' ');
        setText(p, text);
        out.clear();
        refresh();
        say(edits.size ? `고친 문단 ${comma(edits.size)}개. 다 고쳤으면 "고친 파일 저장"을 누르세요.` : '');
      }
      field.replaceWith(button);
      button.focus({ preventScroll: true });
    };
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); finish(true); }
      if (event.key === 'Escape') { event.preventDefault(); finish(false); }
    });
    field.addEventListener('input', () => { field.rows = Math.min(8, Math.max(field.rows, Math.ceil(field.value.length / 60))); });
    field.addEventListener('blur', () => finish(true));
    button.replaceWith(field);
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  };

  const paragraphButton = (p: Paragraph): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'docx-para';
    if (/^(heading|title|제목)/i.test(p.style)) button.dataset['heading'] = 'yes';
    if (p.close < 0 && !p.bare) button.disabled = true;
    button.addEventListener('click', () => startEdit(p));
    buttons.set(p.id, button);
    paint(p);
    return button;
  };

  const renderPart = (part: DocxPart, shown: { count: number }): HTMLElement => {
    const section = document.createElement('section');
    section.className = 'docx-part';
    const heading = document.createElement('h3');
    heading.textContent = PART_TITLE[part.kind];
    section.append(heading);
    let table: HTMLTableElement | null = null;
    let tableIndex = -1;
    let row: HTMLTableRowElement | null = null;
    let rowIndex = -1;
    let cellIndex = -1;
    let cell: HTMLTableCellElement | null = null;
    for (const p of part.paragraphs) {
      if (shown.count >= MAX_SHOWN) break;
      shown.count++;
      if (!p.table) {
        table = null;
        section.append(paragraphButton(p));
        continue;
      }
      if (!table || tableIndex !== p.table.index) {
        table = document.createElement('table');
        table.className = 'docx-table';
        const wrap = document.createElement('div');
        wrap.className = 'docx-table-wrap';
        wrap.append(table);
        section.append(wrap);
        tableIndex = p.table.index;
        rowIndex = -1;
      }
      if (rowIndex !== p.table.row) {
        row = table.insertRow();
        rowIndex = p.table.row;
        cellIndex = -1;
      }
      if (cellIndex !== p.table.cell) {
        cell = row!.insertCell();
        if (p.table.span > 1) cell.colSpan = p.table.span;
        cellIndex = p.table.cell;
      }
      cell!.append(paragraphButton(p));
    }
    return section;
  };

  const render = (): void => {
    if (!doc) return;
    view.replaceChildren();
    buttons.clear();
    const shown = { count: 0 };
    const total = doc.parts.reduce((n, part) => n + part.paragraphs.length, 0);
    for (const part of doc.parts) {
      if (!part.paragraphs.length) continue;
      if (part.kind === 'body') { view.append(renderPart(part, shown)); continue; }
      // 머리글·바닥글은 접어 둔다. 대개 고칠 일이 적고 본문을 밀어낸다.
      const details = document.createElement('details');
      details.className = 'docx-part-more';
      const summary = document.createElement('summary');
      summary.textContent = `${PART_TITLE[part.kind]} (${part.path.split('/').pop()})`;
      details.append(summary, renderPart(part, shown));
      view.append(details);
    }
    if (total > MAX_SHOWN) say(`문단이 많아 앞의 ${comma(MAX_SHOWN)}개만 보여 줍니다. 찾아 바꾸기는 문서 전체에 적용됩니다.`);
  };

  const open = async (picked: File[]): Promise<void> => {
    const chosen = picked[0];
    if (!chosen) return;
    out.clear();
    problemList.replaceChildren();
    edits.clear();
    refresh();
    if (/\.doc$/i.test(chosen.name)) { say('옛 Word 형식(.doc)은 열 수 없습니다. Word·한글에서 .docx 로 저장한 뒤 올려 주세요.', 'error'); return; }
    if (!/\.docx$/i.test(chosen.name)) { say('.docx 파일만 고칠 수 있습니다.', 'error'); return; }
    if (chosen.size > LIMIT) { say(`파일이 너무 큽니다(${size(chosen.size)}). 30MB까지 엽니다.`, 'error'); return; }
    say(`${chosen.name} 읽는 중…`);
    try {
      doc = openDocx(new Uint8Array(await chosen.arrayBuffer()));
      file = { name: chosen.name };
      tools.hidden = false;
      view.hidden = false;
      render();
      const count = doc.parts.reduce((n, part) => n + part.paragraphs.filter(p => p.text).length, 0);
      say(`${chosen.name} · 글이 든 문단 ${comma(count)}개. 고칠 문단을 누르세요.`, 'ok');
    } catch (error) {
      doc = null; file = null;
      tools.hidden = true; view.hidden = true;
      say(`열지 못했습니다: ${reason(error)}`, 'error');
    }
  };

  const updateReplace = (): void => { replaceButton.disabled = !doc || !findField.value; };
  findField.addEventListener('input', updateReplace);
  findField.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); replaceButton.click(); } });
  withField.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); replaceButton.click(); } });

  replaceButton.addEventListener('click', () => {
    if (!doc || !findField.value) return;
    // 이미 고친 글에도 적용한다 — 문단마다 지금 보이는 글에서 찾는다.
    const snapshot: DocxDocument = { files: doc.files, parts: doc.parts.map(part => ({ ...part, paragraphs: part.paragraphs.map(p => ({ ...p, text: current(p) })) })) };
    const { plan, count } = planReplace(snapshot, findField.value, withField.value, { matchCase: caseField.checked });
    if (!count) { say(`"${findField.value}" 을(를) 찾지 못했습니다.`, 'error'); return; }
    doc.parts.forEach((part, i) => part.paragraphs.forEach((original, j) => {
      const splices = plan.get(original.id);
      if (splices) setText(original, previewText(snapshot.parts[i]!.paragraphs[j]!.text, splices));
    }));
    out.clear();
    refresh();
    say(`${comma(count)}곳을 바꿨습니다(문단 ${comma(plan.size)}개). 확인한 뒤 "고친 파일 저장"을 누르세요.`, 'ok');
  });

  undoButton.addEventListener('click', () => {
    edits.clear();
    out.clear();
    problemList.replaceChildren();
    render();
    refresh();
    say('고친 것을 모두 되돌렸습니다.');
  });

  saveButton.addEventListener('click', () => {
    if (!doc || !file || !edits.size) return;
    try {
      const saved = saveDocx(doc, [...edits].map(([id, text]) => ({ id, text })));
      const all = doc.parts.flatMap(part => part.paragraphs);
      problemList.replaceChildren(...saved.problems.map(problem => {
        const li = document.createElement('li');
        const p = all.find(x => x.id === problem.id);
        li.textContent = `${p ? `${label(p)} "${p.text.slice(0, 30)}${p.text.length > 30 ? '…' : ''}"` : problem.id}: ${problem.reason}`;
        return li;
      }));
      out.clear();
      if (!saved.written) { say('저장할 수 있는 고침이 없습니다. 아래 까닭을 보세요.', 'error'); return; }
      out.add(saved.bytes, `${stem(file.name)}-고침.docx`, DOCX_MIME);
      say(saved.problems.length
        ? `문단 ${comma(saved.written)}개를 담았습니다. 고치지 못한 ${comma(saved.problems.length)}개는 아래를 보세요.`
        : `문단 ${comma(saved.written)}개를 고쳐 담았습니다. 아래 링크로 내려받으세요.`, saved.problems.length ? 'error' : 'ok');
    } catch (error) { say(`저장하지 못했습니다: ${reason(error)}`, 'error'); }
  });

  filePicker(input, files => { void open(files); });
  return tool;
}
