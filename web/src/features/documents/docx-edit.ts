/**
 * Word(.docx) 글자를 **제자리에서** 고친다.
 *
 * 문서를 HTML 로 옮겼다가 다시 쓰면 글꼴·표·머리글·번호 매기기 같은 양식이 떨어진다.
 * 엑셀 편집(`xlsx-patch.ts`)처럼 압축을 풀어 문단 XML 의 글자(`<w:t>`)만 바꾸고 다시 묶는다.
 * 고치지 않은 문단과 다른 부분(스타일·그림·번호·설정)은 한 바이트도 바뀌지 않는다.
 *
 * 한 문단의 글자는 여러 조각(run)에 나뉘어 있고 조각마다 서식이 다르다("금액: **1,000**원").
 * 바뀐 곳만 골라 그 자리의 조각에 넣는다 — 앞뒤로 같은 글자는 건드리지 않으므로 굵게 쓴
 * 숫자만 바꾸면 굵은 서식이 그대로 남는다. 탭·줄바꿈은 글자가 아니라 지우거나 넣지 못한다.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export type PartKind = 'body' | 'header' | 'footer';

/** 문단 안의 글자 조각. `fixed` 는 탭·줄바꿈처럼 글자로 고칠 수 없는 것이다. */
interface Segment {
  text: string;
  /** XML 에서 이 조각 요소(`<w:t …>…</w:t>`)가 차지하는 자리. 탭·줄바꿈은 쓰지 않는다. */
  start: number;
  end: number;
  fixed: boolean;
}

export interface Paragraph {
  /** 문서 안에서 이 문단을 가리키는 이름(`부분경로#번호`). 화면·편집 요청이 쓴다. */
  id: string;
  part: string;
  kind: PartKind;
  text: string;
  /** 문단 스타일 이름(`Heading1` 등). 화면에서 제목을 굵게 보이는 데만 쓴다. */
  style: string;
  /** 표 안이면 그 표 번호와 행·칸 자리. 본문 바로 아래 표만 센다(표 속 표는 그 칸의 문단). */
  table?: { index: number; row: number; cell: number; span: number };
  segments: Segment[];
  /** 글자 조각이 없는 빈 문단에 글자를 넣을 자리(`</w:p>` 앞)와 문단 기호 서식. */
  close: number;
  markProps: string;
  /** 스스로 닫힌 빈 문단(`<w:p …/>`)의 자리. 글자를 넣으면 이 요소를 열린 꼴로 바꿔 쓴다. */
  bare?: { start: number; end: number; tag: string };
}

export interface DocxPart { path: string; kind: PartKind; xml: string; paragraphs: Paragraph[] }
export interface DocxDocument { files: Record<string, Uint8Array>; parts: DocxPart[] }
export interface DocxProblem { id: string; reason: string }

const unescapeXml = (text: string): string =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&');
const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 패키지 안 관계 파일에서 대상 경로를 모은다. `base` 는 관계를 가진 부분이 든 폴더다. */
function relations(files: Record<string, Uint8Array>, relsPath: string, base: string): Array<{ type: string; target: string }> {
  const data = files[relsPath];
  if (!data) return [];
  const found: Array<{ type: string; target: string }> = [];
  for (const m of strFromU8(data).matchAll(/<Relationship\b[^>]*>/g)) {
    const type = /\bType="([^"]+)"/.exec(m[0])?.[1] ?? '';
    const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (!target || /\bTargetMode="External"/.test(m[0])) continue;
    found.push({ type, target: target.startsWith('/') ? target.slice(1) : normalize(base + target) });
  }
  return found;
}

function normalize(path: string): string {
  const out: string[] = [];
  for (const piece of path.split('/')) {
    if (piece === '..') out.pop();
    else if (piece && piece !== '.') out.push(piece);
  }
  return out.join('/');
}

/** 이름표의 이름(`w:p`). 여는·닫는·스스로 닫는 표시를 함께 돌려준다. */
function tagOf(tag: string): { name: string; closing: boolean; selfClosing: boolean } {
  const m = /^<(\/?)([^\s/>]+)/.exec(tag);
  return { name: m?.[2] ?? '', closing: m?.[1] === '/', selfClosing: tag.endsWith('/>') };
}

/** 한 부분(XML)의 문단을 모두 읽는다. 글상자 속 문단처럼 문단 안의 문단도 따로 센다. */
export function readParagraphs(xml: string, part: string, kind: PartKind): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const open: Paragraph[] = [];
  let fallback = 0; // <mc:Fallback> 안: 같은 글상자가 두 번 들어 있다. 앞의 것(Choice)만 고친다.
  let tabStops = 0; // <w:tabs> 안의 <w:tab/> 은 탭 위치 설정이지 글자가 아니다.
  let deleted = 0; // <w:del> 안: 지운 것으로 표시된 글자. 화면에 없으니 고치지 않는다.
  let pPr = 0;
  let tableDepth = 0;
  let tableIndex = -1;
  let row = -1;
  let cell = -1;
  let span = 1;
  const tag = /<[^>]+>/g;
  for (let m = tag.exec(xml); m; m = tag.exec(xml)) {
    const { name, closing, selfClosing } = tagOf(m[0]);
    if (name.startsWith('?') || name.startsWith('!')) continue;
    if (name === 'mc:Fallback') { if (!selfClosing) fallback += closing ? -1 : 1; continue; }
    if (fallback > 0) continue;
    if (name === 'w:tabs') { if (!selfClosing) tabStops += closing ? -1 : 1; continue; }
    if (name === 'w:del') { if (!selfClosing) deleted += closing ? -1 : 1; continue; }
    if (name === 'w:pPr') { if (!selfClosing) pPr += closing ? -1 : 1; continue; }
    if (name === 'w:tbl') {
      if (closing) tableDepth--;
      else if (!selfClosing && ++tableDepth === 1) { tableIndex++; row = -1; }
      continue;
    }
    if (tableDepth === 1 && name === 'w:tr' && !closing) { row++; cell = -1; continue; }
    if (tableDepth === 1 && name === 'w:tc' && !closing) { cell++; span = 1; continue; }
    if (tableDepth === 1 && name === 'w:gridSpan') { span = Number(/w:val="(\d+)"/.exec(m[0])?.[1] ?? 1) || 1; continue; }

    const current = open[open.length - 1];
    if (name === 'w:p') {
      if (selfClosing) {
        // 비어 있는 <w:p/>: 글자를 넣으면 요소째 열린 꼴로 바꿔 쓴다.
        const p = newParagraph(paragraphs.length, part, kind, tableDepth ? { index: tableIndex, row, cell, span } : undefined, -1);
        p.bare = { start: m.index, end: m.index + m[0].length, tag: m[0] };
        paragraphs.push(p);
      } else if (!closing) {
        const p = newParagraph(paragraphs.length, part, kind, tableDepth ? { index: tableIndex, row, cell, span } : undefined, -1);
        paragraphs.push(p);
        open.push(p);
      } else if (current) {
        current.close = m.index;
        current.text = current.segments.map(s => s.text).join('');
        open.pop();
      }
      continue;
    }
    if (!current) continue;
    if (pPr > 0) {
      if (name === 'w:pStyle') current.style = /w:val="([^"]*)"/.exec(m[0])?.[1] ?? '';
      if (name === 'w:rPr' && !closing) {
        const end = selfClosing ? m.index + m[0].length : xml.indexOf('</w:rPr>', m.index) + '</w:rPr>'.length;
        current.markProps = xml.slice(m.index, end).replace(/<w:(ins|del|moveFrom|moveTo)\b[^>]*\/>/g, '');
      }
      continue;
    }
    if (deleted > 0) continue;
    if (name === 'w:t' && !closing) {
      if (selfClosing) { current.segments.push({ text: '', start: m.index, end: m.index + m[0].length, fixed: false }); continue; }
      const closeAt = xml.indexOf('</w:t>', m.index);
      if (closeAt < 0) break;
      const end = closeAt + '</w:t>'.length;
      current.segments.push({ text: unescapeXml(xml.slice(m.index + m[0].length, closeAt)), start: m.index, end, fixed: false });
      tag.lastIndex = end;
      continue;
    }
    if (tabStops === 0 && (name === 'w:tab' || name === 'w:ptab') && !closing) {
      current.segments.push({ text: '\t', start: m.index, end: m.index, fixed: true });
      continue;
    }
    if ((name === 'w:br' || name === 'w:cr') && !closing) {
      current.segments.push({ text: '\n', start: m.index, end: m.index, fixed: true });
    }
  }
  return paragraphs;
}

function newParagraph(n: number, part: string, kind: PartKind, table: Paragraph['table'], close: number): Paragraph {
  return { id: `${part}#${n}`, part, kind, text: '', style: '', segments: [], close, markProps: '', ...(table ? { table: { ...table } } : {}) };
}

/** .docx 를 연다. 본문·머리글·바닥글의 문단을 읽는다. */
export function openDocx(bytes: Uint8Array): DocxDocument {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw new Error('docx 파일이 아니거나 깨졌습니다. 옛 .doc 은 Word 에서 .docx 로 저장한 뒤 올려 주세요.'); }
  const main = relations(files, '_rels/.rels', '').find(r => r.type.endsWith('/officeDocument'))?.target ?? 'word/document.xml';
  if (!files[main]) throw new Error('docx 안에서 본문을 찾지 못했습니다.');
  const folder = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : '';
  const relsPath = `${folder}_rels/${main.slice(folder.length)}.rels`;
  const entries: Array<{ path: string; kind: PartKind }> = [{ path: main, kind: 'body' }];
  for (const rel of relations(files, relsPath, folder)) {
    const kind: PartKind | null = rel.type.endsWith('/header') ? 'header' : rel.type.endsWith('/footer') ? 'footer' : null;
    if (kind && files[rel.target] && !entries.some(e => e.path === rel.target)) entries.push({ path: rel.target, kind });
  }
  const parts = entries.map(({ path, kind }) => {
    const xml = strFromU8(files[path]!);
    return { path, kind, xml, paragraphs: readParagraphs(xml, path, kind) };
  });
  return { files, parts };
}

/** 문단 안 [from, to) 를 `insert` 로 바꾸는 한 번의 고침. */
export interface Splice { from: number; to: number; insert: string }

/** 옛 글과 새 글에서 앞뒤로 같은 부분을 빼고 바뀐 한 곳만 남긴다. */
export function diffSplice(before: string, after: string): Splice | null {
  if (before === after) return null;
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head
    && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return { from: head, to: before.length - tail, insert: after.slice(head, after.length - tail) };
}

/**
 * 옛 글과 새 글의 바뀐 곳들. 한 문단에서 두 군데를 고치면 두 곳만 바꾼다 — 그 사이의
 * 굵은 글씨·탭은 건드리지 않는다. 앞뒤 같은 부분을 떼고 남은 가운데를 글자 단위 최장 공통
 * 부분열로 맞춘다. 가운데가 너무 길면(셈이 무거우면) 한 곳으로 묶는다.
 */
export function diffSplices(before: string, after: string): Splice[] {
  const whole = diffSplice(before, after);
  if (!whole) return [];
  const a = before.slice(whole.from, whole.to);
  const b = whole.insert;
  const n = a.length;
  const m = b.length;
  if (!n || !m || n * m > 2_000_000) return [whole];
  // lcs[i][j] = a[i..], b[j..] 의 최장 공통 부분열 길이
  const width = m + 1;
  const lcs = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    lcs[i * width + j] = a[i] === b[j] ? lcs[(i + 1) * width + j + 1]! + 1 : Math.max(lcs[(i + 1) * width + j]!, lcs[i * width + j + 1]!);
  }
  const splices: Splice[] = [];
  let open: Splice | null = null;
  let i = 0;
  let j = 0;
  const flush = (): void => { if (open) { splices.push(open); open = null; } };
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { flush(); i++; j++; continue; }
    open ??= { from: whole.from + i, to: whole.from + i, insert: '' };
    if (j < m && (i >= n || lcs[i * width + j + 1]! >= lcs[(i + 1) * width + j]!)) { open.insert += b[j]; j++; }
    else { i++; open.to = whole.from + i; }
  }
  flush();
  // 우연히 맞은 한 글자로 고침이 잘게 쪼개지지 않게, 한 글자 사이의 고침은 하나로 묶는다(탭·줄바꿈은 빼고).
  const merged: Splice[] = [];
  for (const s of splices) {
    const last = merged[merged.length - 1];
    const gap = last ? before.slice(last.to, s.from) : '';
    if (last && gap.length <= 1 && !/[\t\n]/.test(gap)) { last.insert += gap + s.insert; last.to = s.to; }
    else merged.push({ ...s });
  }
  return merged;
}

/**
 * 문단 하나에 여러 고침을 적용한 새 조각 글자들. 고칠 수 없으면 까닭을 돌려준다.
 * 고침은 겹치지 않아야 한다. 뒤에서부터 적용해 앞쪽 자리가 밀리지 않게 한다.
 */
function applySplices(paragraph: Paragraph, splices: Splice[]): string[] | { reason: string } {
  const texts = paragraph.segments.map(s => s.text);
  const starts: number[] = [];
  let at = 0;
  for (const s of paragraph.segments) { starts.push(at); at += s.text.length; }
  const sorted = [...splices].sort((a, b) => b.from - a.from);
  for (const { from, to, insert } of sorted) {
    // 지우는 범위에 탭·줄바꿈이 걸리면 그 서식 기호를 지워야 한다 — 하지 않는다.
    for (let i = 0; i < texts.length; i++) {
      const segStart = starts[i]!;
      const segEnd = segStart + paragraph.segments[i]!.text.length;
      if (paragraph.segments[i]!.fixed && from < segEnd && to > segStart) return { reason: '탭·줄바꿈은 지우거나 바꿀 수 없습니다. 그 앞뒤 글자만 고쳐 주세요.' };
    }
    // 새 글자를 넣을 조각: 바꾸는 범위의 첫 글자가 든 조각, 넣기만 하면 바로 앞 조각(없으면 뒤 조각).
    let target = -1;
    for (let i = 0; i < texts.length; i++) {
      const seg = paragraph.segments[i]!;
      if (seg.fixed) continue;
      const segStart = starts[i]!;
      const segEnd = segStart + seg.text.length;
      if (from < to ? from >= segStart && from < segEnd : from > segStart && from <= segEnd) { target = i; break; }
    }
    if (target < 0 && from === to) {
      for (let i = 0; i < texts.length; i++) {
        const seg = paragraph.segments[i]!;
        if (!seg.fixed && starts[i] === from) { target = i; break; }
      }
    }
    if (target < 0) {
      if (paragraph.segments.length === 0 && from === 0) return [insert]; // 빈 문단: 새 조각 하나
      return { reason: '이 자리에는 글자를 넣을 수 없습니다(탭·줄바꿈 바로 옆). 앞이나 뒤 글자에 붙여 고쳐 주세요.' };
    }
    // 바꾸는 범위에 걸친 조각마다 해당 글자를 덜어 내고, 첫 조각에 새 글자를 넣는다.
    for (let i = 0; i < texts.length; i++) {
      const seg = paragraph.segments[i]!;
      if (seg.fixed) continue;
      const segStart = starts[i]!;
      const segEnd = segStart + seg.text.length;
      const cutFrom = Math.max(from, segStart) - segStart;
      const cutTo = Math.min(to, segEnd) - segStart;
      const original = texts[i]!;
      if (i === target) texts[i] = original.slice(0, cutFrom) + insert + original.slice(Math.max(cutTo, cutFrom));
      else if (cutTo > cutFrom) texts[i] = original.slice(0, cutFrom) + original.slice(cutTo);
    }
  }
  return texts;
}

/** 고친 조각을 XML 에 써 넣는다. 자리는 뒤에서부터 바꿔 앞쪽 위치가 그대로이게 한다. */
function writeParagraph(paragraph: Paragraph, texts: string[], edits: Array<{ start: number; end: number; text: string }>): void {
  if (paragraph.segments.length === 0) {
    if (!texts[0]) return;
    if (paragraph.bare) {
      const { start, end, tag } = paragraph.bare;
      edits.push({ start, end, text: `${tag.replace(/\s*\/>$/, '>')}<w:r><w:t xml:space="preserve">${escapeXml(texts[0])}</w:t></w:r></w:p>` });
      return;
    }
    // 빈 문단은 문단 기호의 서식(<w:pPr><w:rPr>)을 새 조각에 물려준다 — Word 에서 그 자리에 칠 때와 같다.
    edits.push({ start: paragraph.close, end: paragraph.close, text: `<w:r>${paragraph.markProps}<w:t xml:space="preserve">${escapeXml(texts[0])}</w:t></w:r>` });
    return;
  }
  paragraph.segments.forEach((seg, i) => {
    if (seg.fixed || texts[i] === seg.text) return;
    edits.push({ start: seg.start, end: seg.end, text: `<w:t xml:space="preserve">${escapeXml(texts[i]!)}</w:t>` });
  });
}

export interface ParagraphEdit { id: string; text: string }

/** 문단 고침 목록을 적용한 새 docx. 고치지 못한 문단은 까닭과 함께 돌려준다. */
export function saveDocx(doc: DocxDocument, requests: ParagraphEdit[] | Map<string, Splice[]>): { bytes: Uint8Array; problems: DocxProblem[]; written: number } {
  const byId = new Map(doc.parts.flatMap(part => part.paragraphs.map(p => [p.id, p] as const)));
  const plan = new Map<string, Splice[]>();
  if (requests instanceof Map) for (const [id, splices] of requests) plan.set(id, splices);
  else for (const { id, text } of requests) {
    const p = byId.get(id);
    if (!p) { plan.set(id, []); continue; }
    const splices = diffSplices(p.text, text);
    if (splices.length) plan.set(id, splices);
  }
  const problems: DocxProblem[] = [];
  const out: Zippable = {};
  let written = 0;
  const changed = new Map<string, string>();
  for (const part of doc.parts) {
    const edits: Array<{ start: number; end: number; text: string }> = [];
    for (const paragraph of part.paragraphs) {
      const splices = plan.get(paragraph.id);
      if (!splices?.length) continue;
      if (paragraph.close < 0 && !paragraph.bare) { problems.push({ id: paragraph.id, reason: '글자를 넣을 수 없는 빈 문단입니다.' }); continue; }
      const texts = applySplices(paragraph, splices);
      if (!Array.isArray(texts)) { problems.push({ id: paragraph.id, reason: texts.reason }); continue; }
      writeParagraph(paragraph, texts, edits);
      written++;
    }
    if (!edits.length) continue;
    let xml = part.xml;
    for (const edit of edits.sort((a, b) => b.start - a.start)) xml = xml.slice(0, edit.start) + edit.text + xml.slice(edit.end);
    changed.set(part.path, xml);
  }
  for (const id of plan.keys()) if (!byId.has(id)) problems.push({ id, reason: '그 문단을 찾지 못했습니다.' });
  if (!changed.size) return { bytes: zipSync(doc.files, { level: 6 }), problems, written: 0 };
  for (const [name, data] of Object.entries(doc.files)) out[name] = changed.has(name) ? strToU8(changed.get(name)!) : data;
  return { bytes: zipSync(out, { level: 6 }), problems, written };
}

export interface ReplaceOptions { matchCase: boolean; wholeWord?: boolean }

/** 찾을 글자의 자리들. 겹치지 않게 앞에서부터 찾는다. */
export function findAll(text: string, needle: string, options: ReplaceOptions): Array<{ from: number; to: number }> {
  if (!needle) return [];
  const hay = options.matchCase ? text : text.toLocaleLowerCase('ko-KR');
  const want = options.matchCase ? needle : needle.toLocaleLowerCase('ko-KR');
  // 소문자로 바꿔 길이가 달라지는 글자(드묾)가 있으면 자리가 어긋난다 — 그때는 대소문자를 가린다.
  const safe = hay.length === text.length && want.length === needle.length;
  const h = safe ? hay : text;
  const w = safe ? want : needle;
  const found: Array<{ from: number; to: number }> = [];
  const word = /[\p{L}\p{N}_]/u;
  for (let at = h.indexOf(w); at >= 0; at = h.indexOf(w, at + Math.max(w.length, 1))) {
    if (options.wholeWord && (word.test(text[at - 1] ?? '') || word.test(text[at + w.length] ?? ''))) continue;
    found.push({ from: at, to: at + w.length });
  }
  return found;
}

/** 문서 전체에서 찾아 바꿀 계획. 문단마다 고침 목록과 찾은 수를 낸다. */
export function planReplace(doc: DocxDocument, needle: string, replacement: string, options: ReplaceOptions): { plan: Map<string, Splice[]>; count: number } {
  const plan = new Map<string, Splice[]>();
  let count = 0;
  for (const part of doc.parts) for (const p of part.paragraphs) {
    const hits = findAll(p.text, needle, options);
    if (!hits.length) continue;
    plan.set(p.id, hits.map(hit => ({ ...hit, insert: replacement })));
    count += hits.length;
  }
  return { plan, count };
}

/** 계획을 적용한 문단 글자(화면 미리보기용). */
export function previewText(text: string, splices: Splice[]): string {
  let out = text;
  for (const s of [...splices].sort((a, b) => b.from - a.from)) out = out.slice(0, s.from) + s.insert + out.slice(s.to);
  return out;
}
