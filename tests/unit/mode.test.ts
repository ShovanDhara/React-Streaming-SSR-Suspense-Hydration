import { describe, expect, it } from 'vitest';
import { readMode } from '../../src/client/App';

describe('demo mode parsing', () => {
  it('defaults to normal mode', () => expect(readMode('')).toBe('normal'));
  it('enables mismatch mode', () => expect(readMode('?demo=mismatch')).toBe('mismatch'));
  it('enables error mode', () => expect(readMode('?demo=error')).toBe('error'));
  it('rejects unknown modes', () => expect(readMode('?demo=anything')).toBe('normal'));
});
