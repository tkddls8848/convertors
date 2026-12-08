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
  stage.append(start(choice => void select(choice)));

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
      if (narrow() || stage.getBoundingClientRect().top < 0) {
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
      view.items.push({ choice, button, title: normalize(`${choice.title} ${aliases(choice.title)}`), haystack: normalize(`${choice.title} ${choice.summary} ${group.title} ${aliases(`${choice.title} ${choice.summary} ${group.title}`)}`) });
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
  };
  window.addEventListener('hashchange', fromHash);
  fromHash();

  const layout = document.createElement('div');
  layout.className = 'conv-layout';
  layout.append(chooser, stage);
  root.append(header(), layout, footer());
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

  foot.append(promise, rights);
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
  empty.textContent = '하려는 일을 고르세요. 고른 도구만 여기에 열립니다.';
  wrap.append(empty);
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

/**
 * 페이지 머리말.
 *
 * 예전에는 이 변환기가 여러 도구가 든 화면의 **한 탭**이었다. 제목도 틀도 셸이
 * 갖고 있었고, 여기 있던 `<h1>` 은 탭 안의 작은 제목일 뿐이었다. 이제 이
 * 저장소는 변환기만 한다 — 이 머리말이 곧 페이지의 머리말이라 제목을 페이지
 * 제목으로 세우고, 무엇을 하는 곳인지 한 줄로 먼저 적는다.
 *
 * 약속(파일이 나가지 않는다)을 맨 위에 눈에 띄게 두는 이유는, 그것이 이 도구를
 * 고르는 이유이기 때문이다. 규격서나 견적서를 올리려는 사람이 가장 먼저 묻는 것을
 * 찾아 읽게 만들지 않는다.
 */
function header(): HTMLElement {
  const section = document.createElement('section');
  section.className = 'conv-intro';
  section.innerHTML = `
    <h1>변환기</h1>
    <p class="conv-intro__lede">
      문서·PDF·이미지를 바꾸고, Word·엑셀 문서를 고치고, 사무 계산과 파일 손질까지 한자리에서 합니다.
    </p>
    <p class="conv-intro__promise">
      <strong>고른 파일은 이 컴퓨터를 벗어나지 않습니다.</strong>
      모든 변환이 브라우저 안에서 끝나며, 어디로도 올려 보내지 않습니다.
    </p>
    <details class="conv-intro__more">
      <summary>한글(.hwp) 파일은 어떻게 하나요?</summary>
      <p>
        <code>.hwp</code>(한글 5.0 바이너리)는 ZIP 이 아니라 OLE 복합 문서라 브라우저에서 열지 못합니다.
        한글이 설치된 PC 에서 <code>desktop/hwp-to-hwpx.ps1</code> 로 HWPX 로 바꾼 뒤 올려 주세요.
      </p>
    </details>
  `;
  return section;
}
