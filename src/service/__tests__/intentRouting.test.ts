import { describe, it, expect } from 'vitest';
import { detectIntentSuggestions } from '../intentRouting';

function paths(msg: string): string[] {
  return detectIntentSuggestions(msg).map((s) => s.path);
}

describe('intentRouting.detectIntentSuggestions', () => {
  it('routes job browsing phrases to /jobs', () => {
    expect(paths('I want job posting')).toContain('/jobs');
    expect(paths('show job listings')).toContain('/jobs');
    expect(paths('find jobs')).toContain('/jobs');
    expect(paths('openings right now?')).toContain('/jobs');
  });

  it('routes mentorship to /mentor', () => {
    expect(paths('I need a mentor')).toContain('/mentor');
  });

  it('routes events to /event', () => {
    expect(paths('register for event')).toContain('/event');
    expect(paths('manage an event')).toContain('/event');
  });

  it('adds network/messaging suggestions when connecting to a person', () => {
    const res = detectIntentSuggestions('connect with John Doe');
    const labels = res.map((r) => r.label.toLowerCase());
    expect(labels.find((l) => l.includes('john doe'))).toBeTruthy();
    expect(res.find((r) => r.path === '/network')).toBeTruthy();
    expect(res.find((r) => r.path === '/messaging')).toBeTruthy();
  });

  it('caps suggestions to at most 4 unique paths', () => {
    const res = detectIntentSuggestions('jobs mentor event profile network messaging');
    const uniquePaths = new Set(res.map((r) => r.path));
    expect(res.length).toBeLessThanOrEqual(4);
    expect(uniquePaths.size).toBe(res.length);
  });
});
