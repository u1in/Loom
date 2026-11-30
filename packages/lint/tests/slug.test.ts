import { describe, expect, it } from 'vitest';
import { createSlugger, headingSlug } from '../src/slug';

describe('heading slugs', () => {
  it.each([
    ['Upper Case', 'upper-case'],
    ['中文标题！', '中文标题'],
    ['🧪 Hello!', '-hello'],
    ['Hello, world?', 'hello-world'],
    ['Two  spaces', 'two--spaces'],
    ['A_B-C', 'a_b-c'],
    ['e\u0301', 'e\u0301'],
    ['99 things', '99-things'],
    ['C++ & .NET', 'c--net'],
  ])('maps %s to %s', (source, expected) => {
    expect(headingSlug(source)).toBe(expected);
  });

  it.each([
    [
      ['Repeat', 'repeat', 'Repeat'],
      ['repeat', 'repeat-1', 'repeat-2'],
    ],
    [
      ['Repeat', 'Repeat-1', 'Repeat'],
      ['repeat', 'repeat-1', 'repeat-2'],
    ],
    [
      ['Repeat', 'Repeat', 'Repeat-1'],
      ['repeat', 'repeat-1', 'repeat-1-1'],
    ],
  ])('resolves collisions in %j', (headings, expected) => {
    expect(headings.map(createSlugger())).toEqual(expected);
  });
});
