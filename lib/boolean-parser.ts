export type BoolAstNode =
  | { kind: 'var'; name: string }
  | { kind: 'lit'; value: 0 | 1 }
  | { kind: 'not'; child: BoolAstNode }
  | {
      kind: 'bin';
      op: 'AND' | 'OR' | 'XOR' | 'XNOR' | 'NAND' | 'NOR';
      left: BoolAstNode;
      right: BoolAstNode;
    };

export interface BoolStep {
  id: string;
  stepIndex: number;
  opLabel: string;
  ast: BoolAstNode;
  textExpr: string;
  isFinal: boolean;
  evalNode: (env: Record<string, 0 | 1>) => 0 | 1;
}

export type ParseBoolResult =
  | {
      ok: true;
      outputName: string;
      ast: BoolAstNode;
      variables: string[];
      steps: BoolStep[];
      evalFinal: (env: Record<string, 0 | 1>) => 0 | 1;
    }
  | {
      ok: false;
      error: string;
    };

type Token =
  | { t: 'VAR'; v: string }
  | { t: 'LIT'; v: 0 | 1 }
  | { t: '(' | ')' | 'NOT' | 'POST' | 'AND' | 'OR' | 'XOR' | 'XNOR' | 'NAND' | 'NOR' };

const KEYWORDS: Record<string, Token['t']> = {
  AND: 'AND',
  OR: 'OR',
  NOT: 'NOT',
  OVERBAR: 'NOT',
  BAR: 'NOT',
  XOR: 'XOR',
  XNOR: 'XNOR',
  NAND: 'NAND',
  NOR: 'NOR',
};

export function evalAst(node: BoolAstNode, env: Record<string, 0 | 1>): 0 | 1 {
  switch (node.kind) {
    case 'var':
      return env[node.name] ? 1 : 0;
    case 'lit':
      return node.value;
    case 'not':
      return evalAst(node.child, env) ? 0 : 1;
    case 'bin': {
      const l = evalAst(node.left, env);
      const r = evalAst(node.right, env);
      switch (node.op) {
        case 'AND':
          return (l & r) as 0 | 1;
        case 'NAND':
          return ((l & r) ^ 1) as 0 | 1;
        case 'OR':
          return (l | r) as 0 | 1;
        case 'NOR':
          return ((l | r) ^ 1) as 0 | 1;
        case 'XOR':
          return (l ^ r) as 0 | 1;
        case 'XNOR':
          return ((l ^ r) ^ 1) as 0 | 1;
      }
    }
  }
}

export function formatAstPlain(node: BoolAstNode, parentPrec = 0): string {
  switch (node.kind) {
    case 'var':
      return node.name;
    case 'lit':
      return String(node.value);
    case 'not': {
      if (node.child.kind === 'var' || node.child.kind === 'lit') {
        return `${formatAstPlain(node.child, 5)}′`;
      }
      return `(${formatAstPlain(node.child, 0)})′`;
    }
    case 'bin': {
      const precMap = { OR: 1, NOR: 1, XOR: 2, XNOR: 2, AND: 3, NAND: 3 };
      const symMap = {
        AND: ' · ',
        NAND: ' ↑ ',
        OR: ' + ',
        NOR: ' ↓ ',
        XOR: ' ⊕ ',
        XNOR: ' ⊙ ',
      };
      const prec = precMap[node.op];
      const str = `${formatAstPlain(node.left, prec)}${symMap[node.op]}${formatAstPlain(node.right, prec + 1)}`;
      return prec < parentPrec ? `(${str})` : str;
    }
  }
}

function opHumanName(node: BoolAstNode): string {
  if (node.kind === 'not') {
    if (node.child.kind === 'bin' && node.child.op === 'OR') return 'NOR Output';
    if (node.child.kind === 'bin' && node.child.op === 'AND') return 'NAND Output';
    if (node.child.kind === 'bin' && node.child.op === 'XOR') return 'XNOR Output';
    return 'NOT Output';
  }
  if (node.kind === 'bin') {
    switch (node.op) {
      case 'AND':
        return 'AND Output';
      case 'OR':
        return 'OR Output';
      case 'XOR':
        return 'XOR Output';
      case 'XNOR':
        return 'XNOR Output';
      case 'NAND':
        return 'NAND Output';
      case 'NOR':
        return 'NOR Output';
    }
  }
  return 'Output';
}

function collectSteps(root: BoolAstNode): BoolStep[] {
  const seen = new Set<string>();
  const collected: { ast: BoolAstNode; text: string }[] = [];

  const visit = (node: BoolAstNode) => {
    if (node.kind === 'var' || node.kind === 'lit') return;
    if (node.kind === 'not') {
      visit(node.child);
    } else if (node.kind === 'bin') {
      visit(node.left);
      visit(node.right);
    }
    const text = formatAstPlain(node);
    if (!seen.has(text)) {
      seen.add(text);
      collected.push({ ast: node, text });
    }
  };

  visit(root);

  // If root is a single var/lit, still create 1 final step
  if (collected.length === 0) {
    collected.push({ ast: root, text: formatAstPlain(root) });
  }

  return collected.map((item, idx) => {
    const isFinal = idx === collected.length - 1;
    const baseName = opHumanName(item.ast);
    return {
      id: `step-${idx + 1}`,
      stepIndex: idx + 1,
      opLabel: isFinal && collected.length > 1 ? `Final ${baseName}` : baseName,
      ast: item.ast,
      textExpr: item.text,
      isFinal,
      evalNode: (env) => evalAst(item.ast, env),
    };
  });
}

export function parseBooleanEquation(raw: string): ParseBoolResult {
  let src = raw.trim();
  if (!src) {
    return { ok: false, error: 'Enter a Boolean expression, e.g. NOT(A + B) or A·B + C′' };
  }

  let outputName = 'Y';
  const eqIdx = src.indexOf('=');
  if (eqIdx >= 0) {
    const lhs = src.slice(0, eqIdx).trim();
    if (lhs) outputName = lhs.slice(0, 8);
    src = src.slice(eqIdx + 1).trim();
  }

  // Normalize combining overline (U+0304 / U+0305) into postfix prime so e.g. Ā works
  src = src.replace(/[\u0304\u0305]/g, "'");

  const tokens: Token[] = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ t: ch });
      i++;
      continue;
    }
    if (ch === "'" || ch === '′' || ch === '’' || ch === '‾') {
      tokens.push({ t: 'POST' });
      i++;
      continue;
    }
    if ('!~¬'.includes(ch)) {
      tokens.push({ t: 'NOT' });
      i++;
      continue;
    }
    if ('&*·.∧'.includes(ch)) {
      tokens.push({ t: 'AND' });
      i++;
      continue;
    }
    if ('|+∨'.includes(ch)) {
      tokens.push({ t: 'OR' });
      i++;
      continue;
    }
    if (ch === '^' || ch === '⊕') {
      tokens.push({ t: 'XOR' });
      i++;
      continue;
    }
    if (ch === '⊙') {
      tokens.push({ t: 'XNOR' });
      i++;
      continue;
    }
    if (ch === '↑') {
      tokens.push({ t: 'NAND' });
      i++;
      continue;
    }
    if (ch === '↓') {
      tokens.push({ t: 'NOR' });
      i++;
      continue;
    }
    if (ch === '0' || ch === '1') {
      tokens.push({ t: 'LIT', v: ch === '1' ? 1 : 0 });
      i++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9]/.test(src[j])) j++;
      const word = src.slice(i, j).toUpperCase();
      i = j;
      if (KEYWORDS[word]) {
        tokens.push({ t: KEYWORDS[word] } as Token);
        continue;
      }
      if (/^I(1[0-5]|[0-9])$/.test(word)) {
        tokens.push({ t: 'VAR', v: word });
        continue;
      }
      if (/^[A-H]+$/.test(word)) {
        for (const c of word) {
          tokens.push({ t: 'VAR', v: c });
        }
        continue;
      }
      return {
        ok: false,
        error: `Unknown symbol "${word}". Use variables A–H or I0–I15.`,
      };
    }
    return { ok: false, error: `Unexpected character "${ch}".` };
  }

  if (!tokens.length) {
    return { ok: false, error: 'Expression is empty.' };
  }

  let pos = 0;
  const varSet = new Set<string>();
  const peek = () => tokens[pos];

  const parseOr = (): BoolAstNode => {
    let left = parseXor();
    while (peek() && (peek().t === 'OR' || peek().t === 'NOR')) {
      const op = tokens[pos++].t as 'OR' | 'NOR';
      const right = parseXor();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  };

  const parseXor = (): BoolAstNode => {
    let left = parseAnd();
    while (peek() && (peek().t === 'XOR' || peek().t === 'XNOR')) {
      const op = tokens[pos++].t as 'XOR' | 'XNOR';
      const right = parseAnd();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  };

  const parseAnd = (): BoolAstNode => {
    let left = parseUnary();
    for (;;) {
      const t = peek();
      if (!t) break;
      if (t.t === 'AND' || t.t === 'NAND') {
        pos++;
        const right = parseUnary();
        left = { kind: 'bin', op: t.t, left, right };
      } else if (t.t === 'VAR' || t.t === 'LIT' || t.t === '(' || t.t === 'NOT') {
        const right = parseUnary();
        left = { kind: 'bin', op: 'AND', left, right };
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (): BoolAstNode => {
    if (peek() && peek().t === 'NOT') {
      pos++;
      return { kind: 'not', child: parseUnary() };
    }
    return parsePostfix();
  };

  const parsePostfix = (): BoolAstNode => {
    let node = parsePrimary();
    while (peek() && peek().t === 'POST') {
      pos++;
      node = { kind: 'not', child: node };
    }
    return node;
  };

  const parsePrimary = (): BoolAstNode => {
    const t = tokens[pos++];
    if (!t) throw new Error('Expression ended unexpectedly.');
    if (t.t === 'VAR') {
      varSet.add(t.v);
      return { kind: 'var', name: t.v };
    }
    if (t.t === 'LIT') {
      return { kind: 'lit', value: t.v };
    }
    if (t.t === '(') {
      const inner = parseOr();
      if (!tokens[pos] || tokens[pos].t !== ')') {
        throw new Error('Missing closing parenthesis ")".');
      }
      pos++;
      return inner;
    }
    throw new Error(`Unexpected token "${t.t}".`);
  };

  try {
    const ast = parseOr();
    if (pos < tokens.length) {
      throw new Error(`Unexpected token "${tokens[pos].t}" near end of expression.`);
    }
    const variables = [...varSet].sort();
    const steps = collectSteps(ast);
    return {
      ok: true,
      outputName,
      ast,
      variables,
      steps,
      evalFinal: (env) => evalAst(ast, env),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid Boolean equation.',
    };
  }
}

export const BOOLEAN_KEYPAD_BUTTONS: { label: string; insert: string; title: string; wrap?: boolean }[] = [
  { label: 'A', insert: 'A', title: 'Variable A' },
  { label: 'B', insert: 'B', title: 'Variable B' },
  { label: 'C', insert: 'C', title: 'Variable C' },
  { label: 'D', insert: 'D', title: 'Variable D' },
  { label: '·', insert: ' · ', title: 'AND operator' },
  { label: '+', insert: ' + ', title: 'OR operator' },
  { label: '⊕', insert: ' ⊕ ', title: 'XOR operator' },
  { label: '⊙', insert: ' ⊙ ', title: 'XNOR operator' },
  { label: '↑', insert: ' ↑ ', title: 'NAND operator' },
  { label: '↓', insert: ' ↓ ', title: 'NOR operator' },
  { label: 'Ā', insert: '′', title: 'NOT / Complement (postfix)' },
  { label: '¬(…)', insert: 'NOT()', title: 'Overbar NOT whole group', wrap: true },
  { label: '(', insert: '(', title: 'Open bracket' },
  { label: ')', insert: ')', title: 'Close bracket' },
];
