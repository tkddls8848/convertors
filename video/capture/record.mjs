// 실제 사이트를 실제 Chromium 으로 조작하며 화면을 녹화한다 (시연 영상의 원본 화면).
//
//   npm --prefix web run dev -- --host 127.0.0.1 --port 18574
//   node video/capture/record.mjs
//
// 화면은 CDP 스크린캐스트로 2배 해상도(2880×1620) 프레임을 받아 ffmpeg 로 묶는다 —
// Playwright 녹화보다 글자가 또렷해 영상에서 확대해도 뭉개지지 않는다. 마우스 커서는
// 헤드리스 브라우저가 그리지 않으므로, 실제 마우스 이벤트를 따라가는 커서를 화면에 얹는다.
// 각 장면의 시작 시각은 markers.json 에 적는다(영상 쪽 data-media-start 로 쓴다).
import { createRequire } from 'node:module';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../web/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = process.env.SITE_URL ?? 'http://127.0.0.1:18574/';
const here = new URL('./', import.meta.url);
const frames = fileURLToPath(new URL('./frames/', here));
const assets = fileURLToPath(new URL('../assets/', here));
const fixtures = fileURLToPath(new URL('./fixtures/', here));

const CURSOR = `
(() => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = \`
      #demo-cursor { position: fixed; left: 0; top: 0; width: 34px; height: 34px; z-index: 2147483647; pointer-events: none;
        transform: translate(-200px, -200px); will-change: transform; filter: drop-shadow(0 3px 4px rgba(0,0,0,.45)); }
      #demo-cursor svg { width: 100%; height: 100%; display: block; }
      .demo-ripple { position: fixed; z-index: 2147483646; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%;
        border: 3px solid #8fb0ff; pointer-events: none; animation: demo-ripple .45s ease-out forwards; }
      @keyframes demo-ripple { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.4); opacity: 0 } }\`;
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2.5v17.2l4.6-4.3 2.9 6.6 3.1-1.4-2.9-6.5h6.4z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.documentElement.append(style, cursor);
    addEventListener('mousemove', e => { cursor.style.transform = \`translate(\${e.clientX - 5}px, \${e.clientY - 3}px)\`; }, true);
    addEventListener('mousedown', e => {
      const ring = document.createElement('div');
      ring.className = 'demo-ripple';
      ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
      document.documentElement.append(ring);
      setTimeout(() => ring.remove(), 600);
    }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', install); else install();
})();`;

await rm(frames, { recursive: true, force: true });
await mkdir(frames, { recursive: true });
await mkdir(assets, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2, locale: 'ko-KR' });
await context.addInitScript(CURSOR);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const shots = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  shots.push({ data, t: metadata.timestamp });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});

const markers = {};
const mark = name => { markers[name] = Date.now() / 1000; console.log('·', name); };
const wait = ms => page.waitForTimeout(ms);
let pointer = { x: 720, y: 900 };
/** 사람 손처럼 — 출발점에서 목표까지 부드럽게 옮긴다. */
async function moveTo(target, { dx = 0, dy = 0, steps = 28 } = {}) {
  const box = await target.boundingBox();
  if (!box) throw new Error('보이지 않는 대상');
  const x = box.x + box.width / 2 + dx;
  const y = box.y + box.height / 2 + dy;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    await page.mouse.move(pointer.x + (x - pointer.x) * e, pointer.y + (y - pointer.y) * e);
    await wait(12);
  }
  pointer = { x, y };
}
const clicks = [];
async function click(target, options) { await moveTo(target, options); await wait(120); clicks.push(Date.now() / 1000); await page.mouse.down(); await wait(70); await page.mouse.up(); }
async function enter() { clicks.push(Date.now() / 1000); await page.keyboard.press('Enter'); }
async function type(text, delay = 95) { await page.keyboard.type(text, { delay }); }

await page.goto(base);
await page.waitForSelector('#conv-home-search');
await page.mouse.move(pointer.x, pointer.y);
await wait(400);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 2880, maxHeight: 1620, everyNthFrame: 1 });
await wait(300);

// 1. 첫 화면 — 하려는 일을 친다
mark('home');
await wait(1400);
await click(page.locator('#conv-home-search'));
await wait(250);
mark('type-quote');
await type('견적서 금액');
await wait(500);
await enter();
await page.waitForSelector('#sheet-edit-file', { state: 'attached' });
mark('sheet-open');
await wait(1200);

// 2. 엑셀 편집 — 수량을 고치면 금액·합계가 다시 계산된다
await moveTo(page.locator('.conv-sheet-edit .conv-drop'));
await wait(300);
await page.setInputFiles('#sheet-edit-file', `${fixtures}견적서.xlsx`);
await page.waitForSelector('.sheet-cell[data-address="C4"]');
mark('sheet-loaded');
await wait(900);
// 표가 보이게 내린다
await page.mouse.wheel(0, 330);
await wait(900);
await click(page.locator('.sheet-cell[data-address="C4"]'));
await wait(300);
mark('sheet-type');
await type('50', 160);
await wait(300);
await enter();
mark('sheet-recalc');
await wait(2200);
await click(page.locator('.conv-sheet-edit [data-action="save"]'));
await page.waitForSelector('.sheet-edit-outputs a');
mark('sheet-saved');
await wait(1600);

// 3. Word 편집 — 계약서의 날짜를 찾아 바꾼다
await page.mouse.wheel(0, -3000);
await wait(700);
await click(page.locator('.conv-brand'));
await page.waitForSelector('#conv-home-search');
await wait(700);
await click(page.locator('#conv-home-search'));
await page.locator('#conv-home-search').fill('');
mark('type-contract');
await type('계약서');
await wait(400);
await enter();
await page.waitForSelector('#docx-edit-file', { state: 'attached' });
await wait(900);
await moveTo(page.locator('.conv-docx-edit .conv-drop'));
await page.setInputFiles('#docx-edit-file', `${fixtures}계약서.docx`);
await page.waitForSelector('.docx-para');
mark('docx-loaded');
await wait(1300);
await click(page.locator('#docx-edit-find'));
await type('2025년 1월 2일', 70);
await click(page.locator('#docx-edit-with'));
await type('2026년 12월 11일', 70);
await wait(300);
await click(page.locator('.conv-docx-edit [data-action="replace"]'));
mark('docx-replaced');
await wait(900);
await page.mouse.wheel(0, 300);
await wait(1500);
await page.mouse.wheel(0, -300);
await wait(600);
await click(page.locator('.conv-docx-edit [data-action="save"]'));
await page.waitForSelector('.docx-edit-outputs a');
mark('docx-saved');
await wait(1500);

// 4. 부가세 — 자주 하는 일에서 바로
await page.mouse.wheel(0, -3000);
await wait(700);
await click(page.locator('.conv-brand'));
await page.waitForSelector('[data-quick="vat"]');
await wait(700);
mark('quick');
await click(page.locator('[data-quick="vat"]'));
await page.waitForSelector('#vat-amount');
await wait(700);
await click(page.locator('#vat-amount'));
mark('vat-type');
await type('1700000', 110);
await wait(2400);
mark('end');

await cdp.send('Page.stopScreencast');
await wait(300);
await browser.close();

// 프레임을 실제 걸린 시간대로 이어 붙인다(바뀐 순간에만 프레임이 온다).
const start = shots[0].t;
const list = [];
for (const [i, shot] of shots.entries()) {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  await writeFile(`${frames}${name}`, Buffer.from(shot.data, 'base64'));
  const next = shots[i + 1]?.t ?? shot.t + 0.5;
  list.push(`file '${name}'\nduration ${Math.max(0.001, next - shot.t).toFixed(4)}`);
}
list.push(`file 'f${String(shots.length - 1).padStart(5, '0')}.jpg'`);
await writeFile(`${frames}list.txt`, list.join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${frames}list.txt`,
  '-vf', 'fps=30,scale=2880:1620:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-movflags', '+faststart',
  `${assets}screen.mp4`], { stdio: 'inherit' });
const relative = Object.fromEntries(Object.entries(markers).map(([k, v]) => [k, Math.round((v - start) * 100) / 100]));
relative.clicks = clicks.map(v => Math.round((v - start) * 100) / 100);
await writeFile(new URL('./markers.json', here), JSON.stringify(relative, null, 2));
console.log('frames', shots.length, 'length', (shots.at(-1).t - start).toFixed(1), 's');
console.log(relative);
