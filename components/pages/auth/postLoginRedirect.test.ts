import { describe, expect, it } from 'vitest';

import {
  DEFAULT_POST_LOGIN_PATH,
  resolvePostLoginDestination,
} from './postLoginRedirect';

const ORIGIN = 'https://cmsl.example.com';

describe('resolvePostLoginDestination', () => {
  it('keeps a root-relative same-origin path including query and hash', () => {
    expect(
      resolvePostLoginDestination('/board/news/12/edit?mode=review#content', ORIGIN),
    ).toBe('/board/news/12/edit?mode=review#content');
  });

  it.each([
    null,
    '',
    'board/news/12/edit',
    'https://attacker.example/steal',
    '//attacker.example/steal',
    '/\\attacker.example/steal',
    '/pfm_chat/login?next=%2Fboard%2Fnews',
    '/board/news\n/12/edit',
  ])('falls back for an absent, external, malformed, or looping next value: %s', (nextValue) => {
    expect(resolvePostLoginDestination(nextValue, ORIGIN)).toBe(DEFAULT_POST_LOGIN_PATH);
  });
});
