import { describe, expect, it } from 'vitest';
import { isServerReady } from '../../scripts/server-readiness.mjs';

describe('server readiness', () => {
  it('depends on HTTP success instead of page title text', () => {
    expect(isServerReady({ statusCode: 200 })).toBe(true);
    expect(isServerReady({ statusCode: 503 })).toBe(false);
  });
});
