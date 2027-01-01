import { describe, expect, it } from 'vitest';

import { hwpKind } from './hwp';

describe('hwpKind', () => {
  it('이름이 아니라 첫 바이트로 가린다', () => {
    expect(hwpKind(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe('hwp');
    expect(hwpKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe('hwpx');
    expect(hwpKind(new TextEncoder().encode('HWP Document File V3.00'))).toBe('hwp');
    expect(hwpKind(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
    expect(hwpKind(new Uint8Array())).toBeNull();
  });
});
