import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const LINK = '<a href="https://nerdygerdy.net/" target="_blank" rel="noopener">More games at nerdygerdy.net</a>';

/** The markup from one screen's opening tag up to the next one. */
const between = (from: string, to: string): string => html.slice(html.indexOf(from), html.indexOf(to));

describe('link back to nerdygerdy.net', () => {
  it('is on the title screen', () => {
    expect(between('<div id="start"', '<button id="sound"')).toContain(LINK);
  });

  it('is on the upright-phone screen, which covers the title screen', () => {
    expect(between('<div id="rotate"', '<script type="module"')).toContain(LINK);
  });
});
