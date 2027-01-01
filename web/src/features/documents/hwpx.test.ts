import { describe, expect, it } from 'vitest';

import { hwpxToMarkdown } from './hwpx';
import { makeZip } from '../../testing/zip-fixture';

const section = (body: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?><hp:sec xmlns:hp="urn:hancom">${body}</hp:sec>`;

const paragraph = (text: string): string => `<hp:p><hp:run><hp:t>${text}</hp:t></hp:run></hp:p>`;

describe('hwpxToMarkdown', () => {
  it('규격서의 ID·글머리표·병합 칸을 잃지 않는다', async () => {
    // gong-go 의 converter/hwpx-table.test.js 에서 옮겨 온 회귀 시험이다. 실제
    // 제안요청서에서 ID 가 잘리고 병합 칸이 한 칸씩 밀리던 두 가지를 잡는다.
    const ids = Array.from(
      { length: 42 },
      (_, index) => `ECR-${['COM', 'HW', 'NW', 'SW'][index % 4]}-${String(index + 1).padStart(2, '0')}`,
    );
    const bullets = Array.from({ length: 179 }, () => '◦ 보존').join('');
    const table =
      '<hp:tbl>' +
      `<hp:tr><hp:tc colSpan="2">${paragraph('세부내용')}</hp:tc></hp:tr>` +
      `<hp:tr><hp:tc>${paragraph('CPU')}</hp:tc><hp:tc>${paragraph('16 core')}</hp:tc></hp:tr>` +
      '</hp:tbl>';
    const zip = await makeZip([
      { name: 'Contents/section0.xml', content: section(paragraph(ids.join(' ') + bullets) + table), deflate: true },
    ]);

    const { markdown, stats } = await hwpxToMarkdown(zip);

    expect(ids.filter((id) => markdown.includes(id))).toHaveLength(42);
    expect(stats.bullets).toBe(179);
    // colSpan="2" 는 두 칸을 같은 값으로 덮는다. 빈칸으로 두면 아래 행과 어긋난다.
    expect(markdown).toMatch(/\| 세부내용 \| 세부내용 \|/);
    expect(markdown).toMatch(/\| CPU \| 16 core \|/);
    expect(stats).toMatchObject({ sections: 1, tables: 1, rows: 2, cells: 3 });
  });

  it('rowSpan 은 아래 행까지 같은 값으로 덮는다', async () => {
    const table =
      '<hp:tbl>' +
      `<hp:tr><hp:tc rowSpan="2">${paragraph('구분')}</hp:tc><hp:tc>${paragraph('1행')}</hp:tc></hp:tr>` +
      `<hp:tr><hp:tc>${paragraph('2행')}</hp:tc></hp:tr>` +
      '</hp:tbl>';
    const zip = await makeZip([{ name: 'Contents/section0.xml', content: section(table) }]);

    const { markdown } = await hwpxToMarkdown(zip);

    expect(markdown).toMatch(/\| 구분 \| 1행 \|/);
    expect(markdown).toMatch(/\| 구분 \| 2행 \|/);
  });

  it('구역은 번호 순서로 잇는다 — section10 은 section2 뒤다', async () => {
    const zip = await makeZip([
      { name: 'Contents/section10.xml', content: section(paragraph('열째')) },
      { name: 'Contents/section2.xml', content: section(paragraph('둘째')) },
    ]);

    const { markdown, stats } = await hwpxToMarkdown(zip);

    expect(stats.sections).toBe(2);
    expect(markdown.indexOf('둘째')).toBeLessThan(markdown.indexOf('열째'));
  });

  it('표 안의 표는 바깥 문단으로 새지 않는다', async () => {
    const inner = `<hp:tbl><hp:tr><hp:tc>${paragraph('안쪽')}</hp:tc></hp:tr></hp:tbl>`;
    const outer = `<hp:tbl><hp:tr><hp:tc>${paragraph('바깥')}${inner}</hp:tc></hp:tr></hp:tbl>`;
    const zip = await makeZip([{ name: 'Contents/section0.xml', content: section(outer) }]);

    const { markdown } = await hwpxToMarkdown(zip);

    // 바깥 칸의 글에 안쪽 표의 글이 섞이면 규격 항목이 뒤엉킨다.
    expect(markdown).toMatch(/\| 바깥 \|/);
    expect(markdown).not.toMatch(/바깥 안쪽/);
  });

  it('문단 안에 든 표를 잃지 않는다 — 한글이 저장하는 실제 모양이다', async () => {
    const cell = (body: string): string => `<hp:tc><hp:subList>${body}</hp:subList></hp:tc>`;
    const inner = `<hp:p><hp:run><hp:tbl id="2"><hp:tr>${cell(paragraph('안쪽'))}</hp:tr></hp:tbl></hp:run></hp:p>`;
    const body = '<hp:p id="0"><hp:run><hp:t>앞글</hp:t></hp:run><hp:run><hp:tbl id="1" rowCnt="2">'
      + `<hp:tr>${cell(paragraph('ID'))}${cell(paragraph('내용'))}</hp:tr>`
      + `<hp:tr>${cell(paragraph('ECR-001'))}${cell(paragraph('서버') + inner)}</hp:tr>`
      + '</hp:tbl></hp:run><hp:run><hp:t>뒷글</hp:t></hp:run></hp:p>';
    const { markdown, stats } = await hwpxToMarkdown(await makeZip([{ name: 'Contents/section0.xml', content: section(body) }]));

    expect(markdown).toMatch(/\| ECR-001 \| 서버 \|/);
    expect(stats).toMatchObject({ tables: 2, cells: 5 });
    const order = ['앞글', 'ECR-001', '안쪽', '뒷글'].map((word) => markdown.indexOf(word));
    expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!))).toBe(true);
  });

  it('내용 뒤의 cellSpan 으로 적힌 병합도 아래 행까지 덮는다', async () => {
    const cell = (text: string, col = 1, row = 1, inner = ''): string =>
      `<hp:tc name=""><hp:subList>${paragraph(text)}${inner}</hp:subList><hp:cellAddr colAddr="0" rowAddr="0"/><hp:cellSpan colSpan="${col}" rowSpan="${row}"/></hp:tc>`;
    const nested = `<hp:p><hp:run><hp:tbl><hp:tr>${cell('안', 3, 1)}</hp:tr></hp:tbl></hp:run></hp:p>`;
    const body = `<hp:p><hp:run><hp:tbl><hp:tr>${cell('구분', 1, 2, nested)}${cell('1행')}</hp:tr><hp:tr>${cell('2행')}</hp:tr></hp:tbl></hp:run></hp:p>`;
    const { markdown } = await hwpxToMarkdown(await makeZip([{ name: 'Contents/section0.xml', content: section(body) }]));
    expect(markdown).toContain('| 구분 | 1행 |');
    expect(markdown).toContain('| 구분 | 2행 |');
  });

  it('글꼴이 갈린 낱말을 띄우지 않고, 그림 설명은 옮기지 않는다', async () => {
    const body = '<hp:p><hp:run><hp:t>요구</hp:t></hp:run><hp:run><hp:t>사항</hp:t><hp:lineBreak/><hp:t>다음</hp:t></hp:run>'
      + '<hp:run><hp:pic><hp:shapeComment>그림입니다.</hp:shapeComment></hp:pic></hp:run></hp:p>';
    const { markdown } = await hwpxToMarkdown(await makeZip([{ name: 'Contents/section0.xml', content: section(body) }]));
    expect(markdown).toContain('요구사항 다음');
    expect(markdown).not.toContain('그림입니다');
  });

  it('HWPX 가 아니면 무엇이 없는지 말한다', async () => {
    const zip = await makeZip([{ name: 'word/document.xml', content: '<w:document/>' }]);
    await expect(hwpxToMarkdown(zip)).rejects.toThrow(/Contents\/sectionN\.xml/);
  });
});
