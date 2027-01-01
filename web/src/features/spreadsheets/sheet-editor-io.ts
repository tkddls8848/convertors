/**
 * 표 편집기(FortuneSheet)와 엑셀 파일 사이를 오간다.
 *
 * 열기: .xlsx 는 ExcelJS 로 읽어 값·수식·글꼴·색·맞춤·테두리·병합·열 너비·행 높이를 옮긴다.
 *       .xls·.ods·.csv 는 SheetJS 로 값과 수식만 옮긴다(이 형식의 서식은 SheetJS 무료판이 읽지 않는다).
 * 저장: ExcelJS 로 .xlsx 를 새로 쓴다 — 편집기에 있는 것만 담긴다. 그림·차트·조건부 서식·
 *       인쇄 설정처럼 편집기가 모르는 것은 빠진다. 양식을 한 칸도 잃으면 안 되는 문서는
 *       "엑셀 편집"(제자리 고치기)을 쓴다.
 */
import type { Cell, CellWithRowAndCol, Sheet } from '@fortune-sheet/core';
import type ExcelJSType from 'exceljs';
import * as XLSX from 'xlsx';

type ExcelJS = typeof ExcelJSType;
let loaded: Promise<ExcelJS> | null = null;
/** ExcelJS 는 무겁다(약 1MB). 파일을 열거나 저장할 때 처음 한 번 받는다. */
export function excel(): Promise<ExcelJS> {
  loaded ??= import('exceljs').then(m => ((m as unknown as { default?: ExcelJS }).default ?? (m as unknown as ExcelJS)));
  return loaded;
}

const PX_PER_CHAR = 7.5; // 엑셀 열 너비(글자 수) ↔ 화면 픽셀
const PX_PER_PT = 4 / 3; // 행 높이(pt) ↔ 픽셀

/** 테두리 굵기·모양: 엑셀 이름 ↔ 편집기 번호. */
const BORDER_STYLES = ['', 'thin', 'hair', 'dotted', 'dashed', 'dashDot', 'dashDotDot', 'double', 'medium', 'mediumDashed', 'mediumDashDot', 'mediumDashDotDot', 'slantDashDot', 'thick'] as const;

const argbToHex = (argb?: string): string | undefined =>
  argb && /^[0-9a-f]{8}$/i.test(argb) ? `#${argb.slice(2).toLowerCase()}` : argb && /^[0-9a-f]{6}$/i.test(argb) ? `#${argb.toLowerCase()}` : undefined;
const hexToArgb = (hex?: string): string | undefined => {
  if (!hex) return undefined;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (m) return `FF${m[1]!.toUpperCase()}`;
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(hex.trim());
  return rgb ? `FF${[rgb[1], rgb[2], rgb[3]].map(n => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()}` : undefined;
};

/** 비어 있는 새 표 하나. */
export function blankSheets(): Sheet[] {
  return [{ name: 'Sheet1', celldata: [], order: 0, status: 1, row: 100, column: 26 }];
}

function shownText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/** ExcelJS 칸 값 → 편집기 칸(값·수식·표시 글자). */
function cellValue(cell: ExcelJSType.Cell): Cell | null {
  const value = cell.value;
  const out: Cell = {};
  if (value === null || value === undefined) return null;
  if (typeof value === 'object' && !(value instanceof Date)) {
    if ('formula' in value || 'sharedFormula' in value) {
      const formula = 'formula' in value && value.formula ? value.formula : cell.formula;
      if (formula) out.f = `=${formula}`;
      const result = (value as { result?: unknown }).result;
      if (result !== undefined && result !== null && typeof result !== 'object') out.v = result as string | number | boolean;
      else if (result instanceof Date) out.v = result.toISOString().slice(0, 10);
    } else if ('richText' in value) {
      out.v = value.richText.map(part => part.text).join('');
    } else if ('text' in value) {
      out.v = String(value.text); // 하이퍼링크
    } else if ('error' in value) {
      out.v = String(value.error);
    }
  } else if (value instanceof Date) {
    out.v = value.toISOString().slice(0, 10);
  } else {
    out.v = value as string | number | boolean;
  }
  if (out.v !== undefined) out.m = cell.text || shownText(out.v);
  if (cell.numFmt && cell.numFmt !== 'General') out.ct = { fa: cell.numFmt, t: typeof out.v === 'number' ? 'n' : 'g' };
  return out;
}

/** ExcelJS 칸 서식 → 편집기 칸 서식. */
function cellStyle(cell: ExcelJSType.Cell, out: Cell): void {
  const font = cell.font ?? {};
  if (font.bold) out.bl = 1;
  if (font.italic) out.it = 1;
  if (font.underline) out.un = 1;
  if (font.strike) out.cl = 1;
  if (font.size) out.fs = font.size;
  if (font.name) out.ff = font.name;
  const color = argbToHex(font.color?.argb);
  if (color) out.fc = color;
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const bg = argbToHex(fill.fgColor?.argb);
    if (bg) out.bg = bg;
  }
  const align = cell.alignment ?? {};
  if (align.horizontal === 'center' || align.horizontal === 'centerContinuous') out.ht = 0;
  else if (align.horizontal === 'left') out.ht = 1;
  else if (align.horizontal === 'right') out.ht = 2;
  if (align.vertical === 'middle') out.vt = 0;
  else if (align.vertical === 'top') out.vt = 1;
  else if (align.vertical === 'bottom') out.vt = 2;
  if (align.wrapText) out.tb = '2';
}

/** .xlsx → 편집기 표들. */
export async function fromXlsx(bytes: Uint8Array): Promise<Sheet[]> {
  const ExcelJS = await excel();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const sheets: Sheet[] = [];
  book.eachSheet((ws, index) => {
    const celldata: CellWithRowAndCol[] = [];
    const borderInfo: unknown[] = [];
    const merge: Record<string, { r: number; c: number; rs: number; cs: number }> = {};
    const columnlen: Record<string, number> = {};
    const rowlen: Record<string, number> = {};
    let rows = 0;
    let cols = 0;
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (row.height) rowlen[rowNumber - 1] = Math.round(row.height * PX_PER_PT);
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const r = rowNumber - 1;
        const c = colNumber - 1;
        if (cell.isMerged && cell.master !== cell) return; // 병합 안쪽 칸은 아래에서 mc 로 채운다
        const v = cellValue(cell) ?? {};
        cellStyle(cell, v);
        const border = cell.border;
        if (border) {
          const side = (s?: Partial<ExcelJSType.Border>) => (s?.style ? { style: Math.max(1, BORDER_STYLES.indexOf(s.style as typeof BORDER_STYLES[number])), color: argbToHex(s.color?.argb) ?? '#000000' } : null);
          const sides = { l: side(border.left), r: side(border.right), t: side(border.top), b: side(border.bottom) };
          if (sides.l || sides.r || sides.t || sides.b) borderInfo.push({ rangeType: 'cell', value: { row_index: r, col_index: c, ...sides } });
        }
        if (Object.keys(v).length) {
          celldata.push({ r, c, v });
          rows = Math.max(rows, r + 1);
          cols = Math.max(cols, c + 1);
        }
      });
    });
    // 병합: "A1:C2" 꼴 범위들. 왼쪽 위 칸에 크기를, 안쪽 칸에 주인 자리를 적는다.
    const merges = (ws.model as unknown as { merges?: string[] }).merges ?? [];
    for (const range of merges) {
      const { s, e } = XLSX.utils.decode_range(range);
      const rs = e.r - s.r + 1;
      const cs = e.c - s.c + 1;
      merge[`${s.r}_${s.c}`] = { r: s.r, c: s.c, rs, cs };
      let master = celldata.find(item => item.r === s.r && item.c === s.c);
      if (!master) { master = { r: s.r, c: s.c, v: {} }; celldata.push(master); }
      master.v = { ...(master.v ?? {}), mc: { r: s.r, c: s.c, rs, cs } };
      for (let r = s.r; r <= e.r; r++) for (let c = s.c; c <= e.c; c++) {
        if (r !== s.r || c !== s.c) celldata.push({ r, c, v: { mc: { r: s.r, c: s.c } } });
      }
      rows = Math.max(rows, e.r + 1);
      cols = Math.max(cols, e.c + 1);
    }
    ws.columns?.forEach((column, i) => { if (column?.width) columnlen[i] = Math.round(column.width * PX_PER_CHAR); });
    sheets.push({
      name: ws.name,
      order: index - 1,
      status: sheets.length === 0 ? 1 : 0,
      celldata,
      row: Math.max(rows + 20, 60),
      column: Math.max(cols + 5, 26),
      config: { merge, borderInfo, columnlen, rowlen },
    });
  });
  if (!sheets.length) throw new Error('시트가 하나도 없는 파일입니다.');
  return sheets;
}

/** .xls·.ods·.csv 등 → 편집기 표들. 값과 수식만 옮긴다. */
export function fromOther(bytes: Uint8Array): Sheet[] {
  const book = XLSX.read(bytes, { cellFormula: true, cellNF: true, cellDates: false, dense: false });
  return book.SheetNames.map((name, index) => {
    const ws = book.Sheets[name]!;
    const celldata: CellWithRowAndCol[] = [];
    const merge: Record<string, { r: number; c: number; rs: number; cs: number }> = {};
    const ref = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
    for (const [address, raw] of Object.entries(ws)) {
      if (address.startsWith('!')) continue;
      const cell = raw as XLSX.CellObject;
      const { r, c } = XLSX.utils.decode_cell(address);
      const v: Cell = {};
      if (cell.v !== undefined && cell.t !== 'z') v.v = cell.t === 'e' ? (cell.w ?? '#VALUE!') : (cell.v as string | number | boolean);
      if (cell.f) v.f = `=${cell.f}`;
      if (cell.w !== undefined) v.m = cell.w;
      if (cell.z && cell.z !== 'General') v.ct = { fa: String(cell.z), t: cell.t === 'n' ? 'n' : 'g' };
      if (Object.keys(v).length) celldata.push({ r, c, v });
    }
    for (const m of ws['!merges'] ?? []) {
      const rs = m.e.r - m.s.r + 1;
      const cs = m.e.c - m.s.c + 1;
      merge[`${m.s.r}_${m.s.c}`] = { r: m.s.r, c: m.s.c, rs, cs };
      const master = celldata.find(item => item.r === m.s.r && item.c === m.s.c);
      if (master) master.v = { ...(master.v ?? {}), mc: { r: m.s.r, c: m.s.c, rs, cs } };
      else celldata.push({ r: m.s.r, c: m.s.c, v: { mc: { r: m.s.r, c: m.s.c, rs, cs } } });
      for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) {
        if (r !== m.s.r || c !== m.s.c) celldata.push({ r, c, v: { mc: { r: m.s.r, c: m.s.c } } });
      }
    }
    const columnlen: Record<string, number> = {};
    (ws['!cols'] ?? []).forEach((col, i) => { if (col?.wpx) columnlen[i] = Math.round(col.wpx); else if (col?.wch) columnlen[i] = Math.round(col.wch * PX_PER_CHAR); });
    return {
      name,
      order: index,
      status: index === 0 ? 1 : 0,
      celldata,
      row: Math.max((ref?.e.r ?? 0) + 21, 60),
      column: Math.max((ref?.e.c ?? 0) + 6, 26),
      config: { merge, columnlen },
    };
  });
}

/** 편집기 표가 들고 있는 칸들. 화면이 쓰는 2차원 data 와 처음 받은 celldata 를 함께 읽는다. */
function cellsOf(sheet: Sheet): CellWithRowAndCol[] {
  if (sheet.data?.length) {
    const cells: CellWithRowAndCol[] = [];
    sheet.data.forEach((row, r) => row?.forEach((v, c) => { if (v) cells.push({ r, c, v }); }));
    return cells;
  }
  return sheet.celldata ?? [];
}

/** 칸 값: 수식이면 수식과 계산값, 아니면 값. 표시 글자만 있는 서식 글(인라인 글자)도 글로 옮긴다. */
function excelValue(v: Cell): ExcelJSType.CellValue {
  const raw = v.v ?? (v.ct?.t === 'inlineStr' && Array.isArray(v.ct.s) ? (v.ct.s as Array<{ v?: string }>).map(s => s.v ?? '').join('') : undefined);
  if (v.f) {
    const formula = v.f.replace(/^=/, '');
    return raw === undefined || raw === '' ? { formula, date1904: false } as ExcelJSType.CellFormulaValue
      : { formula, result: raw as number | string | boolean, date1904: false } as ExcelJSType.CellFormulaValue;
  }
  if (raw === undefined || raw === null || raw === '') return null;
  return raw as string | number | boolean;
}

/** 편집기 표들 → .xlsx 바이트. */
export async function toXlsx(sheets: Sheet[]): Promise<Uint8Array> {
  const ExcelJS = await excel();
  const book = new ExcelJS.Workbook();
  book.calcProperties.fullCalcOnLoad = true; // 엑셀이 열 때 수식을 모두 다시 계산한다
  const ordered = [...sheets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const sheet of ordered) {
    const ws = book.addWorksheet(sheet.name.slice(0, 31) || 'Sheet');
    const config = sheet.config ?? {};
    for (const { r, c, v } of cellsOf(sheet)) {
      if (!v) continue;
      if (v.mc && (v.mc.r !== r || v.mc.c !== c)) continue; // 병합 안쪽 칸
      const cell = ws.getCell(r + 1, c + 1);
      cell.value = excelValue(v);
      const font: Partial<ExcelJSType.Font> = {};
      if (v.bl) font.bold = true;
      if (v.it) font.italic = true;
      if (v.un) font.underline = true;
      if (v.cl) font.strike = true;
      if (v.fs) font.size = Number(v.fs);
      if (typeof v.ff === 'string' && v.ff) font.name = v.ff;
      const fc = hexToArgb(v.fc);
      if (fc) font.color = { argb: fc };
      if (Object.keys(font).length) cell.font = font;
      const bg = hexToArgb(v.bg);
      if (bg) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      const alignment: Partial<ExcelJSType.Alignment> = {};
      if (v.ht === 0) alignment.horizontal = 'center';
      else if (v.ht === 1) alignment.horizontal = 'left';
      else if (v.ht === 2) alignment.horizontal = 'right';
      if (v.vt === 0) alignment.vertical = 'middle';
      else if (v.vt === 1) alignment.vertical = 'top';
      else if (v.vt === 2) alignment.vertical = 'bottom';
      if (v.tb === '2') alignment.wrapText = true;
      if (Object.keys(alignment).length) cell.alignment = alignment;
      if (v.ct?.fa && v.ct.fa !== 'General') cell.numFmt = v.ct.fa;
    }
    for (const m of Object.values(config.merge ?? {})) {
      if (m.rs > 1 || m.cs > 1) ws.mergeCells(m.r + 1, m.c + 1, m.r + m.rs, m.c + m.cs);
    }
    for (const info of (config.borderInfo ?? []) as Array<{ rangeType?: string; value?: Record<string, unknown>; borderType?: string; style?: string | number; color?: string; range?: Array<{ row: number[]; column: number[] }> }>) {
      const side = (s: unknown): Partial<ExcelJSType.Border> | undefined => {
        if (!s || typeof s !== 'object') return undefined;
        const { style, color } = s as { style?: number | string; color?: string };
        const name = BORDER_STYLES[Number(style)] || 'thin';
        return { style: name as ExcelJSType.BorderStyle, color: { argb: hexToArgb(color) ?? 'FF000000' } };
      };
      if (info.rangeType === 'cell' && info.value) {
        const { row_index, col_index, l, r, t, b } = info.value as { row_index: number; col_index: number; l?: unknown; r?: unknown; t?: unknown; b?: unknown };
        const cell = ws.getCell(row_index + 1, col_index + 1);
        const border: Partial<ExcelJSType.Borders> = {};
        const sides = { left: side(l), right: side(r), top: side(t), bottom: side(b) };
        for (const key of ['left', 'right', 'top', 'bottom'] as const) { const value = sides[key]; if (value) border[key] = value; }
        cell.border = border;
      } else if (info.rangeType === 'range' && info.range) {
        // 범위 테두리(도구 막대로 그은 것): 'border-all' 은 모든 칸 네 변, 'border-outside' 는 바깥만 등.
        const line = side({ style: info.style, color: info.color });
        for (const range of info.range) {
          const [r1, r2] = range.row as [number, number];
          const [c1, c2] = range.column as [number, number];
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
            const cell = ws.getCell(r + 1, c + 1);
            const border = { ...(cell.border ?? {}) };
            const type = (info.borderType ?? '').replace(/^border-/, '');
            if (type === 'none') { cell.border = {}; continue; }
            const edge = { left: c === c1, right: c === c2, top: r === r1, bottom: r === r2 };
            const want = {
              left: type === 'all' || (['outside', 'left'].includes(type) && edge.left) || (['inside', 'vertical'].includes(type) && !edge.left),
              right: type === 'all' || (['outside', 'right'].includes(type) && edge.right) || (['inside', 'vertical'].includes(type) && !edge.right),
              top: type === 'all' || (['outside', 'top'].includes(type) && edge.top) || (['inside', 'horizontal'].includes(type) && !edge.top),
              bottom: type === 'all' || (['outside', 'bottom'].includes(type) && edge.bottom) || (['inside', 'horizontal'].includes(type) && !edge.bottom),
            };
            if (line) for (const key of ['left', 'right', 'top', 'bottom'] as const) if (want[key]) border[key] = line;
            cell.border = border;
          }
        }
      }
    }
    for (const [index, width] of Object.entries(config.columnlen ?? {})) ws.getColumn(Number(index) + 1).width = Math.round((Number(width) / PX_PER_CHAR) * 100) / 100;
    for (const [index, height] of Object.entries(config.rowlen ?? {})) ws.getRow(Number(index) + 1).height = Math.round((Number(height) / PX_PER_PT) * 100) / 100;
    if (sheet.frozen?.range) {
      const { row_focus, column_focus } = sheet.frozen.range;
      const type = sheet.frozen.type;
      ws.views = [{ state: 'frozen', xSplit: /column|both/i.test(type) ? column_focus + 1 : 0, ySplit: /row|both/i.test(type) ? row_focus + 1 : 0 }];
    }
  }
  const buffer = await book.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/**
 * 편집기에 넘기기 전에 시트마다 이름표(id)와 수식 목록(calcChain)을 단다. 편집기는 이 목록을
 * 보고 어느 칸이 바뀌면 어느 수식을 다시 셀지 안다 — 없으면 수량을 고쳐도 금액이 그대로다.
 */
export function prepareForEditor(sheets: Sheet[]): Sheet[] {
  return sheets.map((sheet, index) => {
    const id = sheet.id ?? `sheet-${index + 1}`;
    const calcChain = (sheet.celldata ?? []).filter(cell => cell.v?.f).map(cell => ({ r: cell.r, c: cell.c, id }));
    // 처음 고른 칸을 적어 두지 않으면 편집기의 칸 이름 자리에 "A1:NaN" 이 뜬다.
    return { ...sheet, id, calcChain, luckysheet_select_save: [{ row: [0, 0], column: [0, 0] }] };
  });
}
