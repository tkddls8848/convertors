/** 화면에서 한글 문서 일꾼(`hwp.worker.ts`)을 부른다. 일꾼 하나가 문서 하나를 쥔다. */
import type { HwpReply, HwpRequest } from './hwp-engine';

type Ask = HwpRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

export interface HwpSession {
  open(bytes: Uint8Array, password?: string): Promise<number>;
  page(page: number): Promise<string>;
  save(format: 'hwp' | 'hwpx'): Promise<{ bytes: Uint8Array; intact: boolean }>;
  close(): void;
}

/** 일꾼에서 글자 폭을 잴 수 있는가. 사파리는 16.4 부터다 — 그보다 옛것은 화면 쪽에서 엔진을 돌린다. */
function workerCanMeasure(): boolean {
  try { return new OffscreenCanvas(1, 1).getContext('2d') !== null; } catch { return false; }
}

export function hwpSession(): HwpSession {
  let worker: Worker | null = null;
  let nextId = 0;
  const waiting = new Map<number, { resolve: (reply: HwpReply) => void; reject: (error: Error) => void }>();

  const stop = (reason: string): void => {
    for (const job of waiting.values()) job.reject(new Error(reason));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  const spawn = (): Worker => {
    if (worker) return worker;
    worker = new Worker(new URL('./hwp.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<HwpReply>) => {
      const job = waiting.get(event.data.id);
      waiting.delete(event.data.id);
      if (event.data.error !== undefined) job?.reject(new Error(event.data.error));
      else job?.resolve(event.data);
    };
    worker.onerror = () => stop('한글 문서 엔진이 멈췄습니다. 파일을 다시 열어 주세요.');
    return worker;
  };
  const ask = async (request: Ask): Promise<HwpReply> => {
    if (workerCanMeasure()) return askWorker(request);
    const { handle } = await import('./hwp-engine');
    const reply = await handle({ id: nextId++, ...request } as HwpRequest);
    if (reply.error !== undefined) throw new Error(reply.error);
    return reply;
  };
  const askWorker = (request: Ask): Promise<HwpReply> => new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    spawn().postMessage({ id, ...request } as HwpRequest);
  });

  return {
    open: async (bytes, password) => (await ask({ kind: 'open', bytes, ...(password ? { password } : {}) })).pages!,
    page: async page => (await ask({ kind: 'page', page })).svg!,
    save: async format => { const { bytes, intact } = await ask({ kind: 'save', format }); return { bytes: bytes!, intact: intact === true }; },
    close: () => stop('닫았습니다.'),
  };
}

/** HWP 5.0 은 OLE 복합 문서, HWPX 는 ZIP 이다. 이름이 아니라 첫 바이트로 가린다. */
export function hwpKind(bytes: Uint8Array): 'hwp' | 'hwpx' | null {
  const starts = (...signature: number[]): boolean => signature.every((byte, i) => bytes[i] === byte);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return 'hwp';
  if (starts(0x50, 0x4b, 0x03, 0x04)) return 'hwpx';
  // 한글 3.x 이전: "HWP Document File V3.00"
  return new TextDecoder('latin1').decode(bytes.subarray(0, 17)) === 'HWP Document File' ? 'hwp' : null;
}

/** .hwp 바이트를 HWPX 바이트로. 다른 도구가 .hwp 를 받을 때 쓴다. */
export async function hwpToHwpx(bytes: Uint8Array): Promise<Uint8Array> {
  const session = hwpSession();
  try {
    await session.open(bytes);
    return (await session.save('hwpx')).bytes;
  } finally { session.close(); }
}
