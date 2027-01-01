/** 한글 문서 일꾼 — 수백 쪽을 여는 동안에도 화면이 멈추지 않게 엔진을 따로 돌린다. */
import { handle, type HwpRequest } from './hwp-engine';

self.onmessage = (event: MessageEvent<HwpRequest>) => {
  void handle(event.data).then(reply => self.postMessage(reply, { transfer: reply.bytes ? [reply.bytes.buffer as ArrayBuffer] : [] }));
};
