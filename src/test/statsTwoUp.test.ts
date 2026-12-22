import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Usage stats on phones', () => {
  it('sets two number cards per row up to 600 px wide', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../components/modals/Modals.module.css'), 'utf-8');
    const phone = css.match(/@media \(max-width: 600px\) \{\s*\.metricsGrid \{([^}]+)\}/);
    expect(phone).not.toBeNull();
    // Two cards a row at a normal text size, even at 320 px; one when text is
    // large enough that two would split words (review 2026-12-22, checked in the browser)
    expect(phone![1]).toMatch(/grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(100%,\s*max\(7rem,\s*40%\)\),\s*1fr\)\)/);
  });
});
