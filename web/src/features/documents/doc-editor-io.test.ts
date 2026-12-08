import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { docxToHtml, toDocx, type PMNode } from './doc-editor-io';
import { openDocx } from './docx-edit';

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const measure = async () => ({ width: 200, height: 100 });
const text = (t: string, marks: PMNode['marks'] = []): PMNode => ({ type: 'text', text: t, marks });

const sample: PMNode = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [text('물품 공급 계약서')] },
    { type: 'paragraph', content: [text('갑은 '), text('미르상사', [{ type: 'bold' }]), text('에 '), text('빨강', [{ type: 'textStyle', attrs: { color: '#ff0000', fontSize: '16px' } }])] },
    { type: 'bulletList', content: [
      { type: 'listItem', content: [{ type: 'paragraph', content: [text('첫째')] }] },
      { type: 'listItem', content: [{ type: 'paragraph', content: [text('둘째')] }, { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('하위')] }] }] }] },
    ] },
    { type: 'table', content: [
      { type: 'tableRow', content: [
        { type: 'tableHeader', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph', content: [text('품목')] }] },
        { type: 'tableHeader', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph', content: [text('금액')] }] },
      ] },
      { type: 'tableRow', content: [
        { type: 'tableCell', attrs: { colspan: 2, rowspan: 1 }, content: [{ type: 'paragraph', content: [text('합계 5,000원')] }] },
      ] },
    ] },
    { type: 'image', attrs: { src: PNG_1x1 } },
    { type: 'paragraph', content: [text('줄'), { type: 'hardBreak' }, text('바꿈'), text(' 링크', [{ type: 'link', attrs: { href: 'https://example.com' } }])] },
  ],
};

describe('워드처럼 편집 ↔ docx', () => {
  it('편집기 문서를 docx 로 쓰고, 다시 열면 같은 글·제목·목록·표가 나온다', async () => {
    const bytes = await toDocx(sample, measure);
    const xml = strFromU8(unzipSync(bytes)['word/document.xml']!);
    expect(xml).toContain('<w:jc w:val="center"/>');
    expect(xml).toMatch(/<w:b\/>[\s\S]*?미르상사/);
    expect(xml).toMatch(/<w:color w:val="FF0000"\/>[\s\S]*?<w:sz w:val="24"\/>/);
    expect(xml).toContain('<w:gridSpan w:val="2"/>');
    expect(xml).toContain('<w:drawing>');
    expect(Object.keys(unzipSync(bytes)).some(name => name.startsWith('word/media/'))).toBe(true);

    const { html } = await docxToHtml(bytes);
    expect(html).toContain('<h1>물품 공급 계약서</h1>');
    expect(html).toContain('<strong>미르상사</strong>');
    expect(html).toMatch(/<ul><li>첫째<\/li><li>둘째<ol><li>하위<\/li><\/ol><\/li><\/ul>/);
    expect(html).toContain('<td colspan="2"><p>합계 5,000원</p></td>');
    expect(html).toContain('<a href="https://example.com">');

    // 제자리 고치기 도구로도 읽힌다 — 서로 오갈 수 있다.
    const texts = openDocx(bytes).parts[0]!.paragraphs.map(p => p.text);
    expect(texts).toContain('합계 5,000원');
    expect(texts).toContain('줄\n바꿈 링크');
  });

  it('빈 문서도 열리는 docx 가 된다', async () => {
    const bytes = await toDocx({ type: 'doc', content: [] }, measure);
    expect(unzipSync(bytes)['word/document.xml']).toBeDefined();
  });
});
