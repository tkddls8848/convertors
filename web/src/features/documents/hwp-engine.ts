/**
 * 한글 문서 엔진(rhwp, wasm 11MB). 보통은 일꾼(`hwp.worker.ts`)에서 돌고, 일꾼이 글자 폭을 잴 수 없는
 * 브라우저에서는 화면 쪽에서 돈다(`hwp.ts`).
 *
 * 판을 0.8.7 에 못박은 까닭: 0.9.0 부터 wasm 이 배포 한도(파일당 25MiB)를 넘고, AGPL 글꼴에서 뽑은 글자
 * 폭 자료가 들어간다. 이 저장소는 카피레프트 자료를 싣지 않는다(README). 올리려면 둘 다 먼저 확인한다.
 * 이 판은 쪽 나눔이 한글과 조금 다르다 — 보기용일 뿐이고 저장되는 내용과는 상관없다.
 */
import init, { HwpDocument } from '@rhwp/core';
import wasmUrl from '@rhwp/core/rhwp_bg.wasm?url';

import { hwpxToMarkdown } from './hwpx';

export type HwpRequest =
  | { id: number; kind: 'open'; bytes: Uint8Array; password?: string }
  | { id: number; kind: 'page'; page: number }
  | { id: number; kind: 'save'; format: 'hwp' | 'hwpx' };
export interface HwpReply { id: number; pages?: number; svg?: string; bytes?: Uint8Array; intact?: boolean; error?: string }

let engine: Promise<unknown> | null = null;
let current: HwpDocument | null = null;

function load(): Promise<unknown> {
  return (engine ??= (async () => {
    // 엔진이 줄을 나눌 때 글자 폭을 물어본다. 일꾼에는 화면이 없어 OffscreenCanvas 로 잰다.
    const pen = (typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')).getContext('2d') as CanvasRenderingContext2D;
    let last = '';
    (globalThis as { measureTextWidth?: (font: string, text: string) => number }).measureTextWidth = (font, text) => {
      if (font !== last) { pen.font = font; last = font; }
      return pen.measureText(text).width;
    };
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`한글 문서 엔진을 받지 못했습니다 (${response.status}). 새로고침한 뒤 다시 해 주세요.`);
    await init({ module_or_path: await response.arrayBuffer() });
  })().catch((error: unknown) => {
    engine = null; // 실패를 붙들고 있으면 새로고침 전까지 영영 못 연다
    throw error;
  }));
}

/** 저장본을 다시 열어 글과 표가 그대로인지 본다. 우리 해석기로 견주므로 엔진 스스로의 말만 믿지 않는다. */
async function intact(source: HwpDocument, saved: Uint8Array): Promise<boolean> {
  const again = new HwpDocument(saved);
  try {
    const [before, after] = [source.exportHwpx(), again.exportHwpx()];
    return (await hwpxToMarkdown(before)).markdown === (await hwpxToMarkdown(after)).markdown;
  } finally { again.free(); }
}

async function run(request: HwpRequest): Promise<Omit<HwpReply, 'id'>> {
  await load();
  if (request.kind === 'open') {
    const next = request.password ? HwpDocument.openWithPassword(request.bytes, request.password) : new HwpDocument(request.bytes);
    const pages = next.pageCount();
    current?.free();
    current = next;
    return { pages };
  }
  if (!current) throw new Error('먼저 한글 파일을 열어 주세요.');
  if (request.kind === 'page') return { svg: current.renderPageSvg(request.page) };
  const bytes = request.format === 'hwp' ? current.exportHwp() : current.exportHwpx();
  return { bytes, intact: await intact(current, bytes) };
}

// 한 번에 하나씩. 저장본을 견주는 사이에 다른 파일을 열면 쓰던 문서가 풀려 버린다.
let queue: Promise<unknown> = Promise.resolve();
export function handle(request: HwpRequest): Promise<HwpReply> {
  const reply = queue.then(async (): Promise<HwpReply> => {
    try { return { id: request.id, ...await run(request) }; }
    catch (error) { return { id: request.id, error: error instanceof Error ? error.message : String(error) }; }
  });
  queue = reply;
  return reply;
}
