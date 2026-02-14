import { describe, it, expect } from 'vitest';
import { domainScore, isInDomain, shouldAllowByHistory } from '../knowledge';

describe('knowledge heuristics', () => {
  it('domainScore returns >0 for domain tokens', () => {
    const s = domainScore('How do I find a mentor in Allumino?');
    expect(s).toBeGreaterThan(0);
  });

  it('isInDomain detects explicit keywords', () => {
    expect(isInDomain('Jobs on Allumino')).toBe(true);
    expect(isInDomain('Random external question')).toBe(false);
  });

  it('shouldAllowByHistory allows followups after in-domain history', () => {
    const history = ['How to find mentor on Allumino?'];
    expect(shouldAllowByHistory('ok', history)).toBe(true);
    expect(shouldAllowByHistory('I need phone number', history)).toBe(false);
  });
});
