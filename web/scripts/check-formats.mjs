import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../package.json', import.meta.url));
const browserName = process.env.CHECK_BROWSER ?? 'chromium';
assert.ok(['chromium', 'firefox', 'webkit'].includes(browserName), `지원하지 않는 검사 브라우저입니다: ${browserName}`);
const browserType = require('playwright')[browserName];
const XLSX = require('xlsx');
const { unzipSync, strFromU8 } = require('fflate');
const { PDFDocument } = require('pdf-lib');
const base = process.env.FORMAT_TEST_URL ?? 'http://127.0.0.1:18574';
const browser = await browserType.launch({ headless: true });
try {
  const page = await browser.newPage(); const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base + '/')) external.push(r.url()); });
  await page.goto(`${base}/#converters`);
  /** 도구를 고른다. 갈래는 접혀 있으므로 그 도구가 든 갈래를 먼저 펼친다. */
  const choose = async id => {
    const choice = page.locator(`.conv-choice[data-choice="${id}"]`);
    const group = page.locator('.conv-group', { has: choice }).locator('.conv-group__toggle');
    if (await group.getAttribute('aria-expanded') === 'false') await group.click();
    await choice.click();
  };
  await choose('document');
  await page.locator('#conv-document-file').setInputFiles({ name: '한글.md', mimeType: 'text/markdown', buffer: Buffer.from('# 제목\n\n본문 한글\n\n| 품목 | 수량 |\n| --- | --- |\n| 연필 | 3 |') });
  const download = async () => {
    const link = page.locator('.format-outputs a').last();
    await link.waitFor();
    const pending = page.waitForEvent('download'); await link.click(); await pending;
    return Buffer.from(await link.evaluate(async a => [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())]));
  };
  let hwpx;
  for (const format of ['docx', 'odt', 'fodt', 'txt', 'md', 'html', 'rtf', 'epub', 'fb2', 'hwpx']) {
    await page.locator('.format-target').selectOption(format); await page.locator('.format-run').click();
    await page.waitForFunction(() => document.querySelector('.conv-document .conv-status').dataset.tone === 'ok');
    const bytes = await download(); assert.ok(bytes.length > 10, format);
    if (format === 'docx') assert.match(strFromU8(unzipSync(bytes)['word/document.xml']), /본문 한글/);
    if (format === 'hwpx') { assert.match(strFromU8(unzipSync(bytes)['Contents/section0.xml']), /본문 한글/); hwpx = bytes; }
  }

  // 한글 파일 — 우리가 만든 HWPX 를 .hwp 로 저장하고, 그 .hwp 를 다시 열어 글과 표가 남았는지 본다.
  const hwp = page.locator('.conv-hwp');
  const hwpSave = async format => {
    await hwp.locator(`[data-save="${format}"]`).click();
    const link = hwp.locator('.hwp-outputs a');
    await link.waitFor({ timeout: 30000 });
    assert.equal(await hwp.locator('.conv-status').getAttribute('data-tone'), 'ok', await hwp.locator('.conv-status').innerText());
    return Buffer.from(await link.evaluate(async a => [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())]));
  };
  await choose('hwp');
  await hwp.locator('#hwp-file').setInputFiles({ name: '한글.hwpx', mimeType: 'application/octet-stream', buffer: hwpx });
  await hwp.getByText(/한글\.hwpx 을\(를\) 열었습니다/).waitFor({ timeout: 60000 });
  const binary = await hwpSave('hwp');
  assert.deepEqual([...binary.subarray(0, 4)], [0xd0, 0xcf, 0x11, 0xe0], '.hwp 가 아닙니다.');
  await hwp.locator('#hwp-file').setInputFiles({ name: '다시.hwp', mimeType: 'application/octet-stream', buffer: binary });
  await hwp.getByText(/다시\.hwp 을\(를\) 열었습니다/).waitFor({ timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('.hwp-view img')?.naturalWidth > 0, null, { timeout: 10000 });
  const again = (await hwpSave('md')).toString('utf8');
  assert.match(again, /본문 한글/);
  assert.match(again, /\| 연필 \| 3 \|/);
  await hwp.locator('#hwp-file').setInputFiles({ name: '가짜.hwp', mimeType: 'application/octet-stream', buffer: Buffer.from('not hwp') });
  await hwp.getByText('한글 문서(.hwp·.hwpx)가 아닙니다.', { exact: true }).waitFor();
  await choose('document');
  const pdf = await PDFDocument.create(); pdf.addPage().drawText('Extract this text'); pdf.addPage();
  await page.locator('#conv-document-file').setInputFiles({ name: 'text.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await page.locator('.format-target').selectOption('txt'); await page.locator('.format-run').click();
  await page.waitForFunction(() => document.querySelector('.conv-document .conv-status').dataset.tone === 'ok');
  assert.match((await download()).toString('utf8'), /Extract this text/);
  assert.match(await page.locator('.format-notes').innerText(), /2쪽에는/);
  await choose('spreadsheet');
  const book = XLSX.utils.book_new();
  for (const name of ['한글', 'Sheet2']) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['이름', '값'], ['테스트', 3]]), name);
  await page.locator('#conv-spreadsheet-file').setInputFiles({ name: 'sample.xlsx', mimeType: 'application/octet-stream', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) });
  await page.locator('.format-target').selectOption('csv'); await page.locator('.format-run').click();
  await page.waitForFunction(() => document.querySelector('.conv-spreadsheet .conv-status').dataset.tone === 'ok');
  assert.equal(await page.locator('.format-outputs a').count(), 3);
  assert.match((await download()).toString('utf8'), /테스트,3/);
  const zip = Buffer.from(await page.locator('.format-outputs a').first().evaluate(async a => [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())]));
  assert.equal(Object.keys(unzipSync(zip)).length, 2);
  await page.locator('.format-target').selectOption('ods'); await page.locator('.format-run').click();
  await page.waitForFunction(() => document.querySelector('.conv-spreadsheet .conv-status').dataset.tone === 'ok');
  assert.deepEqual(XLSX.read(await download()).SheetNames, ['한글', 'Sheet2']);
  // New failed input must invalidate an old download.
  await page.locator('#conv-spreadsheet-file').setInputFiles({ name: 'bad.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('bad') });
  assert.equal(await page.locator('.format-outputs a').count(), 0);
  assert.equal(await page.locator('.format-run').isDisabled(), true);
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  console.log('PASS: 10 document exports, HWPX→HWP→reopen→Markdown with table, PDF text/empty-page warning, spreadsheet worker, multiple sheets, real downloads, no external requests.');
} finally { await browser.close(); }
