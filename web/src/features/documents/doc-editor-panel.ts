/**
 * 워드처럼 편집 — 종이 모양 화면에서 글을 쓰고 꾸며 .docx 로 저장한다.
 *
 * 편집기는 TipTap(MIT), 파일은 `doc-editor-io.ts` 가 오간다. 모두 브라우저 안에서 끝난다.
 * 도구 막대는 한국어로, 단추마다 이름(aria-label)과 단축키를 단다.
 */
import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

import { reason } from '../../shared/errors';
import { filePicker, need, outputs, size, statusLine, stem, toolSection } from '../../shared/kit';
import { docxToHtml, toDocx, type PMNode } from './doc-editor-io';

const LIMIT = 30 * 1024 * 1024;
const IMAGE_LIMIT = 5 * 1024 * 1024;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type Chain = ReturnType<Editor['chain']>;
interface Action { id: string; label: string; text: string; run: (chain: Chain) => Chain; active?: (editor: Editor) => boolean; can?: (editor: Editor) => boolean; group: string }

const ACTIONS: Action[] = [
  { group: 'history', id: 'undo', label: '되돌리기 (Ctrl+Z)', text: '↶', run: c => c.undo(), can: e => e.can().undo() },
  { group: 'history', id: 'redo', label: '다시 하기 (Ctrl+Y)', text: '↷', run: c => c.redo(), can: e => e.can().redo() },
  { group: 'mark', id: 'bold', label: '굵게 (Ctrl+B)', text: '가', run: c => c.toggleBold(), active: e => e.isActive('bold') },
  { group: 'mark', id: 'italic', label: '기울임 (Ctrl+I)', text: '가', run: c => c.toggleItalic(), active: e => e.isActive('italic') },
  { group: 'mark', id: 'underline', label: '밑줄 (Ctrl+U)', text: '가', run: c => c.toggleUnderline(), active: e => e.isActive('underline') },
  { group: 'mark', id: 'strike', label: '취소선', text: '가', run: c => c.toggleStrike(), active: e => e.isActive('strike') },
  { group: 'align', id: 'left', label: '왼쪽 맞춤', text: '⯇', run: c => c.setTextAlign('left'), active: e => e.isActive({ textAlign: 'left' }) },
  { group: 'align', id: 'center', label: '가운데 맞춤', text: '≡', run: c => c.setTextAlign('center'), active: e => e.isActive({ textAlign: 'center' }) },
  { group: 'align', id: 'right', label: '오른쪽 맞춤', text: '⯈', run: c => c.setTextAlign('right'), active: e => e.isActive({ textAlign: 'right' }) },
  { group: 'align', id: 'justify', label: '양쪽 맞춤', text: '☰', run: c => c.setTextAlign('justify'), active: e => e.isActive({ textAlign: 'justify' }) },
  { group: 'list', id: 'bullet', label: '글머리 목록', text: '• 목록', run: c => c.toggleBulletList(), active: e => e.isActive('bulletList') },
  { group: 'list', id: 'ordered', label: '번호 목록', text: '1. 목록', run: c => c.toggleOrderedList(), active: e => e.isActive('orderedList') },
  { group: 'insert', id: 'table', label: '표 넣기 (3×3)', text: '표', run: c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) },
  { group: 'insert', id: 'rule', label: '가로줄 넣기', text: '―', run: c => c.setHorizontalRule() },
  { group: 'insert', id: 'clear', label: '서식 지우기', text: '지움', run: c => c.unsetAllMarks().clearNodes() },
  { group: 'table', id: 'row-after', label: '아래에 행 넣기', text: '행+', run: c => c.addRowAfter(), can: e => e.can().addRowAfter() },
  { group: 'table', id: 'row-delete', label: '행 지우기', text: '행−', run: c => c.deleteRow(), can: e => e.can().deleteRow() },
  { group: 'table', id: 'col-after', label: '오른쪽에 열 넣기', text: '열+', run: c => c.addColumnAfter(), can: e => e.can().addColumnAfter() },
  { group: 'table', id: 'col-delete', label: '열 지우기', text: '열−', run: c => c.deleteColumn(), can: e => e.can().deleteColumn() },
  { group: 'table', id: 'merge', label: '칸 합치기·나누기', text: '합치기', run: c => c.mergeOrSplit(), can: e => e.can().mergeOrSplit() },
  { group: 'table', id: 'table-delete', label: '표 지우기', text: '표 지움', run: c => c.deleteTable(), can: e => e.can().deleteTable() },
];

const SIZES = ['8', '9', '10', '10.5', '11', '12', '14', '16', '18', '20', '24', '28', '32', '36'];

export function docEditorTool(): HTMLElement {
  const tool = toolSection('conv-doc-editor', `
    <h2>워드처럼 편집</h2>
    <p class="conv-note">종이 모양 화면에서 글을 쓰고 꾸밉니다 — 제목, 글꼴 크기·색, 굵게·밑줄, 정렬, 목록, 표(행·열 넣기, 칸 합치기), 그림.
      .docx 를 열어 고치거나 새로 쓰고, .docx 로 저장하거나 인쇄·PDF 로 냅니다. 파일은 이 기기를 벗어나지 않습니다. 30MB까지.</p>
    <details class="conv-more"><summary>알아 둘 것</summary>
      <ul class="conv-notes">
        <li>.docx 를 열면 <strong>내용과 짜임</strong>(제목·굵게·목록·표·그림·링크)만 옮겨 옵니다. 글꼴·색·정렬·머리글·바닥글·쪽 설정은 빠지고, 탭은 띄어쓰기로 바뀝니다.
          회사 양식을 그대로 두고 몇 글자만 바꿀 문서는 <strong>Word 편집</strong>(제자리 고치기)을 쓰세요.</li>
        <li>저장한 .docx 는 A4, 여백 2.54cm, 맑은 고딕 10.5pt 로 나갑니다.</li>
        <li>옛 Word 형식(.doc)은 열지 못합니다.</li>
      </ul>
    </details>
    <label class="conv-drop" for="doc-editor-file">
      <input id="doc-editor-file" type="file" accept=".docx,${DOCX_MIME}" />
      <span>Word 파일(.docx)을 고르거나 여기에 끌어다 놓으세요 — 없으면 아래에 바로 쓰세요</span>
    </label>
    <div class="conv-actions doc-editor-bar">
      <button type="button" data-action="new">새 문서</button>
      <button type="button" class="conv-download" data-action="save">.docx 로 저장</button>
      <button type="button" data-action="print">인쇄·PDF</button>
    </div>
    <div class="conv-results">
      <p class="conv-status" role="status" aria-live="polite"></p>
      <ul class="conv-notes doc-editor-warnings" aria-label="열면서 빠진 것"></ul>
      <div class="conv-outputs conv-actions doc-editor-outputs" aria-label="저장 결과"></div>
    </div>
    <div class="doc-editor-frame">
      <div class="doc-editor-toolbar" role="toolbar" aria-label="글 꾸미기">
        <select data-control="block" aria-label="문단 모양">
          <option value="p">본문</option><option value="1">제목 1</option><option value="2">제목 2</option><option value="3">제목 3</option>
        </select>
        <select data-control="size" aria-label="글자 크기">
          <option value="">크기</option>${SIZES.map(s => `<option value="${s}">${s}</option>`).join('')}
        </select>
        <label class="doc-color" title="글자 색"><span aria-hidden="true">A</span><input type="color" data-control="color" value="#c00000" aria-label="글자 색" /></label>
        <label class="doc-color doc-color--bg" title="형광펜"><span aria-hidden="true">형</span><input type="color" data-control="highlight" value="#fff59d" aria-label="형광펜 색" /></label>
        <span class="doc-editor-buttons"></span>
        <label class="doc-editor-image" title="그림 넣기"><input type="file" accept="image/png,image/jpeg,image/gif" data-control="image" aria-label="그림 넣기" /><span aria-hidden="true">그림</span></label>
      </div>
      <div class="doc-editor-paper"><div class="doc-editor-page"></div></div>
    </div>
  `);

  const input = need<HTMLInputElement>(tool, '#doc-editor-file');
  const say = statusLine(need(tool, '.conv-status'));
  const warnings = need<HTMLUListElement>(tool, '.doc-editor-warnings');
  const out = outputs(need(tool, '.doc-editor-outputs'));
  const page = need<HTMLElement>(tool, '.doc-editor-page');
  const buttonsHost = need<HTMLElement>(tool, '.doc-editor-buttons');
  const blockSelect = need<HTMLSelectElement>(tool, '[data-control="block"]');
  const sizeSelect = need<HTMLSelectElement>(tool, '[data-control="size"]');
  const colorInput = need<HTMLInputElement>(tool, '[data-control="color"]');
  const highlightInput = need<HTMLInputElement>(tool, '[data-control="highlight"]');
  const imageInput = need<HTMLInputElement>(tool, '[data-control="image"]');

  let name = '새 문서';
  let dirty = false;
  window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });

  const editor = new Editor({
    element: page,
    // 편집기가 <style> 을 끼워 넣으려 하지만 배포본의 CSP(style-src 'self')가 막는다. 같은 규칙을 converters.css 에 둔다.
    injectCSS: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TableKit.configure({ table: { resizable: true } }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyleKit,
      Image.configure({ allowBase64: true }),
    ],
    content: '<p></p>',
    editorProps: { attributes: { 'aria-label': '문서 본문', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'false' } },
    onUpdate: () => { dirty = true; out.clear(); },
    onTransaction: () => refresh(),
  });

  const buttons = new Map<string, HTMLButtonElement>();
  let group = '';
  for (const action of ACTIONS) {
    if (group && action.group !== group) {
      const sep = document.createElement('span');
      sep.className = 'doc-editor-sep';
      sep.setAttribute('aria-hidden', 'true');
      buttonsHost.append(sep);
    }
    group = action.group;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `doc-tool doc-tool--${action.id}`;
    button.textContent = action.text;
    button.title = action.label;
    button.setAttribute('aria-label', action.label);
    if (action.active) button.setAttribute('aria-pressed', 'false');
    // 누를 때 편집기에서 초점을 빼앗지 않는다 — 고른 글자가 풀리지 않게.
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => { action.run(editor.chain().focus()).run(); });
    buttons.set(action.id, button);
    buttonsHost.append(button);
  }

  function refresh(): void {
    for (const action of ACTIONS) {
      const button = buttons.get(action.id)!;
      if (action.active) button.setAttribute('aria-pressed', String(action.active(editor)));
      if (action.can) button.disabled = !action.can(editor);
    }
    blockSelect.value = editor.isActive('heading', { level: 1 }) ? '1' : editor.isActive('heading', { level: 2 }) ? '2' : editor.isActive('heading', { level: 3 }) ? '3' : 'p';
    const fontSize = String(editor.getAttributes('textStyle')['fontSize'] ?? '').replace(/pt$/, '');
    sizeSelect.value = SIZES.includes(fontSize) ? fontSize : '';
  }
  refresh();

  blockSelect.addEventListener('change', () => {
    const value = blockSelect.value;
    const chain = editor.chain().focus();
    (value === 'p' ? chain.setParagraph() : chain.setHeading({ level: Number(value) as 1 | 2 | 3 })).run();
  });
  sizeSelect.addEventListener('change', () => {
    const chain = editor.chain().focus();
    (sizeSelect.value ? chain.setFontSize(`${sizeSelect.value}pt`) : chain.unsetFontSize()).run();
  });
  colorInput.addEventListener('input', () => { editor.chain().focus().setColor(colorInput.value).run(); });
  highlightInput.addEventListener('input', () => { editor.chain().focus().setBackgroundColor(highlightInput.value).run(); });
  imageInput.addEventListener('change', () => {
    const file = imageInput.files?.[0];
    imageInput.value = '';
    if (!file) return;
    if (file.size > IMAGE_LIMIT) { say(`그림이 너무 큽니다(${size(file.size)}). 5MB까지 넣습니다.`, 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => { editor.chain().focus().setImage({ src: String(reader.result) }).run(); };
    reader.readAsDataURL(file);
  });

  const open = async (picked: File[]): Promise<void> => {
    const chosen = picked[0];
    if (!chosen) return;
    if (/\.doc$/i.test(chosen.name)) { say('옛 Word 형식(.doc)은 열 수 없습니다. Word·한글에서 .docx 로 저장한 뒤 올려 주세요.', 'error'); return; }
    if (!/\.docx$/i.test(chosen.name)) { say('.docx 파일만 열 수 있습니다.', 'error'); return; }
    if (chosen.size > LIMIT) { say(`파일이 너무 큽니다(${size(chosen.size)}). 30MB까지 엽니다.`, 'error'); return; }
    if (dirty && !confirm('저장하지 않은 고침이 있습니다. 새 파일을 열까요?')) return;
    say(`${chosen.name} 여는 중…`);
    try {
      const { html, warnings: lost } = await docxToHtml(new Uint8Array(await chosen.arrayBuffer()));
      editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
      name = stem(chosen.name);
      dirty = false;
      out.clear();
      // mammoth 의 경고는 영어라 갈래만 한국어로 알린다.
      const notes = [
        lost.some(text => /style/i.test(text)) ? '원본의 문단 스타일 일부를 알아보지 못해 본문 글로 옮겼습니다.' : '',
        lost.some(text => /image|picture|drawing/i.test(text)) ? '일부 그림을 옮기지 못했습니다.' : '',
        lost.some(text => !/style|image|picture|drawing/i.test(text)) ? '옮기지 못한 서식이 있습니다. 원본과 견주어 확인해 주세요.' : '',
      ].filter(Boolean);
      warnings.replaceChildren(...notes.map(text => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }));
      say(`${chosen.name} 을(를) 열었습니다. 고친 뒤 ".docx 로 저장"을 누르세요.`, 'ok');
      editor.commands.focus('start');
    } catch (error) {
      say(`열지 못했습니다: ${reason(error)}`, 'error');
    }
  };

  need<HTMLButtonElement>(tool, '[data-action="new"]').addEventListener('click', () => {
    if (dirty && !confirm('저장하지 않은 고침이 있습니다. 새 문서를 시작할까요?')) return;
    editor.commands.setContent('<p></p>', { emitUpdate: false });
    name = '새 문서';
    dirty = false;
    out.clear();
    warnings.replaceChildren();
    say('새 문서를 시작했습니다.', 'ok');
    editor.commands.focus();
  });

  const saveButton = need<HTMLButtonElement>(tool, '[data-action="save"]');
  saveButton.addEventListener('click', () => void (async () => {
    saveButton.disabled = true;
    say('저장하는 중…');
    try {
      const bytes = await toDocx(editor.getJSON() as PMNode);
      out.clear();
      out.add(bytes, `${name}.docx`, DOCX_MIME);
      dirty = false;
      say('저장했습니다. 아래 링크로 내려받으세요.', 'ok');
    } catch (error) {
      say(`저장하지 못했습니다: ${reason(error)}`, 'error');
    } finally {
      saveButton.disabled = false;
    }
  })());

  // 인쇄는 종이 부분만 — 브라우저의 "PDF 로 저장"으로 PDF 도 만든다.
  need<HTMLButtonElement>(tool, '[data-action="print"]').addEventListener('click', () => {
    document.documentElement.classList.add('doc-printing');
    const done = (): void => { document.documentElement.classList.remove('doc-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1000);
  });

  filePicker(input, files => { void open(files); });
  return tool;
}
