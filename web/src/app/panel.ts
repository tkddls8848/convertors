/**
 * 변환기 탭.
 *
 * 문서 형식 변환, PDF 편집·꾸미기, 이미지·텍스트 손질, 사무 계산, 파일 도구.
 * **전부 브라우저 안에서 끝난다** — 고른 파일은 이 컴퓨터를 벗어나지 않는다
 * (결정 0018).
 *
 * 스물다섯을 한 화면에 늘어놓지 않는다. 먼저 **무엇을 변환할지 고르게 하고**, 고른
 * 것 하나만 세운다 — 넓은 화면에서는 목록 오른쪽, 좁은 화면에서는 접힌 목록 바로
 * 아래 첫 화면이다. 고른 도구가 목록 밑 화면 밖에 열리면 무엇이 바뀌었는지 보이지
 * 않는다. 이유는 둘이다.
 *
 *   - 쓰는 사람은 한 번에 한 가지를 한다. 나머지 도구의 한도·주의사항까지
 *     읽어 가며 제 자리를 찾을 이유가 없다
 *   - 도구마다 고정된 id(`#conv-pdf-file`, `#pdf-ranges` …)를 쓴다. 한 번에
 *     하나만 붙어 있으면 그 id 가 화면에서 언제나 하나다
 *
 * 고른 도구는 **처음 고를 때 한 번** 만들고 그대로 들고 있는다. 다른 것을
 * 보다 돌아와도 올려 둔 파일과 고쳐 둔 설정이 그대로다 — 떼었다 붙일 뿐
 * 다시 만들지 않기 때문이다.
 *
 * 화면에 "안 되는 것"까지 적는 이유는 이 도구의 신뢰가 거기서 갈리기 때문이다.
 * 한글 문서를 100% 그대로 옮겨 준다고 믿고 규격서를 맡겼다가 표 한 줄이 조용히
 * 빠지면, 그 뒤로는 아무것도 믿을 수 없게 된다.
 */
import './converters.css';

import { reason } from '../shared/errors';
import { GROUPS, type Choice } from './tool-registry';


export function mountConverters(root: HTMLElement): void {
  root.innerHTML = '';

  const stage = document.createElement('div');
  stage.className = 'conv-stage';
  stage.id = 'conv-stage';
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', '고른 도구');
  // 아직 아무것도 고르지 않았을 때는 모든 도구를 설명과 함께 펼쳐 둔다 — 한 번 눌러 바로 연다.
  // 이 목록은 처음 한 번 만들어 들고 있다가, "모든 도구"로 돌아올 때 다시 붙인다.
  const home = start(choice => void select(choice));
  stage.append(home);
  root.dataset['view'] = 'home';

  // 만든 도구는 버리지 않고 들고 있는다. 떼었다 붙여도 안에 든 것이 남는다.
  const built = new Map<string, HTMLElement>();
  const pending = new Map<string, Promise<HTMLElement>>();
  const buttons = new Map<string, HTMLButtonElement>();
  const expanders = new Map<string, () => void>();
  // 코드를 받는 사이에 다른 것을 고르면 늦게 도착한 쪽이 화면을 덮지 않게 한다.
  let wanted = '';

  const chooser = document.createElement('nav');
  chooser.className = 'conv-choices';
  chooser.setAttribute('aria-label', '변환 고르기');
  // 갈래는 고르기의 하위 제목이다. 도구는 별도 영역이라 h2를 유지한다.
  const chooserTitle = document.createElement('h2');
  chooserTitle.className = 'conv-choices__title';
  chooserTitle.textContent = '변환 고르기';
  // 좁은 화면에서는 목록이 길어 도구를 밀어낸다. 고르면 이 단추 한 줄로 접는다.
  // 넓은 화면에서는 목록이 늘 왼쪽에 서고 이 단추는 숨는다(CSS).
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'conv-choices__toggle';
  toggle.setAttribute('aria-controls', 'conv-choice-groups');
  const groups = document.createElement('div');
  groups.className = 'conv-choices__groups';
  groups.id = 'conv-choice-groups';
  const collapse = (collapsed: boolean): void => {
    chooser.toggleAttribute('data-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
  };
  toggle.textContent = '도구 고르기';
  collapse(false);
  toggle.addEventListener('click', () => collapse(chooser.hasAttribute('data-collapsed') === false));
  chooser.append(chooserTitle, toggle, groups);

  // 도구 찾기 — 이름·설명·갈래에서 찾는다. Enter 는 맨 위의 것을 연다.
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'conv-search';
  search.id = 'conv-search';
  search.placeholder = '도구 찾기 (예: 엑셀, pdf)';
  search.setAttribute('aria-label', '도구 찾기');
  search.autocomplete = 'off';
  const none = document.createElement('p');
  none.className = 'conv-search__none';
  none.setAttribute('role', 'status');
  none.hidden = true;
  // 최근에 쓴 도구 — 다시 올 때 갈래를 펼치지 않고 바로 고른다.
  const recent = document.createElement('div');
  recent.className = 'conv-recent';
  recent.setAttribute('role', 'group');
  recent.setAttribute('aria-label', '최근에 쓴 도구');
  groups.append(search, none, recent);
  const groupViews: Array<{ section: HTMLElement; expand: (open: boolean) => void; items: Array<{ choice: Choice; button: HTMLButtonElement; title: string; haystack: string }> }> = [];
  const byId = new Map(GROUPS.flatMap(group => group.choices.map(choice => [choice.id, choice] as const)));

  const select = async (choice: Choice): Promise<void> => {
    wanted = choice.id;
    // 첫 화면에서 도구로 갈 때는 머리가 접혀 화면이 크게 바뀐다. 그때는 맨 위로 곧바로 옮긴다.
    const fromHome = root.dataset['view'] === 'home';
    root.dataset['view'] = 'tool';
    remember(choice.id);
    renderRecent();
    if (location.hash !== `#${choice.id}`) {
      try { history.replaceState(history.state, '', `#${choice.id}`); } catch { /* 주소를 못 바꿔도 도구는 연다 */ }
    }
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === choice.id));
    toggle.textContent = `${choice.title} · 다른 도구 고르기`;
    collapse(true);
    expanders.get(choice.id)?.();
    let tool = built.get(choice.id);
    if (!tool) {
      stage.removeAttribute('aria-labelledby');
      stage.setAttribute('aria-label', '고른 도구');
      stage.replaceChildren(notice(`${choice.title} 여는 중…`));
      try {
        let building = pending.get(choice.id);
        if (!building) {
          building = Promise.resolve().then(() => choice.build());
          pending.set(choice.id, building);
        }
        tool = await building;
      } catch (error) {
        if (wanted === choice.id) stage.replaceChildren(notice(`열지 못했습니다: ${reason(error)}`, true));
        return;
      } finally {
        pending.delete(choice.id);
      }
      built.set(choice.id, tool);
    }
    if (wanted === choice.id) {
      stage.replaceChildren(tool);
      const title = tool.querySelector<HTMLElement>('h2');
      if (title) {
        title.id = `conv-title-${choice.id}`;
        title.tabIndex = -1;
        stage.removeAttribute('aria-label');
        stage.setAttribute('aria-labelledby', title.id);
        // 전체 도구를 낭독하는 live 영역 대신 제목 초점으로 열린 도구를 알린다.
        // 고르던 자리까지 함께 움직이면 키보드 사용자가 위치를 잃는다.
        title.focus({ preventScroll: true });
      }
      // 좁은 화면에서는 접힌 목록 아래로 도구를 끌어올린다. 넓은 화면에서도 목록이 화면에
      // 붙어 따라오므로, 아래로 내려 둔 채 고르면 새 도구의 윗부분이 화면 위로 숨는다 —
      // 그때도 도구의 맨 위로 옮긴다. 붙인 뒤에 해야 옮길 높이가 있다.
      if (fromHome && !narrow()) window.scrollTo?.({ top: 0, behavior: 'auto' });
      else if (narrow() || stage.getBoundingClientRect().top < 0) {
        stage.scrollIntoView?.({ block: 'start', behavior: still() ? 'auto' : 'smooth' });
      }
    }
  };

  // 갈래는 처음에 접어 둔다. 스물여섯을 한꺼번에 펼치면 무엇이 어디 있는지 헷갈린다.
  // 제목을 눌러 펼치고 접으며, 고른 도구가 든 갈래는 펼쳐 둔다.
  for (const [index, group] of GROUPS.entries()) {
    const section = document.createElement('div');
    section.className = 'conv-group';
    const heading = document.createElement('h3');
    heading.className = 'conv-group__title';
    const toggleGroup = document.createElement('button');
    toggleGroup.type = 'button';
    toggleGroup.className = 'conv-group__toggle';
    const label = document.createElement('span');
    label.textContent = group.title;
    const count = document.createElement('span');
    count.className = 'conv-group__count';
    count.textContent = `${group.choices.length}`;
    toggleGroup.append(label, count);
    heading.append(toggleGroup);
    const grid = document.createElement('div');
    grid.className = 'conv-group__choices';
    grid.id = `conv-group-${index}`;
    toggleGroup.setAttribute('aria-controls', grid.id);
    const expand = (open: boolean): void => {
      grid.hidden = !open;
      toggleGroup.setAttribute('aria-expanded', String(open));
    };
    expand(false);
    toggleGroup.addEventListener('click', () => expand(grid.hidden));
    const view = { section, expand, items: [] as Array<{ choice: Choice; button: HTMLButtonElement; title: string; haystack: string }> };
    groupViews.push(view);
    for (const choice of group.choices) expanders.set(choice.id, () => expand(true));
    section.append(heading, grid);

    for (const choice of group.choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'conv-choice';
      button.dataset['choice'] = choice.id;
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-controls', stage.id);
      // 넓은 화면의 목록은 이름만 보인다. 설명은 마우스를 올리면 보이고, 버튼 이름에는 그대로 남는다.
      button.title = choice.summary;

      const title = document.createElement('span');
      title.className = 'conv-choice__title';
      title.textContent = choice.title;
      const summary = document.createElement('span');
      summary.className = 'conv-choice__summary';
      summary.textContent = choice.summary;
      button.append(title, summary);

      button.addEventListener('click', () => void select(choice));
      buttons.set(choice.id, button);
      view.items.push({ choice, button, title: normalize(`${choice.title} ${aliases(choice.title)}`), haystack: normalize(`${choice.title} ${choice.summary} ${group.title} ${QUICK.filter(([id]) => id === choice.id).map(([, label]) => label).join(' ')} ${aliases(`${choice.title} ${choice.summary} ${group.title}`)}`) });
      grid.append(button);
    }
    groups.append(section);
  }

  const filter = (): void => {
    const query = normalize(search.value);
    let total = 0;
    for (const view of groupViews) {
      let hits = 0;
      for (const item of view.items) {
        const match = !query || query.split(' ').every(word => item.haystack.includes(word));
        item.button.hidden = !match;
        if (match) hits++;
      }
      view.section.hidden = hits === 0;
      total += hits;
      // 찾는 중에는 맞는 갈래를 모두 펼친다. 지우면 고른 도구의 갈래만 펼쳐 둔다.
      view.expand(query ? hits > 0 : view.items.some(item => item.choice.id === wanted));
    }
    recent.hidden = Boolean(query) || !recent.childElementCount;
    none.hidden = !query || total > 0;
    none.textContent = none.hidden ? '' : `"${search.value.trim()}" 에 맞는 도구가 없습니다.`;
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      // 이름에 맞는 것을 설명에만 맞는 것보다 앞세운다("워드" → 문서 변환이 아니라 Word 편집).
      const shown = groupViews.flatMap(view => view.items).filter(item => !item.button.hidden);
      const query = normalize(search.value);
      const first = shown.find(item => query.split(' ').every(word => item.title.includes(word))) ?? shown[0];
      if (first) { event.preventDefault(); void select(first.choice); }
    }
    if (event.key === 'Escape' && search.value) { search.value = ''; filter(); }
  });

  const renderRecent = (): void => {
    const ids = recall().filter(id => byId.has(id));
    recent.replaceChildren();
    if (ids.length) {
      const label = document.createElement('span');
      label.className = 'conv-recent__label';
      label.textContent = '최근';
      recent.append(label);
    }
    for (const id of ids) {
      const choice = byId.get(id)!;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'conv-recent__item';
      chip.dataset['recent'] = id;
      chip.textContent = choice.title;
      chip.setAttribute('aria-pressed', String(id === wanted));
      chip.addEventListener('click', () => void select(choice));
      recent.append(chip);
    }
    recent.hidden = !ids.length || Boolean(search.value.trim());
  };
  renderRecent();

  // 주소 끝의 #도구 로 바로 연다 — 즐겨찾기·공유한 링크와 새로 고침 뒤에도 같은 도구가 열린다.
  const fromHash = (): void => {
    const choice = byId.get(decodeURIComponent(location.hash.slice(1)));
    if (choice && choice.id !== wanted) void select(choice);
    else if (!location.hash && wanted) goHome();
  };

  /** 첫 화면으로 — 연 도구는 들고 있으니 다시 고르면 고치던 그대로 열린다. */
  const goHome = (): void => {
    wanted = '';
    root.dataset['view'] = 'home';
    for (const button of buttons.values()) button.setAttribute('aria-pressed', 'false');
    toggle.textContent = '도구 고르기';
    collapse(false);
    stage.removeAttribute('aria-labelledby');
    stage.setAttribute('aria-label', '고른 도구');
    stage.replaceChildren(home);
    renderRecent();
    if (location.hash) {
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* 그대로 둔다 */ }
    }
    window.scrollTo?.({ top: 0, behavior: still() ? 'auto' : 'smooth' });
  };

  /** 찾는 말에 가장 맞는 도구. 이름에 맞는 것을 설명에만 맞는 것보다 앞세운다. */
  const best = (text: string): Choice | null => {
    const query = normalize(text);
    if (!query) return null;
    // 맞는 낱말이 많을수록 앞서고, 같으면 이름에 맞는 쪽이 앞선다. 낱말 하나만 맞아도 후보가 된다 —
    // "견적서 금액"처럼 사람이 쓰는 말은 도구 설명과 꼭 같지 않다.
    let top: { choice: Choice; score: number } | null = null;
    for (const item of groupViews.flatMap(view => view.items)) {
      const words = query.split(' ');
      const score = words.filter(word => item.haystack.includes(word)).length * 10 + words.filter(word => item.title.includes(word)).length;
      if (score > 0 && (!top || score > top.score)) top = { choice: item.choice, score };
    }
    return top?.choice ?? null;
  };

  // 첫 화면의 큰 찾기 칸: 치는 대로 아래 목록을 거르고, Enter 로 가장 맞는 도구를 연다.
  const hero = header({
    query: text => {
      search.value = text;
      filter();
      const query = normalize(text);
      let shown = 0;
      for (const card of home.querySelectorAll<HTMLElement>('[data-start]')) {
        const item = groupViews.flatMap(view => view.items).find(entry => entry.choice.id === card.dataset['start']);
        const match = !query || Boolean(item && query.split(' ').every(word => item.haystack.includes(word)));
        card.hidden = !match;
        if (match) shown++;
      }
      for (const section of home.querySelectorAll<HTMLElement>('.conv-start__group')) {
        section.hidden = !section.querySelector('[data-start]:not([hidden])');
      }
      const empty = home.querySelector<HTMLElement>('.conv-start__none');
      if (empty) {
        empty.hidden = shown > 0;
        empty.textContent = shown ? '' : `"${text.trim()}" 에 맞는 도구가 없습니다. 다른 말로 찾아보세요 — 예: 합치기, 금액, 도장.`;
      }
    },
    open: text => { const choice = best(text); if (choice) void select(choice); return Boolean(choice); },
    pick: id => { const choice = byId.get(id); if (choice) void select(choice); },
    home: goHome,
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();

  const layout = document.createElement('div');
  layout.className = 'conv-layout';
  layout.append(chooser, stage);
  root.append(hero, layout, footer());
}

/** 목록이 왼쪽에 서지 못하고 위에 쌓이는 폭. converters.css 의 분기와 같은 값이다. */
const NARROW = '(max-width: 56rem)';
const narrow = (): boolean => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const still = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 고지 자료가 없는 배포에서 빈 링크를 약속하지 않는다. */
function footer(): HTMLElement {
  const foot = document.createElement('footer');
  foot.className = 'conv-footer';
  const promise = document.createElement('p');
  promise.textContent = '고른 파일은 이 컴퓨터를 벗어나지 않습니다';

  // 상용 비공개 도구다. 소스를 볼 수 있다는 것이 마음대로 써도 된다는 뜻이 아니라는
  // 것을 쓰는 사람이 화면에서 한 번은 보게 한다 — 조건은 저장소의 LICENSE 에 있다.
  // 함께 배포되는 제3자 구성요소는 각자의 라이선스를 따르고, 그 목록이 아래 고지다.
  const rights = document.createElement('p');
  rights.className = 'conv-footer__rights';
  rights.textContent = '© 2026 미르누리. 모든 권리를 보유합니다.';

  const hwp = document.createElement('details');
  hwp.className = 'conv-intro__more';
  hwp.innerHTML = `<summary>한글(.hwp) 파일은 어떻게 하나요?</summary>
    <p><code>.hwp</code>(한글 5.0 바이너리)는 ZIP 이 아니라 OLE 복합 문서라 브라우저에서 열지 못합니다.
    한글이 설치된 PC 에서 <code>desktop/hwp-to-hwpx.ps1</code> 로 HWPX 로 바꾼 뒤 올려 주세요.</p>`;
  foot.append(promise, hwp, rights);
  void (async () => {
    try {
      const index = new URL('licenses/index.json', new URL(import.meta.env.BASE_URL, location.href));
      const response = await fetch(index, { redirect: 'error' });
      if (!response.ok) return;
      const data: unknown = await response.json();
      // 생성기의 요약 정보가 붙은 목록과 단순 배열을 함께 읽는다.
      const entries: unknown = Array.isArray(data) ? data
        : data && typeof data === 'object' && 'components' in data ? data.components : null;
      if (!Array.isArray(entries) || !entries.length) return;
      const rows: Array<{ name: string; version: string; license: string; url: URL }> = [];
      for (const item of entries) {
        if (!item || typeof item !== 'object') return;
        const { name, version, license, file } = item as Record<string, unknown>;
        if (![name, license, file].every(value => typeof value === 'string' && value.trim()) || typeof version !== 'string') return;
        const url = new URL(file as string, index);
        if (url.origin !== location.origin || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return;
        rows.push({ name: name as string, version: version.trim() || '판본 미상', license: license as string, url });
      }
      const details = document.createElement('details');
      details.className = 'conv-licenses';
      const summary = document.createElement('summary');
      summary.textContent = '오픈소스 고지';
      const list = document.createElement('ul');
      for (const row of rows) {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = row.url.href;
        link.textContent = `${row.name} · ${row.version} · ${row.license}`;
        li.append(link);
        list.append(li);
      }
      details.append(summary, list);
      foot.append(details);
    } catch {
      // 목록을 읽지 못해도 파일 변환은 계속 쓸 수 있다. 없는 고지만 감춘다.
    } finally {
      foot.dataset['licensesLoaded'] = 'true';
    }
  })();
  return foot;
}

function notice(text: string, error = false): HTMLElement {
  const line = document.createElement('p');
  line.className = error ? 'conv-status' : 'conv-empty';
  line.setAttribute('role', 'status');
  if (error) line.dataset['tone'] = 'error';
  line.textContent = text;
  return line;
}

/**
 * 아직 아무것도 고르지 않았을 때. 빈 칸만 두면 고장으로 보이고, 접힌 갈래만 있으면 두 번
 * 눌러야 한다. 모든 도구를 한 줄 설명과 함께 펼쳐 한 번에 고르게 한다.
 */
function start(open: (choice: Choice) => void): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'conv-start';
  const empty = document.createElement('p');
  empty.className = 'conv-empty';
  empty.textContent = `모든 도구 ${GROUPS.reduce((n, group) => n + group.choices.length, 0)}가지 — 하나를 고르면 바로 열립니다.`;
  const none = document.createElement('p');
  none.className = 'conv-start__none';
  none.setAttribute('role', 'status');
  none.hidden = true;
  wrap.append(empty, none);
  for (const group of GROUPS) {
    const section = document.createElement('section');
    section.className = 'conv-start__group';
    const title = document.createElement('h3');
    title.className = 'conv-start__title';
    title.textContent = group.title;
    const grid = document.createElement('div');
    grid.className = 'conv-start__grid';
    for (const choice of group.choices) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'conv-start-card';
      card.dataset['start'] = choice.id;
      const name = document.createElement('span');
      name.className = 'conv-start-card__title';
      name.textContent = choice.title;
      const summary = document.createElement('span');
      summary.className = 'conv-start-card__summary';
      summary.textContent = choice.summary;
      card.append(name, summary);
      card.addEventListener('click', () => open(choice));
      grid.append(card);
    }
    section.append(title, grid);
    wrap.append(section);
  }
  return wrap;
}

/** 찾기용 글자: 대소문자·띄어쓰기·가운뎃점을 가리지 않는다. 낱말 사이 띄어쓰기 하나는 남긴다. */
function normalize(text: string): string {
  return text.toLocaleLowerCase('ko-KR').replace(/[·,()→]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** 다른 이름으로 찾아도 걸리게 한다(엑셀 ↔ excel, 워드 ↔ word …). */
const ALIASES: Array<[RegExp, string]> = [
  [/엑셀|excel|xls/i, '엑셀 excel xlsx xls 스프레드시트 시트'],
  [/word|docx/i, '워드 word docx 문서'],
  [/pdf/i, 'pdf 피디에프'],
  [/이미지|사진/, '이미지 사진 그림 image jpg png'],
  [/zip/i, 'zip 압축'],
  [/hwpx|한글/i, '한글 hwp hwpx'],
  [/합치기|병합/, '합치기 병합 merge'],
];
function aliases(text: string): string {
  return ALIASES.filter(([pattern]) => pattern.test(text)).map(([, words]) => words).join(' ');
}

/** 최근에 쓴 도구(앞이 가장 최근). 저장소를 못 쓰는 브라우저에서는 그냥 비어 있다. */
const RECENT_KEY = 'conv-recent';
const RECENT_MAX = 4;
function recall(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, RECENT_MAX) : [];
  } catch { return []; }
}
function remember(id: string): void {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recall().filter(other => other !== id)].slice(0, RECENT_MAX))); } catch { /* 기억하지 못해도 괜찮다 */ }
}

/** 첫 화면의 "자주 하는 일". 사무실에서 가장 자주 받는 부탁 순서다. */
const QUICK: Array<[string, string]> = [
  ['sheet-edit', '견적서 금액 고치기'],
  ['docx-edit', '계약서 글자 고치기'],
  ['pdf', 'PDF 합치기·나누기'],
  ['pdf-sign', 'PDF에 도장 찍기'],
  ['vat', '부가세 계산'],
  ['doc-editor', '새 문서 쓰기'],
];

interface HeaderHooks {
  query: (text: string) => void;
  open: (text: string) => boolean;
  pick: (id: string) => void;
  home: () => void;
}

/**
 * 페이지 머리말 — 위 띠(이름·약속)와 첫 화면의 큰 찾기 칸.
 *
 * "무엇을 하려는가"를 먼저 묻는다. 서른 가지 도구 이름을 읽고 고르게 하지 않고, 하려는 일을
 * 치면 맞는 도구가 열린다. 도구를 열면 큰 칸은 접히고 위 띠만 남는다(CSS: data-view).
 * 약속(파일이 나가지 않는다)은 위 띠에 늘 보이게 둔다 — 이 도구를 고르는 이유다.
 */
function header(hooks: HeaderHooks): HTMLElement {
  const section = document.createElement('header');
  section.className = 'conv-intro';
  section.innerHTML = `
    <div class="conv-topbar">
      <h1 class="conv-brand-title">
        <button type="button" class="conv-brand" data-action="home" aria-label="변환기 첫 화면, 모든 도구 보기">
          <span class="conv-brand__mark" aria-hidden="true"></span>
          <span class="conv-brand__name">변환기</span>
        </button>
      </h1>
      <p class="conv-intro__promise"><strong class="conv-intro__promise-full">고른 파일은 이 컴퓨터를 벗어나지 않습니다.</strong><strong class="conv-intro__promise-short" aria-hidden="true">파일은 기기 밖으로 나가지 않아요</strong>
        <span class="conv-intro__promise-more">모든 일이 브라우저 안에서 끝나며, 어디로도 올려 보내지 않습니다.</span></p>
    </div>
    <div class="conv-hero">
      <p class="conv-hero__title">사무업무에 필요한 모든 것을, 간단하게.</p>
      <p class="conv-intro__lede">견적서 금액 고치기부터 계약서 수정, PDF 정리, 부가세 계산까지. 설치도 가입도 없이 바로 씁니다.</p>
      <form class="conv-hero__search" role="search">
        <input type="search" id="conv-home-search" autocomplete="off" aria-label="할 일 찾기"
          placeholder="무엇을 할까요? 예: 견적서 금액, PDF 합치기, 도장" />
        <button type="submit">열기</button>
      </form>
      <p class="conv-hero__miss" role="status"></p>
      <div class="conv-quick" role="group" aria-label="자주 하는 일">
        ${QUICK.map(([id, label]) => `<button type="button" class="conv-quick__item" data-quick="${id}">${label}</button>`).join('')}
      </div>
    </div>
  `;
  const input = section.querySelector<HTMLInputElement>('#conv-home-search')!;
  const miss = section.querySelector<HTMLElement>('.conv-hero__miss')!;
  input.addEventListener('input', () => { miss.textContent = ''; hooks.query(input.value); });
  input.addEventListener('keydown', event => { if (event.key === 'Escape' && input.value) { input.value = ''; hooks.query(''); } });
  section.querySelector('form')!.addEventListener('submit', event => {
    event.preventDefault();
    if (!input.value.trim()) { input.focus(); return; }
    const opened = hooks.open(input.value);
    miss.textContent = opened ? '' : `"${input.value.trim()}" 에 맞는 도구가 없습니다.`;
    // 연 뒤에는 찾던 말을 비운다 — 남겨 두면 옆 목록이 그 말로 걸러진 채 남아 다른 도구가 안 보인다.
    if (opened) { input.value = ''; hooks.query(''); }
  });
  for (const button of section.querySelectorAll<HTMLButtonElement>('[data-quick]')) {
    button.addEventListener('click', () => { input.value = ''; hooks.query(''); hooks.pick(button.dataset['quick']!); });
  }
  section.querySelector('[data-action="home"]')!.addEventListener('click', () => hooks.home());
  return section;
}
