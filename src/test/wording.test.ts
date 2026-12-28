import { describe, it, expect } from 'vitest';

// Wording standard (hub app standard 22): the app is never the subject, and
// its parts don't act like people. Comments are left out; only text counts.
const files = import.meta.glob(['../**/*.{ts,tsx}', '!../test/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const NOT = [/\b(?:the|this) app (?:can|will|needs|opens|keeps)/i, /\bwaits? here\b/i, /\bstays? put\b/i, /\bgone for good\b/i, /this (?:device|browser|phone) (?:can't|has no)/i];

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

describe('wording standard', () => {
  it('no text makes the app, the phone or a list act like a person', () => {
    expect(Object.keys(files).length).toBeGreaterThan(40);
    const found = Object.entries(files).flatMap(([file, code]) =>
      withoutComments(code).split('\n').filter(line => NOT.some(re => re.test(line))).map(line => `${file}: ${line.trim()}`));
    expect(found).toEqual([]);
  });
});
