import { expect, it } from 'vitest';
import { isIPhone } from '../src/turned.js';

it('takes only an iPhone for one', () => {
  const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0';
  expect(
    isIPhone(
      `Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) ${safari} Mobile/15E148 Safari/604.1`,
    ),
  ).toBe(true);
  for (const device of [
    'Macintosh; Intel Mac OS X 10_15_7',
    'Linux; Android 16; Pixel 10',
    'Windows NT 10.0; Win64; x64',
  ])
    expect(isIPhone(`Mozilla/5.0 (${device}) ${safari} Safari/605.1.15`)).toBe(
      false,
    );
});
