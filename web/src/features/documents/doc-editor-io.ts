/**
 * 워드처럼 편집 — 문서 편집기(TipTap)와 .docx 사이를 오간다.
 *
 * 열기: mammoth(BSD-2)가 .docx 를 HTML 로 옮긴다. 제목·굵게·기울임·밑줄·목록·표·그림·링크는
 *       남고, 글꼴·색·정렬·쪽 설정·머리글은 빠진다(mammoth 는 "뜻"만 옮긴다).
 * 저장: 편집기 문서(ProseMirror JSON)를 docx(MIT)로 새 .docx 를 쓴다. 편집기에서 준 글꼴 크기·
 *       색·정렬은 담긴다.
 * 그래서 이 도구는 **새로 쓰거나 내용을 크게 고치는** 문서용이다. 양식을 한 줄도 바꾸면 안 되는
 * 문서는 "Word 편집"(제자리 고치기)을 쓴다.
 */
import type * as Docx from 'docx';

export interface PMMark { type: string; attrs?: Record<string, unknown> }
export interface PMNode { type: string; attrs?: Record<string, unknown>; content?: PMNode[]; text?: string; marks?: PMMark[] }

/** .docx → 편집기에 넣을 HTML. 경고(빠진 것)를 함께 돌려준다. */
export async function docxToHtml(bytes: Uint8Array): Promise<{ html: string; warnings: string[] }> {
  const mammoth = (await import('mammoth')).default as typeof import('mammoth');
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  // 브라우저판은 arrayBuffer 를, Node 판(시험)은 buffer 를 읽는다.
  const NodeBuffer = (globalThis as { Buffer?: { from(data: ArrayBuffer): unknown } }).Buffer;
  const input = (NodeBuffer ? { buffer: NodeBuffer.from(buffer) } : { arrayBuffer: buffer }) as { arrayBuffer: ArrayBuffer };
  const result = await mammoth.convertToHtml(input, {
    styleMap: ['u => u', 'strike => s', "p[style-name='Title'] => h1:fresh", "p[style-name='제목'] => h1:fresh"],
  });
  const warnings = [...new Set(result.messages.filter(m => m.type === 'warning').map(m => m.message))];
  return { html: result.value, warnings };
}

const HALF_POINTS_PER_PX = 1.5; // 16px = 12pt = 24 반 포인트
const TWIPS_PER_PX = 15;

/** "16px"·"12pt" → docx 의 반 포인트. */
function fontSize(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const m = /^([\d.]+)\s*(px|pt)?$/.exec(value.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  return Math.round(m[2] === 'pt' ? n * 2 : n * HALF_POINTS_PER_PX);
}

/** "#ff0000"·"rgb(255, 0, 0)" → "FF0000". */
function color(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return (hex[1]!.length === 3 ? hex[1]!.replace(/./g, c => c + c) : hex[1]!).toUpperCase();
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value.trim());
  return rgb ? [rgb[1], rgb[2], rgb[3]].map(n => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase() : undefined;
}

/** data: 주소의 그림 → 바이트와 종류. */
function dataImage(src: unknown): { data: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp' } | null {
  if (typeof src !== 'string') return null;
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/i.exec(src);
  if (!m) return null;
  const binary = atob(m[2]!);
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  const kind = m[1]!.toLowerCase();
  return { data, type: kind === 'jpeg' || kind === 'jpg' ? 'jpg' : kind as 'png' | 'gif' | 'bmp' };
}

/** 그림 크기를 재는 함수. 브라우저에서는 그림을 읽어 재고, 시험에서는 바꿔 끼운다. */
export type Measure = (src: string) => Promise<{ width: number; height: number }>;
export const measureInBrowser: Measure = src => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
  image.onerror = () => reject(new Error('그림을 읽지 못했습니다.'));
  image.src = src;
});

const MAX_IMAGE_WIDTH = 600; // 쪽 안쪽 폭(약 16cm)에 맞춘다

/** 편집기 문서 → .docx 바이트. */
export async function toDocx(doc: PMNode, measure: Measure = measureInBrowser): Promise<Uint8Array> {
  const D = await import('docx');
  const sizes = new Map<string, { width: number; height: number }>();
  // 그림 크기를 먼저 잰다(문서를 만드는 동안은 기다릴 수 없다).
  const walk = async (node: PMNode): Promise<void> => {
    if (node.type === 'image' && typeof node.attrs?.['src'] === 'string' && !sizes.has(node.attrs['src'])) {
      try { sizes.set(node.attrs['src'], await measure(node.attrs['src'])); } catch { /* 못 재면 기본 크기 */ }
    }
    for (const child of node.content ?? []) await walk(child);
  };
  await walk(doc);

  let listInstance = 0;

  const runs = (nodes: PMNode[] | undefined): Docx.ParagraphChild[] => {
    const out: Docx.ParagraphChild[] = [];
    for (const node of nodes ?? []) {
      if (node.type === 'hardBreak') { out.push(new D.TextRun({ text: '', break: 1 })); continue; }
      if (node.type === 'image') { const image = imageRun(node); if (image) out.push(image); continue; }
      if (node.type !== 'text' || !node.text) continue;
      const marks = node.marks ?? [];
      const has = (type: string): boolean => marks.some(mark => mark.type === type);
      const style = marks.find(mark => mark.type === 'textStyle')?.attrs ?? {};
      const highlight = marks.find(mark => mark.type === 'highlight')?.attrs?.['color'] ?? style['backgroundColor'];
      const options: Docx.IRunOptions = {
        text: node.text,
        ...(has('bold') ? { bold: true } : {}),
        ...(has('italic') ? { italics: true } : {}),
        ...(has('underline') ? { underline: {} } : {}),
        ...(has('strike') ? { strike: true } : {}),
        ...(has('subscript') ? { subScript: true } : {}),
        ...(has('superscript') ? { superScript: true } : {}),
        ...(color(style['color']) ? { color: color(style['color'])! } : {}),
        ...(fontSize(style['fontSize']) ? { size: fontSize(style['fontSize'])! } : {}),
        ...(typeof style['fontFamily'] === 'string' && style['fontFamily'] ? { font: String(style['fontFamily']).split(',')[0]!.replace(/["']/g, '').trim() } : {}),
        ...(color(highlight) ? { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: color(highlight)! } } : {}),
      };
      const link = marks.find(mark => mark.type === 'link')?.attrs?.['href'];
      if (typeof link === 'string' && /^(https?:|mailto:)/i.test(link)) {
        out.push(new D.ExternalHyperlink({ link, children: [new D.TextRun({ ...options, style: 'Hyperlink' })] }));
      } else out.push(new D.TextRun(options));
    }
    return out;
  };

  const imageRun = (node: PMNode): Docx.ImageRun | null => {
    const image = dataImage(node.attrs?.['src']);
    if (!image) return null;
    const measured = sizes.get(String(node.attrs?.['src'])) ?? { width: 300, height: 200 };
    const wantWidth = Number(node.attrs?.['width']) || measured.width;
    const ratio = measured.height / Math.max(1, measured.width);
    const width = Math.min(MAX_IMAGE_WIDTH, wantWidth);
    return new D.ImageRun({ type: image.type, data: image.data, transformation: { width, height: Math.round(width * ratio) } } as Docx.IImageOptions);
  };

  const alignment = (node: PMNode): Docx.IParagraphOptions['alignment'] | undefined => {
    const align = node.attrs?.['textAlign'];
    return align === 'center' ? D.AlignmentType.CENTER : align === 'right' ? D.AlignmentType.RIGHT
      : align === 'justify' ? D.AlignmentType.JUSTIFIED : undefined;
  };

  const HEADINGS = [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6];

  type Block = Docx.Paragraph | Docx.Table;
  const blocks = (nodes: PMNode[] | undefined, context: { indent?: number; list?: { reference: string; level: number; instance: number } } = {}): Block[] => {
    const out: Block[] = [];
    for (const node of nodes ?? []) {
      const align = alignment(node);
      const common: Docx.IParagraphOptions = {
        ...(align ? { alignment: align } : {}),
        ...(context.indent ? { indent: { left: context.indent } } : {}),
      };
      switch (node.type) {
        case 'paragraph':
          out.push(new D.Paragraph({ ...common, children: runs(node.content) }));
          break;
        case 'heading': {
          const level = Math.min(6, Math.max(1, Number(node.attrs?.['level']) || 1));
          out.push(new D.Paragraph({ ...common, heading: HEADINGS[level - 1]!, children: runs(node.content) }));
          break;
        }
        case 'blockquote':
          out.push(...blocks(node.content, { ...context, indent: (context.indent ?? 0) + 720 }));
          break;
        case 'bulletList':
        case 'orderedList': {
          const reference = node.type === 'bulletList' ? 'bullets' : 'numbers';
          const level = context.list ? Math.min(8, context.list.level + 1) : 0;
          const instance = node.type === 'orderedList' && level === 0 ? ++listInstance : context.list?.instance ?? 0;
          for (const item of node.content ?? []) {
            let first = true;
            for (const child of item.content ?? []) {
              if (child.type === 'bulletList' || child.type === 'orderedList') {
                out.push(...blocks([child], { ...context, list: { reference, level, instance } }));
                continue;
              }
              const inner = child.type === 'paragraph' || child.type === 'heading' ? runs(child.content) : [];
              out.push(new D.Paragraph({
                ...common,
                children: inner,
                // 같은 항목의 둘째 문단부터는 번호 없이 들여쓰기만 한다.
                ...(first ? { numbering: { reference, level, instance } } : { indent: { left: 720 * (level + 1) } }),
              }));
              first = false;
            }
          }
          break;
        }
        case 'horizontalRule':
          out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, children: [] }));
          break;
        case 'image': {
          const image = imageRun(node);
          if (image) out.push(new D.Paragraph({ ...common, children: [image] }));
          break;
        }
        case 'table': {
          const rows = (node.content ?? []).map(row => new D.TableRow({
            children: (row.content ?? []).map(cell => {
              const children = blocks(cell.content);
              const colspan = Number(cell.attrs?.['colspan']) || 1;
              const rowspan = Number(cell.attrs?.['rowspan']) || 1;
              const widths = cell.attrs?.['colwidth'];
              const width = Array.isArray(widths) && widths.every(w => typeof w === 'number') ? (widths as number[]).reduce((a, b) => a + b, 0) : 0;
              return new D.TableCell({
                children: children.length ? children : [new D.Paragraph({})],
                ...(colspan > 1 ? { columnSpan: colspan } : {}),
                ...(rowspan > 1 ? { rowSpan: rowspan } : {}),
                ...(width ? { width: { size: width * TWIPS_PER_PX, type: D.WidthType.DXA } } : {}),
                ...(cell.type === 'tableHeader' ? { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' } } : {}),
              });
            }),
          }));
          if (rows.length) out.push(new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } }));
          break;
        }
        default:
          // 모르는 덩어리: 안의 글이라도 살린다.
          if (node.content?.length) out.push(...blocks(node.content, context));
      }
    }
    return out;
  };

  const children = blocks(doc.content);
  const levels = (format: (typeof Docx.LevelFormat)[keyof typeof Docx.LevelFormat], text: (level: number) => string) => Array.from({ length: 9 }, (_, level) => ({
    level,
    format,
    text: text(level),
    alignment: D.AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
  }));
  const document = new D.Document({
    styles: { default: { document: { run: { font: '맑은 고딕', size: 21 } } } },
    numbering: {
      config: [
        { reference: 'bullets', levels: levels(D.LevelFormat.BULLET, level => ['●', '○', '■'][level % 3]!) },
        { reference: 'numbers', levels: levels(D.LevelFormat.DECIMAL, level => `%${level + 1}.`) },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      children: children.length ? children : [new D.Paragraph({})],
    }],
  });
  return new Uint8Array(await D.Packer.toArrayBuffer(document));
}
