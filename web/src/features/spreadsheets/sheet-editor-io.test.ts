import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';

import { fromOther, fromXlsx, prepareForEditor, toXlsx } from './sheet-editor-io';

async function sample(): Promise<Uint8Array> {
  const book = new ExcelJS.Workbook();
  const ws = book.addWorksheet('견적');
  ws.getCell('A1').value = '견적서';
  ws.mergeCells('A1:C1');
  ws.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF1F4E79' } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell('A2').value = '수량';
  ws.getCell('B2').value = 3;
  ws.getCell('C2').value = 1500;
  ws.getCell('C2').numFmt = '#,##0';
  ws.getCell('D2').value = { formula: 'B2*C2', result: 4500 } as ExcelJS.CellFormulaValue;
  ws.getCell('D2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
  ws.getCell('D2').border = { bottom: { style: 'double', color: { argb: 'FF000000' } } };
  ws.getColumn(1).width = 20;
  ws.getRow(1).height = 30;
  book.addWorksheet('메모').getCell('A1').value = '두 번째';
  return new Uint8Array(await book.xlsx.writeBuffer() as ArrayBuffer);
}

describe('표 편집기 ↔ xlsx', () => {
  it('xlsx 의 값·수식·서식·병합·너비를 편집기 모양으로 읽는다', async () => {
    const [first, second] = await fromXlsx(await sample());
    expect(first!.name).toBe('견적');
    expect(second!.name).toBe('메모');
    const at = (r: number, c: number) => first!.celldata!.find(cell => cell.r === r && cell.c === c)?.v;
    expect(at(0, 0)).toMatchObject({ v: '견적서', bl: 1, fs: 16, fc: '#1f4e79', ht: 0, vt: 0, mc: { r: 0, c: 0, rs: 1, cs: 3 } });
    expect(at(0, 1)).toEqual({ mc: { r: 0, c: 0 } });
    expect(at(1, 3)).toMatchObject({ f: '=B2*C2', v: 4500, bg: '#fff2cc' });
    expect(at(1, 2)).toMatchObject({ v: 1500, ct: { fa: '#,##0' } });
    expect(first!.config!.merge).toEqual({ '0_0': { r: 0, c: 0, rs: 1, cs: 3 } });
    expect(first!.config!.columnlen!['0']).toBe(150);
    expect(first!.config!.rowlen!['0']).toBe(40);
    expect(first!.config!.borderInfo).toContainEqual({ rangeType: 'cell', value: { row_index: 1, col_index: 3, l: null, r: null, t: null, b: { style: 7, color: '#000000' } } });
  });

  it('편집기 모양을 다시 xlsx 로 쓰면 같은 값·수식·서식이 남는다', async () => {
    const sheets = await fromXlsx(await sample());
    const back = new ExcelJS.Workbook();
    await back.xlsx.load((await toXlsx(sheets)).buffer as ArrayBuffer);
    const ws = back.getWorksheet('견적')!;
    expect(ws.getCell('A1').value).toBe('견적서');
    expect(ws.getCell('A1').font).toMatchObject({ bold: true, size: 16, color: { argb: 'FF1F4E79' } });
    expect(ws.getCell('B1').isMerged).toBe(true);
    expect(ws.getCell('D2').value).toMatchObject({ formula: 'B2*C2', result: 4500 });
    expect(ws.getCell('D2').fill).toMatchObject({ pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } });
    expect(ws.getCell('D2').border.bottom).toMatchObject({ style: 'double' });
    expect(ws.getCell('C2').numFmt).toBe('#,##0');
    expect(ws.getColumn(1).width).toBe(20);
    expect(back.getWorksheet('메모')!.getCell('A1').value).toBe('두 번째');
  });

  it('도구 막대로 그은 범위 테두리도 칸마다 옮긴다', async () => {
    const bytes = await toXlsx([{ name: 'S', celldata: [{ r: 0, c: 0, v: { v: 1 } }], config: {
      borderInfo: [{ rangeType: 'range', borderType: 'border-outside', style: '1', color: '#ff0000', range: [{ row: [0, 1], column: [0, 1] }] }],
    } }]);
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(bytes.buffer as ArrayBuffer);
    const ws = back.getWorksheet('S')!;
    expect(ws.getCell('A1').border).toMatchObject({ left: { style: 'thin', color: { argb: 'FFFF0000' } }, top: { style: 'thin' } });
    expect(ws.getCell('A1').border.right).toBeUndefined();
    expect(ws.getCell('B2').border).toMatchObject({ right: { style: 'thin' }, bottom: { style: 'thin' } });
  });

  it('편집 중인 화면 자료(data)를 처음 자료(celldata)보다 앞세운다', async () => {
    const bytes = await toXlsx([{ name: 'S', celldata: [{ r: 0, c: 0, v: { v: '옛' } }], data: [[{ v: '새' }, null]] }]);
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(bytes.buffer as ArrayBuffer);
    expect(back.getWorksheet('S')!.getCell('A1').value).toBe('새');
  });

  it('csv·xls 는 값과 수식만 옮긴다', () => {
    const ws = XLSX.utils.aoa_to_sheet([['a', 1], ['b', 2]]);
    ws['B3'] = { t: 'n', v: 3, f: 'SUM(B1:B2)' };
    ws['!ref'] = 'A1:B3';
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, ws, 'CSV');
    const [sheet] = fromOther(new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer));
    expect(sheet!.celldata!.find(c => c.r === 2 && c.c === 1)!.v).toMatchObject({ v: 3, f: '=SUM(B1:B2)' });
    expect(sheet!.config!.merge!['0_0']).toEqual({ r: 0, c: 0, rs: 2, cs: 1 });
  });

  it('편집기에 넘길 때 수식 칸 목록(calcChain)을 달아 고친 칸을 따라 다시 계산되게 한다', async () => {
    const [sheet] = prepareForEditor(await fromXlsx(await sample()));
    expect(sheet!.id).toBe('sheet-1');
    expect(sheet!.calcChain).toEqual([{ r: 1, c: 3, id: 'sheet-1' }]);
  });
});
