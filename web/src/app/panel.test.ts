// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { mountConverters } from './panel';

const builders = vi.hoisted(() => ({ first: vi.fn(), second: vi.fn() }));
vi.mock('./tool-registry', () => ({
  GROUPS: [{ title: 'Tools', choices: [
    { id: 'first', title: 'First', summary: 'S1', build: builders.first },
    { id: 'second', title: 'Second', summary: 'S2', build: builders.second },
  ] }],
}));

function tool(title: string) {
  const node = document.createElement('section');
  node.innerHTML = `<h2>${title}</h2><input />`;
  return node;
}
function choose(id: string) {
  document.querySelector<HTMLButtonElement>(`[data-choice="${id}"]`)!.click();
}
beforeEach(() => {
  vi.resetAllMocks();
  history.replaceState(null, '', location.pathname);
  localStorage.clear();
  document.body.replaceChildren();
  mountConverters(document.body);
});

it('shares an in-flight build and preserves the tool state on return', async () => {
  let resolve!: (value: HTMLElement) => void;
  builders.first.mockReturnValue(new Promise<HTMLElement>(done => { resolve = done; }));
  builders.second.mockImplementation(() => tool('Second'));
  choose('first'); choose('first');
  await vi.waitFor(() => expect(builders.first).toHaveBeenCalledTimes(1));
  const first = tool('First');
  first.querySelector('input')!.value = 'retained';
  resolve(first);
  await vi.waitFor(() => expect(document.querySelector('.conv-stage')!.firstChild).toBe(first));
  choose('second');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
  choose('first');
  expect(document.querySelector('.conv-stage input')).toHaveProperty('value', 'retained');
  expect(builders.first).toHaveBeenCalledTimes(1);
});

it('does not let a late build replace the current selection', async () => {
  let resolve!: (value: HTMLElement) => void;
  builders.first.mockReturnValue(new Promise<HTMLElement>(done => { resolve = done; }));
  builders.second.mockImplementation(() => tool('Second'));
  choose('first'); choose('second');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
  resolve(tool('First'));
  await new Promise(done => setTimeout(done, 0));
  expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second');
});

it('allows retry after a failed build', async () => {
  builders.first.mockRejectedValueOnce(new Error('load failed')).mockImplementationOnce(() => tool('First'));
  choose('first');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage')!.textContent).toContain('load failed'));
  choose('first');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('First'));
  expect(builders.first).toHaveBeenCalledTimes(2);
});

it('처음에는 목록이 펼쳐져 있고, 고르면 접히며 토글에 고른 이름이 보인다', async () => {
  const toggle = document.querySelector<HTMLButtonElement>('.conv-choices__toggle')!;
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.getAttribute('aria-controls')).toBe('conv-choice-groups');
  expect(document.getElementById('conv-choice-groups')!.querySelector('[data-choice="first"]')).not.toBeNull();
  expect(toggle.textContent).toBe('도구 고르기');
  builders.first.mockImplementation(() => tool('First'));
  choose('first');
  await vi.waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('false'));
  expect(document.querySelector('.conv-choices')!.hasAttribute('data-collapsed')).toBe(true);
  expect(toggle.textContent).toBe('First · 다른 도구 고르기');
  toggle.click();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(document.querySelector('.conv-choices')!.hasAttribute('data-collapsed')).toBe(false);
});

it('도구 버튼 이름에 한 줄 설명이 남고 title 로도 보인다', () => {
  const button = document.querySelector('[data-choice="first"]')!;
  expect(button.textContent).toContain('S1');
  expect(button.getAttribute('title')).toBe('S1');
});

it('목록과 고른 도구가 한 틀 안에 나란히 있다', () => {
  const layout = document.querySelector('.conv-layout')!;
  expect([...layout.children].map(child => child.className)).toEqual(['conv-choices', 'conv-stage']);
});

it('넓은 화면에서 아래로 내려 둔 채 다른 도구를 고르면 그 도구의 맨 위로 옮긴다', async () => {
  const stage = document.querySelector<HTMLElement>('.conv-stage')!;
  const scroll = vi.fn();
  stage.scrollIntoView = scroll;
  builders.first.mockImplementation(() => tool('First'));
  builders.second.mockImplementation(() => tool('Second'));
  stage.getBoundingClientRect = () => ({ top: 120 } as DOMRect);
  choose('first');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('First'));
  expect(scroll).not.toHaveBeenCalled();            // 이미 보이면 그대로 둔다
  stage.getBoundingClientRect = () => ({ top: -480 } as DOMRect);
  choose('second');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
  expect(scroll).toHaveBeenCalledTimes(1);
});

it('갈래는 처음에 접혀 있고, 제목을 눌러 펼친다', () => {
  const toggle = document.querySelector<HTMLButtonElement>('.conv-group__toggle')!;
  const list = document.getElementById(toggle.getAttribute('aria-controls')!)!;
  expect(toggle.textContent).toContain('Tools');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(list.hidden).toBe(true);
  toggle.click();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(list.hidden).toBe(false);
  toggle.click();
  expect(list.hidden).toBe(true);
});

it('고른 도구가 든 갈래는 펼쳐 둔다 — 지금 어디에 있는지 보이게', async () => {
  builders.first.mockImplementation(() => tool('First'));
  choose('first');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('First'));
  expect(document.querySelector('.conv-group__toggle')!.getAttribute('aria-expanded')).toBe('true');
});

it('아무것도 고르지 않았으면 모든 도구를 설명과 함께 펼쳐 두고, 누르면 그 도구를 연다', async () => {
  const card = document.querySelector<HTMLButtonElement>('.conv-stage [data-start="second"]')!;
  expect(card.textContent).toContain('S2');
  builders.second.mockImplementation(() => tool('Second'));
  card.click();
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
});

it('도구 찾기는 이름·설명으로 거르고, Enter 로 맨 위의 것을 연다', async () => {
  const search = document.querySelector<HTMLInputElement>('#conv-search')!;
  search.value = 's2';
  search.dispatchEvent(new Event('input'));
  expect(document.querySelector<HTMLElement>('[data-choice="first"]')!.hidden).toBe(true);
  expect(document.querySelector<HTMLElement>('[data-choice="second"]')!.hidden).toBe(false);
  builders.second.mockImplementation(() => tool('Second'));
  search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
  search.value = '없는도구';
  search.dispatchEvent(new Event('input'));
  expect(document.querySelector('.conv-search__none')!.textContent).toContain('없는도구');
});

it('고른 도구를 주소(#id)와 최근 목록에 남기고, 주소로 다시 연다', async () => {
  builders.first.mockImplementation(() => tool('First'));
  choose('first');
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('First'));
  expect(location.hash).toBe('#first');
  expect(document.querySelector('[data-recent="first"]')).not.toBeNull();
  document.body.replaceChildren();
  mountConverters(document.body);
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('First'));
});

it('첫 화면의 큰 찾기 칸은 낱말이 더 많이 맞는 도구를 열고, 연 뒤에는 찾던 말을 비운다', async () => {
  const input = document.querySelector<HTMLInputElement>('#conv-home-search')!;
  input.value = 'second s2';
  input.dispatchEvent(new Event('input'));
  expect(document.querySelector<HTMLElement>('[data-start="first"]')!.hidden).toBe(true);
  builders.second.mockImplementation(() => tool('Second'));
  input.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await vi.waitFor(() => expect(document.querySelector('.conv-stage h2')!.textContent).toBe('Second'));
  expect(input.value).toBe('');
  expect(document.querySelector<HTMLElement>('[data-choice="first"]')!.hidden).toBe(false);
  expect(document.querySelector('.converters, body')!.getAttribute('data-view') ?? document.body.dataset['view']).toBe('tool');
});

it('표시(변환기)를 누르면 첫 화면으로 돌아오고 주소의 #도구 를 지운다', async () => {
  builders.first.mockImplementation(() => tool('First'));
  choose('first');
  await vi.waitFor(() => expect(location.hash).toBe('#first'));
  document.querySelector<HTMLButtonElement>('.conv-brand')!.click();
  expect(location.hash).toBe('');
  expect(document.querySelector('.conv-stage [data-start="first"]')).not.toBeNull();
});
