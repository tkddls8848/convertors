/**
 * 한글 파일 열기·변환 — 한글이 없는 PC·휴대폰에서 .hwp 를 보고 HWPX·HWP·Markdown 으로 저장한다.
 *
 * 쪽 그림은 SVG 를 `<img>` 로 보인다. 문서가 만든 SVG 를 화면에 바로 꽂지 않는 까닭은 둘이다 — 쪽마다
 * 같은 이름(id)을 써서 겹치면 글이 빠져 보이고, 남이 준 문서의 내용이 이 사이트의 화면에 섞이면 안 된다.
 */
import { reason } from '../../shared/errors';
import { comma, filePicker, need, outputs, size, statusLine, stem, toolSection } from '../../shared/kit';
import { hwpKind, hwpSession } from './hwp';
import { hwpxToMarkdown } from './hwpx';

const LIMIT = 50 * 1024 * 1024;
const MIME = { hwp: 'application/x-hwp', hwpx: 'application/haansofthwpx' };

export function hwpTool(): HTMLElement {
  const tool = toolSection('conv-hwp', `
    <h2>한글 파일 열기·변환</h2>
    <p class="conv-note">한글 문서(.hwp·.hwpx)를 한글 프로그램 없이 열어 보고, HWPX·HWP·Markdown 으로 저장합니다.
      파일은 이 기기를 벗어나지 않습니다. 50MB까지. 처음 열 때 엔진(약 4MB)을 한 번 받습니다.</p>
    <details class="conv-more"><summary>알아 둘 것</summary>
      <ul class="conv-notes">
        <li>화면의 <strong>쪽 나눔과 글꼴은 한글과 조금 다를 수 있습니다.</strong> 쪽 번호를 인용하거나 인쇄할 때는 한글에서 확인하세요.</li>
        <li>저장할 때마다 저장본을 다시 열어 글과 표가 그대로인지 견줍니다. 다르면 알려 드립니다. 그림·차트·글상자 꾸밈까지 견주지는 않습니다.</li>
        <li>Markdown 에는 글과 표만 담깁니다. 그림과 꾸밈은 빠집니다.</li>
        <li>문서 보안(DRM)이 걸린 파일은 열지 못합니다.</li>
      </ul>
    </details>
    <label class="conv-drop" for="hwp-file">
      <input id="hwp-file" type="file" accept=".hwp,.hwpx,application/x-hwp,application/haansofthwp,application/haansofthwpx,application/hwp+zip" />
      <span>한글 파일(.hwp·.hwpx)을 고르거나 여기에 끌어다 놓으세요</span>
    </label>
    <form class="conv-actions hwp-password" hidden>
      <label>문서 암호 <input type="password" id="hwp-password" autocomplete="off" /></label>
      <button type="submit">암호로 열기</button>
    </form>
    <div class="conv-results">
      <p class="conv-status" role="status" aria-live="polite"></p>
      <div class="conv-outputs conv-actions hwp-outputs" aria-label="저장 결과"></div>
    </div>
    <div class="hwp-work" hidden>
      <div class="conv-actions">
        <button type="button" class="conv-download" data-save="hwpx">HWPX 로 저장</button>
        <button type="button" data-save="hwp">HWP 로 저장</button>
        <button type="button" data-save="md">Markdown 으로 저장</button>
      </div>
      <div class="conv-actions hwp-nav">
        <button type="button" data-go="prev">이전 쪽</button>
        <label>쪽 <input type="number" id="hwp-page" min="1" value="1" /></label>
        <span class="hwp-total"></span>
        <button type="button" data-go="next">다음 쪽</button>
      </div>
      <div class="hwp-view" tabindex="0" role="region" aria-label="쪽 보기"><img alt="" /></div>
    </div>
  `);

  const input = need<HTMLInputElement>(tool, '#hwp-file');
  const say = statusLine(need(tool, '.conv-status'));
  const out = outputs(need(tool, '.hwp-outputs'));
  const work = need<HTMLElement>(tool, '.hwp-work');
  const image = need<HTMLImageElement>(tool, '.hwp-view img');
  const pageField = need<HTMLInputElement>(tool, '#hwp-page');
  const total = need<HTMLElement>(tool, '.hwp-total');
  const previous = need<HTMLButtonElement>(tool, '[data-go="prev"]');
  const next = need<HTMLButtonElement>(tool, '[data-go="next"]');
  const passwordForm = need<HTMLFormElement>(tool, '.hwp-password');
  const passwordField = need<HTMLInputElement>(tool, '#hwp-password');
  const saveButtons = [...tool.querySelectorAll<HTMLButtonElement>('[data-save]')];

  const session = hwpSession();
  let file: { name: string; bytes: Uint8Array } | null = null;
  let pages = 0;
  let page = 0;
  let url = '';
  let busy = false;
  let queued: File | null = null; // 일하는 중에 고른 파일. 말없이 버리지 않고 끝나는 대로 연다
  let ticket = 0; // 쪽을 빠르게 넘길 때 늦게 온 앞쪽 그림이 지금 쪽을 덮지 않게 한다

  const show = async (wanted: number): Promise<void> => {
    page = Math.min(pages - 1, Math.max(0, wanted));
    pageField.value = String(page + 1);
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
    const mine = ++ticket;
    try {
      const svg = await session.page(page);
      if (mine !== ticket) return;
      const fresh = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      image.src = fresh;
      image.alt = `${page + 1}쪽`;
      if (url) URL.revokeObjectURL(url);
      url = fresh;
    } catch (error) {
      if (mine === ticket) say(`${page + 1}쪽을 그리지 못했습니다: ${reason(error)}`, 'error');
    }
  };

  const open = async (password?: string): Promise<void> => {
    if (!file || busy) return;
    busy = true;
    work.hidden = true;
    out.clear();
    say(`${file.name} 여는 중…`);
    try {
      pages = await session.open(file.bytes, password);
      passwordForm.hidden = true;
      passwordField.value = '';
      pageField.max = String(pages);
      total.textContent = `/ ${comma(pages)}`;
      work.hidden = false;
      say(`${file.name} 을(를) 열었습니다. 화면 기준 ${comma(pages)}쪽입니다.`, 'ok');
      void show(0);
    } catch (error) {
      const text = reason(error);
      if (/비밀번호|암호|password|encrypt/i.test(text)) {
        passwordForm.hidden = false;
        say(password ? '암호가 맞지 않습니다. 다시 적어 주세요.' : '암호가 걸린 문서입니다. 아래에 암호를 적어 주세요.', 'error');
        passwordField.focus();
      } else say(`열지 못했습니다: ${text}`, 'error');
    } finally { finish(); }
  };
  const finish = (): void => {
    busy = false;
    const waiting = queued;
    queued = null;
    if (waiting) void receive(waiting);
  };

  const receive = async (chosen: File): Promise<void> => {
    if (busy) { queued = chosen; return; }
    passwordForm.hidden = true;
    if (chosen.size > LIMIT) { say(`파일이 너무 큽니다(${size(chosen.size)}). 50MB까지 엽니다.`, 'error'); return; }
    const bytes = new Uint8Array(await chosen.arrayBuffer());
    if (busy) { queued = chosen; return; } // 읽는 사이에 저장을 눌렀을 수 있다
    if (!hwpKind(bytes)) { say('한글 문서(.hwp·.hwpx)가 아닙니다.', 'error'); return; }
    file = { name: chosen.name, bytes };
    await open();
  };
  filePicker(input, files => { if (files[0]) void receive(files[0]); });

  passwordForm.addEventListener('submit', event => { event.preventDefault(); if (passwordField.value) void open(passwordField.value); });
  previous.addEventListener('click', () => void show(page - 1));
  next.addEventListener('click', () => void show(page + 1));
  pageField.addEventListener('change', () => void show((Number(pageField.value) || 1) - 1));

  for (const button of saveButtons) button.addEventListener('click', () => void (async () => {
    if (!file || busy) return;
    busy = true;
    for (const each of saveButtons) each.disabled = true;
    out.clear();
    say('저장하고, 글과 표가 그대로인지 견주는 중…');
    try {
      const format = button.dataset['save'] as 'hwp' | 'hwpx' | 'md';
      const saved = await session.save(format === 'md' ? 'hwpx' : format);
      if (format === 'md') {
        const { markdown, stats } = await hwpxToMarkdown(saved.bytes);
        out.add(markdown, `${stem(file.name)}.md`, 'text/markdown;charset=utf-8');
        say(`글과 표 ${comma(stats.tables)}개를 담았습니다. 아래 링크로 내려받으세요.`, 'ok');
      } else {
        out.add(saved.bytes, `${stem(file.name)}-변환.${format}`, MIME[format]);
        if (saved.intact) say('저장했습니다. 글과 표가 원본과 같은 것을 확인했습니다. 아래 링크로 내려받으세요.', 'ok');
        else say('저장했지만 글이나 표 일부가 원본과 다릅니다. 한글에서 원본과 견주어 확인한 뒤 쓰세요.', 'error');
      }
    } catch (error) { say(`저장하지 못했습니다: ${reason(error)}`, 'error'); }
    finally { for (const each of saveButtons) each.disabled = false; finish(); }
  })());

  return tool;
}
