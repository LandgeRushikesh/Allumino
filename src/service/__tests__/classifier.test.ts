import { describe, it, expect } from 'vitest';
import { classifyQuery } from '../classifier';

describe('classifier.classifyQuery', () => {
  it('classifies job browsing', () => {
    const c = classifyQuery('I want job posting');
    expect(c.category).toBe('Jobs');
    expect(c.route).toBe('/jobs');
    expect(c.confidence).toBeGreaterThan(0.8);
  });

  it('classifies mentorship requests', () => {
    const c = classifyQuery('find a mentor in AI');
    expect(['Mentor','CareerAdvice','Startup']).toContain(c.category);
    expect(c.route).toBe('/mentor');
  });

  it('classifies events', () => {
    const c = classifyQuery('suggest events for web dev');
    expect(c.category).toBe('Events');
    expect(c.route).toBe('/event');
  });

  it('classifies profile verification', () => {
    const c = classifyQuery('how to verify certificate');
    expect(['Verification','Profile']).toContain(c.category);
    expect(c.route).toBe('/profile');
  });

  it('classifies connect-by-name', () => {
    const c = classifyQuery('connect with John Doe');
    expect(['Network','Messaging']).toContain(c.category);
    expect(['/_', '/network', '/messaging']).toContain(c.route!);
    expect(c.connectName).toBeDefined();
  });

  it('falls back to Unknown with low confidence', () => {
    const c = classifyQuery('quantum computing is cool');
    expect(c.category).toBe('Unknown');
    expect(c.confidence).toBeLessThanOrEqual(0.7);
  });
});
