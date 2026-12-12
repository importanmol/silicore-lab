import { describe, expect, it } from 'vitest';
import { latexToUnicode } from '../latex-to-unicode';

describe('latexToUnicode', () => {
  it('converts LaTeX operators and delimiters to clean Unicode', () => {
    expect(latexToUnicode('$Y = A \\cdot B + \\overline{A}$')).toBe('Y = A · B + A\u0305');
    expect(latexToUnicode('$$\\overline{A + B} = A \\oplus B$$')).toBe('(A + B)′ = A ⊕ B');
    expect(latexToUnicode('A \\land B \\lor \\neg C \\Rightarrow D')).toBe('A ∧ B ∨ ¬ C ⇒ D');
    expect(latexToUnicode('\\frac{1}{2}')).toBe('(1)/(2)');
  });

  it('preserves Markdown tables and plain Unicode expressions', () => {
    const md = '| A | B | Y = A · B |\n|---|---|---|\n| 0 | 1 | 0 |';
    expect(latexToUnicode(md)).toBe(md);
  });
});
