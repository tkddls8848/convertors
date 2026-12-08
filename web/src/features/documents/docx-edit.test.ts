import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { diffSplice, findAll, openDocx, planReplace, previewText, saveDocx } from './docx-edit';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function docx(body: string, extra: Record<string, string> = {}, docRels = ''): Uint8Array {
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types/>'),
    '_rels/.rels': strToU8(`<Relationships><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml': strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`),
    'word/_rels/document.xml.rels': strToU8(`<Relationships>${docRels}</Relationships>`),
    'word/styles.xml': strToU8('<w:styles/>'),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, strToU8(v)])),
  });
}
const bodyOf = (bytes: Uint8Array): string => strFromU8(unzipSync(bytes)['word/document.xml']!);
const texts = (bytes: Uint8Array): string[] => openDocx(bytes).parts[0]!.paragraphs.map(p => p.text);

describe('docx 읽기', () => {
  it('문단 글자를 조각을 이어 읽고, 탭·줄바꿈·지운 글자를 구별한다', () => {
    const file = docx(
      '<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>계약</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> 금액 &amp; 조건</w:t></w:r></w:p>'
      + '<w:p><w:r><w:t>이름</w:t><w:tab/><w:t>홍길동</w:t><w:br/><w:t>끝</w:t></w:r><w:del><w:r><w:delText>지움</w:delText></w:r></w:del></w:p>');
    const [first, second] = openDocx(file).parts[0]!.paragraphs;
    expect(first!.text).toBe('계약 금액 & 조건');
    expect(first!.style).toBe('Heading1');
    expect(second!.text).toBe('이름\t홍길동\n끝');
  });

  it('표의 행·칸 자리와 칸 합치기를 기억한다', () => {
    const file = docx('<w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>머리</w:t></w:r></w:p></w:tc></w:tr>'
      + '<w:tr><w:tc><w:p><w:r><w:t>가</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl><w:p><w:r><w:t>뒤</w:t></w:r></w:p>');
    const ps = openDocx(file).parts[0]!.paragraphs;
    expect(ps.map(p => p.table)).toEqual([
      { index: 0, row: 0, cell: 0, span: 2 }, { index: 0, row: 1, cell: 0, span: 1 }, { index: 0, row: 1, cell: 1, span: 1 }, undefined,
    ]);
  });

  it('글상자의 대체본(Fallback)은 두 번 세지 않는다', () => {
    const file = docx('<w:p><w:r><w:t>바깥</w:t></w:r><w:r><mc:AlternateContent><mc:Choice><w:txbxContent><w:p><w:r><w:t>상자</w:t></w:r></w:p></w:txbxContent></mc:Choice>'
      + '<mc:Fallback><w:txbxContent><w:p><w:r><w:t>상자</w:t></w:r></w:p></w:txbxContent></mc:Fallback></mc:AlternateContent></w:r></w:p>');
    expect(texts(file)).toEqual(['바깥', '상자']);
  });

  it('머리글·바닥글도 읽는다', () => {
    const file = docx('<w:p><w:r><w:t>본문</w:t></w:r></w:p>',
      { 'word/header1.xml': `<w:hdr ${W}><w:p><w:r><w:t>머리글</w:t></w:r></w:p></w:hdr>` },
      `<Relationship Id="rId9" Type="${REL}/header" Target="header1.xml"/>`);
    const parts = openDocx(file).parts;
    expect(parts.map(p => [p.path, p.kind, p.paragraphs[0]!.text])).toEqual([['word/document.xml', 'body', '본문'], ['word/header1.xml', 'header', '머리글']]);
  });

  it('docx 가 아니면 알아들을 수 있게 거절한다', () => {
    expect(() => openDocx(new Uint8Array([1, 2, 3]))).toThrow(/docx/);
  });
});

describe('docx 고치기', () => {
  it('바뀐 곳만 그 자리 조각에 넣어 앞뒤 서식을 지킨다', () => {
    const file = docx('<w:p><w:r><w:t xml:space="preserve">금액: </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>1,000</w:t></w:r><w:r><w:t>원</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const id = doc.parts[0]!.paragraphs[0]!.id;
    const saved = saveDocx(doc, [{ id, text: '금액: 25,000원' }]);
    expect(saved.problems).toEqual([]);
    expect(saved.written).toBe(1);
    const xml = bodyOf(saved.bytes);
    expect(xml).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve">25,000</w:t>');
    expect(xml).toContain('<w:t xml:space="preserve">금액: </w:t>');
    expect(texts(saved.bytes)).toEqual(['금액: 25,000원']);
  });

  it('여러 조각에 걸친 범위를 지우고 첫 조각에 새 글을 넣는다', () => {
    const file = docx('<w:p><w:r><w:t>가나</w:t></w:r><w:r><w:t>다라</w:t></w:r><w:r><w:t>마바</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '가X바' }]);
    expect(texts(saved.bytes)).toEqual(['가X바']);
  });

  it('글자 끝에 덧붙이면 앞 조각의 서식을 따른다', () => {
    const file = docx('<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>기울임</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '기울임 더' }]);
    expect(bodyOf(saved.bytes)).toContain('<w:rPr><w:i/></w:rPr><w:t xml:space="preserve">기울임 더</w:t>');
  });

  it('빈 문단(빈 표 칸)에 글자를 넣으면 문단 기호의 서식을 물려준다', () => {
    const file = docx('<w:tbl><w:tr><w:tc><w:p><w:pPr><w:rPr><w:sz w:val="28"/></w:rPr></w:pPr></w:p></w:tc></w:tr></w:tbl>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '채움 <&>' }]);
    expect(saved.problems).toEqual([]);
    expect(bodyOf(saved.bytes)).toContain('<w:r><w:rPr><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">채움 &lt;&amp;&gt;</w:t></w:r></w:p>');
  });

  it('탭을 지우려 하면 고치지 않고 까닭을 남긴다', () => {
    const file = docx('<w:p><w:r><w:t>이름</w:t><w:tab/><w:t>홍길동</w:t></w:r></w:p><w:p><w:r><w:t>다른</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const [a, b] = doc.parts[0]!.paragraphs;
    const saved = saveDocx(doc, [{ id: a!.id, text: '이름홍길동' }, { id: b!.id, text: '다른 문단' }]);
    expect(saved.problems).toEqual([{ id: a!.id, reason: expect.stringMatching(/탭/) }]);
    expect(texts(saved.bytes)).toEqual(['이름\t홍길동', '다른 문단']);
  });

  it('탭 뒤 글자는 고칠 수 있다', () => {
    const file = docx('<w:p><w:r><w:t>이름</w:t><w:tab/><w:t>홍길동</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '이름\t김철수' }]);
    expect(texts(saved.bytes)).toEqual(['이름\t김철수']);
  });

  it('한 문단의 떨어진 두 곳을 고치면 그 사이 조각은 건드리지 않는다', () => {
    const file = docx('<w:p><w:r><w:t>2025년</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> 계약 </w:t></w:r><w:r><w:t>1월</w:t></w:r><w:tab/><w:r><w:t>갑</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '2026년 계약 12월	을' }]);
    expect(saved.problems).toEqual([]);
    const xml = bodyOf(saved.bytes);
    expect(xml).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> 계약 </w:t>');
    expect(texts(saved.bytes)).toEqual(['2026년 계약 12월	을']);
  });

  it('고치지 않은 부분은 그대로 둔다', () => {
    const file = docx('<w:p><w:r><w:t>그대로</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '그대로' }]);
    expect(saved.written).toBe(0);
    const files = unzipSync(saved.bytes);
    expect(strFromU8(files['word/styles.xml']!)).toBe('<w:styles/>');
  });
});

describe('찾아 바꾸기', () => {
  it('diffSplice 는 바뀐 한 곳만 남긴다', () => {
    expect(diffSplice('2026년 1월', '2026년 12월')).toEqual({ from: 7, to: 7, insert: '2' });
    expect(diffSplice('같음', '같음')).toBeNull();
  });

  it('대소문자·낱말 단위 옵션을 따른다', () => {
    expect(findAll('Apple apple pineapple', 'apple', { matchCase: false })).toHaveLength(3);
    expect(findAll('Apple apple pineapple', 'apple', { matchCase: true })).toHaveLength(2);
    expect(findAll('Apple apple pineapple', 'apple', { matchCase: false, wholeWord: true })).toHaveLength(2);
  });

  it('여러 조각에 걸친 낱말도 찾아 바꾸고 서식 경계를 지킨다', () => {
    const file = docx('<w:p><w:r><w:t>(주)가나</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>다 대표 (주)가나다</w:t></w:r></w:p><w:p><w:r><w:t>없음</w:t></w:r></w:p>');
    const doc = openDocx(file);
    const { plan, count } = planReplace(doc, '(주)가나다', '㈜미르누리', { matchCase: true });
    expect(count).toBe(2);
    const p = doc.parts[0]!.paragraphs[0]!;
    expect(previewText(p.text, plan.get(p.id)!)).toBe('㈜미르누리 대표 ㈜미르누리');
    const saved = saveDocx(doc, plan);
    expect(saved.problems).toEqual([]);
    expect(texts(saved.bytes)).toEqual(['㈜미르누리 대표 ㈜미르누리', '없음']);
  });
});

describe('스스로 닫힌 빈 문단', () => {
  it('<w:p/> 에도 글자를 넣는다', () => {
    const file = docx('<w:tbl><w:tr><w:tc><w:p w:rsidR="00AB"/></w:tc></w:tr></w:tbl>');
    const doc = openDocx(file);
    const saved = saveDocx(doc, [{ id: doc.parts[0]!.paragraphs[0]!.id, text: '채움' }]);
    expect(saved.problems).toEqual([]);
    expect(bodyOf(saved.bytes)).toContain('<w:p w:rsidR="00AB"><w:r><w:t xml:space="preserve">채움</w:t></w:r></w:p>');
  });
});
