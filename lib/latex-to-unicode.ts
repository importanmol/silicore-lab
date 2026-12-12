/**
 * Converts stray LaTeX math expressions into clean Unicode plain text for Doubt Chat.
 */
export function latexToUnicode(input: string): string {
  if (!input) return input;

  let out = input;

  // Strip $$...$$ and $...$ math delimiters
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  out = out.replace(/\$([^$\n]+?)\$/g, '$1');

  // \frac{a}{b} -> (a)/(b)
  out = out.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1)/($2)');

  // \overline{A} or \bar{A} -> A̅ (single char) or (expr)′
  out = out.replace(/\\(?:overline|bar)\s*\{([^{}]+)\}/g, (_, inner: string) => {
    const trimmed = inner.trim();
    if (/^[A-Za-z0-9]$/.test(trimmed)) {
      return `${trimmed}\u0305`;
    }
    return `(${trimmed})′`;
  });

  // \text{...} or \mathrm{...} -> ...
  out = out.replace(/\\(?:text|mathrm|mathbf)\s*\{([^{}]*)\}/g, '$1');

  // Common logic & math operators
  out = out
    .replace(/\\cdot\b/g, '·')
    .replace(/\\times\b/g, '×')
    .replace(/\\oplus\b/g, '⊕')
    .replace(/\\land\b/g, '∧')
    .replace(/\\lor\b/g, '∨')
    .replace(/\\(?:neg|lnot)\b/g, '¬')
    .replace(/\\(?:Rightarrow|implies)\b/g, '⇒')
    .replace(/\\(?:rightarrow|to)\b/g, '→')
    .replace(/\\(?:leftrightarrow|iff)\b/g, '⇔')
    .replace(/\\le\b/g, '≤')
    .replace(/\\ge\b/g, '≥')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\approx\b/g, '≈');

  return out;
}
