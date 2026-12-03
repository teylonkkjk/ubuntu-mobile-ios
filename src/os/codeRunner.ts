import { isPyodideReady, runPythonWasm } from './pyodideRunner';
import { findLanguageById, findLanguageByPath, runRemoteCompiler } from './remoteCompiler';

export interface CodeRunResult {
  output: string;
  isError: boolean;
  exitCode: number;
  durationMs: number;
  language: string;
  isHtmlPreview?: boolean;
  htmlContent?: string;
}

export type CodeLanguage = 'python' | 'javascript' | 'typescript' | 'bash' | 'html' | 'sql' | 'text';

export function detectLanguage(filePath: string, source = ''): CodeLanguage {
  const clean = filePath.trim().toLowerCase();
  if (clean.endsWith('.py')) return 'python';
  if (clean.endsWith('.js') || clean.endsWith('.mjs') || clean.endsWith('.cjs')) return 'javascript';
  if (clean.endsWith('.ts') || clean.endsWith('.tsx')) return 'typescript';
  if (clean.endsWith('.sh') || clean.endsWith('.bash')) return 'bash';
  if (clean.endsWith('.html') || clean.endsWith('.htm')) return 'html';
  if (clean.endsWith('.sql')) return 'sql';

  const firstLine = source.split(/\r?\n/, 1)[0]?.trim() || '';
  if (firstLine.startsWith('#!') && firstLine.includes('python')) return 'python';
  if (firstLine.startsWith('#!') && (firstLine.includes('bash') || firstLine.includes('/sh'))) return 'bash';
  if (firstLine.startsWith('#!') && firstLine.includes('node')) return 'javascript';
  if (/^\s*<!doctype\s+html/i.test(source) || /^\s*<html[\s>]/i.test(source)) return 'html';
  return 'text';
}

// ---------------------------------------------------------------------------
// Python Runtime Helpers (sem poluir Object/Array/String.prototype)
// ---------------------------------------------------------------------------

function pyTruthy(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Set || v instanceof Map) return v.size > 0;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return Boolean(v);
}

function pyStr(v: unknown): string {
  if (v === null || v === undefined) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
  if (Array.isArray(v)) {
    return `[${v.map((item) => pyRepr(item)).join(', ')}]`;
  }
  if (v instanceof Set) {
    const items = Array.from(v).map((item) => pyRepr(item));
    return items.length ? `{${items.join(', ')}}` : 'set()';
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).map(
      ([k, val]) => `${pyRepr(k)}: ${pyRepr(val)}`,
    );
    return `{${entries.join(', ')}}`;
  }
  return String(v);
}

function pyRepr(v: unknown): string {
  if (typeof v === 'string') return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return pyStr(v);
}

function pyEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => pyEq(v, b[i]));
  }
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const ka = Object.keys(a as object);
    const kb = Object.keys(b as object);
    if (ka.length !== kb.length) return false;
    return ka.every((k) =>
      pyEq((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    );
  }
  return false;
}

function pyIn(item: unknown, container: unknown): boolean {
  if (typeof container === 'string') return container.includes(String(item));
  if (Array.isArray(container)) return container.some((el) => pyEq(el, item));
  if (container instanceof Set) return container.has(item);
  if (container && typeof container === 'object') {
    return Object.prototype.hasOwnProperty.call(container, String(item));
  }
  throw new TypeError(`TypeError: argument of type '${typeof container}' is not iterable`);
}

function pyAdd(a: unknown, b: unknown): unknown {
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  if (typeof a === 'number' && typeof b === 'number') return a + b;
  if (typeof a === 'string' && typeof b === 'string') return a + b;
  if (typeof a === 'boolean') return Number(a) + Number(b);
  return (a as number) + (b as number);
}

function pyMul(a: unknown, b: unknown): unknown {
  if (typeof a === 'string' && typeof b === 'number') return b > 0 ? a.repeat(Math.floor(b)) : '';
  if (typeof b === 'string' && typeof a === 'number') return a > 0 ? b.repeat(Math.floor(a)) : '';
  if (Array.isArray(a) && typeof b === 'number') {
    const out: unknown[] = [];
    for (let i = 0; i < Math.floor(b); i++) out.push(...a);
    return out;
  }
  if (Array.isArray(b) && typeof a === 'number') {
    const out: unknown[] = [];
    for (let i = 0; i < Math.floor(a); i++) out.push(...b);
    return out;
  }
  return Number(a) * Number(b);
}

function pyDiv(a: unknown, b: unknown): number {
  const nb = Number(b);
  if (nb === 0) throw new Error('ZeroDivisionError: division by zero');
  return Number(a) / nb;
}

function pyFloorDiv(a: unknown, b: unknown): number {
  const nb = Number(b);
  if (nb === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  return Math.floor(Number(a) / nb);
}

function pyMod(a: unknown, b: unknown): number {
  const nb = Number(b);
  if (nb === 0) throw new Error('ZeroDivisionError: integer modulo by zero');
  const na = Number(a);
  return ((na % nb) + nb) % nb;
}

function pyGet(obj: unknown, idx: unknown): unknown {
  if (Array.isArray(obj) || typeof obj === 'string') {
    let i = Number(idx);
    if (i < 0) i = obj.length + i;
    if (i < 0 || i >= obj.length) {
      throw new Error('IndexError: index out of range');
    }
    return obj[i];
  }
  if (obj && typeof obj === 'object') {
    const key = String(idx);
    if (!Object.prototype.hasOwnProperty.call(obj, key)) {
      throw new Error(`KeyError: ${pyRepr(idx)}`);
    }
    return (obj as Record<string, unknown>)[key];
  }
  throw new TypeError(`TypeError: '${typeof obj}' object is not subscriptable`);
}

function pySet(obj: unknown, idx: unknown, val: unknown): void {
  if (Array.isArray(obj)) {
    let i = Number(idx);
    if (i < 0) i = obj.length + i;
    if (i < 0 || i >= obj.length) {
      throw new Error('IndexError: list assignment index out of range');
    }
    obj[i] = val;
    return;
  }
  if (obj && typeof obj === 'object') {
    (obj as Record<string, unknown>)[String(idx)] = val;
    return;
  }
  throw new TypeError(`TypeError: '${typeof obj}' object does not support item assignment`);
}

function pySlice(obj: unknown, start: unknown, stop: unknown, step: unknown): unknown {
  if (typeof obj !== 'string' && !Array.isArray(obj)) {
    throw new TypeError(`TypeError: '${typeof obj}' object is not subscriptable`);
  }
  const len = obj.length;
  const stp = step === undefined || step === null ? 1 : Number(step);
  if (stp === 0) throw new Error('ValueError: slice step cannot be zero');

  let s: number;
  if (start === undefined || start === null) {
    s = stp > 0 ? 0 : len - 1;
  } else {
    s = Number(start);
    if (s < 0) s += len;
    if (stp > 0) s = Math.max(0, Math.min(len, s));
    else s = Math.max(-1, Math.min(len - 1, s));
  }

  let e: number;
  if (stop === undefined || stop === null) {
    e = stp > 0 ? len : -1;
  } else {
    e = Number(stop);
    if (e < 0) e += len;
    if (stp > 0) e = Math.max(0, Math.min(len, e));
    else e = Math.max(-1, Math.min(len - 1, e));
  }

  const items: unknown[] = [];
  if (stp > 0) {
    for (let i = s; i < e; i += stp) items.push(obj[i]);
  } else {
    for (let i = s; i > e; i += stp) items.push(obj[i]);
  }
  return typeof obj === 'string' ? items.join('') : items;
}

function pyIter(obj: unknown): unknown[] {
  if (Array.isArray(obj)) return obj;
  if (typeof obj === 'string') return Array.from(obj);
  if (obj instanceof Set) return Array.from(obj);
  if (obj && typeof obj === 'object') return Object.keys(obj as object);
  throw new TypeError(`TypeError: '${typeof obj}' object is not iterable`);
}

function pyMethod(obj: unknown, name: string, args: unknown[]): unknown {
  if (Array.isArray(obj)) {
    switch (name) {
      case 'append':
        obj.push(args[0]);
        return null;
      case 'extend':
        obj.push(...pyIter(args[0]));
        return null;
      case 'insert':
        obj.splice(Number(args[0]), 0, args[1]);
        return null;
      case 'pop':
        if (obj.length === 0) throw new Error('IndexError: pop from empty list');
        if (args.length === 0) return obj.pop();
        return obj.splice(Number(args[0]), 1)[0];
      case 'remove': {
        const idx = obj.findIndex((item) => pyEq(item, args[0]));
        if (idx === -1) throw new Error('ValueError: list.remove(x): x not in list');
        obj.splice(idx, 1);
        return null;
      }
      case 'clear':
        obj.length = 0;
        return null;
      case 'copy':
        return [...obj];
      case 'index': {
        const idx = obj.findIndex((item) => pyEq(item, args[0]));
        if (idx === -1) throw new Error(`ValueError: ${pyRepr(args[0])} is not in list`);
        return idx;
      }
      case 'count':
        return obj.filter((item) => pyEq(item, args[0])).length;
      case 'reverse':
        obj.reverse();
        return null;
      case 'sort':
        obj.sort((a, b) => (Number(a) - Number(b)) || String(a).localeCompare(String(b)));
        return null;
    }
  }

  if (typeof obj === 'string') {
    switch (name) {
      case 'lower':
        return obj.toLowerCase();
      case 'upper':
        return obj.toUpperCase();
      case 'title':
        return obj.replace(/\b\w/g, (c) => c.toUpperCase());
      case 'capitalize':
        return obj ? obj[0].toUpperCase() + obj.slice(1).toLowerCase() : '';
      case 'strip':
        return args[0] ? obj.replace(new RegExp(`^[${args[0]}]+|[${args[0]}]+$`, 'g'), '') : obj.trim();
      case 'lstrip':
        return obj.trimStart();
      case 'rstrip':
        return obj.trimEnd();
      case 'split':
        return args[0] !== undefined ? obj.split(String(args[0])) : obj.trim().split(/\s+/).filter(Boolean);
      case 'join':
        return pyIter(args[0]).map((x) => pyStr(x)).join(obj);
      case 'replace':
        return obj.split(String(args[0])).join(String(args[1]));
      case 'startswith':
        return obj.startsWith(String(args[0]));
      case 'endswith':
        return obj.endsWith(String(args[0]));
      case 'find':
        return obj.indexOf(String(args[0]));
      case 'count':
        return String(args[0]) ? obj.split(String(args[0])).length - 1 : obj.length + 1;
      case 'isdigit':
        return /^\d+$/.test(obj);
      case 'isalpha':
        return /^[A-Za-z]+$/.test(obj);
    }
  }

  if (obj && typeof obj === 'object' && !Array.isArray(obj) && !(obj instanceof Set)) {
    const dict = obj as Record<string, unknown>;
    switch (name) {
      case 'keys':
        return Object.keys(dict);
      case 'values':
        return Object.values(dict);
      case 'items':
        return Object.entries(dict);
      case 'get':
        return Object.prototype.hasOwnProperty.call(dict, String(args[0]))
          ? dict[String(args[0])]
          : (args[1] ?? null);
      case 'pop': {
        const k = String(args[0]);
        if (Object.prototype.hasOwnProperty.call(dict, k)) {
          const val = dict[k];
          delete dict[k];
          return val;
        }
        if (args.length > 1) return args[1];
        throw new Error(`KeyError: ${pyRepr(args[0])}`);
      }
      case 'update':
        if (args[0] && typeof args[0] === 'object') Object.assign(dict, args[0]);
        return null;
      case 'clear':
        for (const k of Object.keys(dict)) delete dict[k];
        return null;
    }
  }

  if (obj && typeof (obj as Record<string, unknown>)[name] === 'function') {
    return ((obj as Record<string, (...a: unknown[]) => unknown>)[name])(...args);
  }
  throw new Error(`AttributeError: object has no attribute '${name}'`);
}

function pyFmt(val: unknown, spec?: string): string {
  if (!spec) return pyStr(val);
  const floatMatch = spec.match(/^\.(\d+)f$/);
  if (floatMatch) {
    return Number(val).toFixed(Number(floatMatch[1]));
  }
  const padMatch = spec.match(/^([<>^]?)(\d+)$/);
  if (padMatch) {
    const [, align, widthStr] = padMatch;
    const w = Number(widthStr);
    const s = pyStr(val);
    if (align === '>') return s.padStart(w);
    if (align === '<') return s.padEnd(w);
    return typeof val === 'number' ? s.padStart(w) : s.padEnd(w);
  }
  return pyStr(val);
}

// ---------------------------------------------------------------------------
// Python Tokenizer & Compiler
// ---------------------------------------------------------------------------

type TokType =
  | 'NUM'
  | 'STR'
  | 'FSTR'
  | 'ID'
  | 'OP'
  | 'PUNC';

interface Tok {
  type: TokType;
  val: string;
}

const PY_OPS = [
  '//=','**=','+=','-=','*=','/=','%=',
  '//','**','==','!=','<=','>=','->',
];

function tokenizePyExpr(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '#') break;

    // f-string or raw string
    const isPrefixed =
      (ch === 'f' || ch === 'F' || ch === 'r' || ch === 'R') &&
      (src[i + 1] === '"' || src[i + 1] === "'");
    if (isPrefixed || ch === '"' || ch === "'") {
      const prefix = isPrefixed ? ch.toLowerCase() : '';
      if (isPrefixed) i++;
      const quote = src[i];
      const triple = src.slice(i, i + 3) === quote.repeat(3);
      i += triple ? 3 : 1;
      let val = '';
      let closed = false;
      while (i < src.length) {
        if (triple) {
          if (src.slice(i, i + 3) === quote.repeat(3)) {
            i += 3;
            closed = true;
            break;
          }
          val += src[i++];
        } else {
          if (src[i] === '\\' && i + 1 < src.length) {
            if (prefix === 'r') {
              val += src[i] + src[i + 1];
            } else {
              const esc = src[i + 1];
              const escMap: Record<string, string> = {
                n: '\n',
                t: '\t',
                r: '\r',
                '\\': '\\',
                "'": "'",
                '"': '"',
              };
              val += escMap[esc] ?? esc;
            }
            i += 2;
          } else if (src[i] === quote) {
            i++;
            closed = true;
            break;
          } else {
            val += src[i++];
          }
        }
      }
      if (!closed) throw new Error('SyntaxError: EOL while scanning string literal');
      toks.push({ type: prefix === 'f' ? 'FSTR' : 'STR', val });
      continue;
    }

    // Number
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      if (src[j] === '0' && (src[j + 1] === 'x' || src[j + 1] === 'X')) {
        j += 2;
        while (j < src.length && /[0-9a-fA-F_]/.test(src[j])) j++;
      } else {
        while (j < src.length && /[0-9_]/.test(src[j])) j++;
        if (src[j] === '.' && src[j + 1] !== '.') {
          j++;
          while (j < src.length && /[0-9_]/.test(src[j])) j++;
        }
        if ((src[j] === 'e' || src[j] === 'E') && /[0-9+\-]/.test(src[j + 1] || '')) {
          j++;
          if (src[j] === '+' || src[j] === '-') j++;
          while (j < src.length && /[0-9_]/.test(src[j])) j++;
        }
      }
      toks.push({ type: 'NUM', val: src.slice(i, j).replace(/_/g, '') });
      i = j;
      continue;
    }

    // Identifier / Keyword
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      toks.push({ type: 'ID', val: src.slice(i, j) });
      i = j;
      continue;
    }

    // Multi-char operators
    const multi = PY_OPS.find((op) => src.startsWith(op, i));
    if (multi) {
      toks.push({ type: 'OP', val: multi });
      i += multi.length;
      continue;
    }

    if ('+-*/%<>=!~&|^'.includes(ch)) {
      toks.push({ type: 'OP', val: ch });
      i++;
      continue;
    }

    if ('()[]{},:.;@'.includes(ch)) {
      toks.push({ type: 'PUNC', val: ch });
      i++;
      continue;
    }

    throw new Error(`SyntaxError: caractere inválido '${ch}'`);
  }
  return toks;
}

function compileFString(raw: string): string {
  const parts: string[] = [];
  let i = 0;
  let text = '';
  const flushText = () => {
    if (text) {
      parts.push(JSON.stringify(text));
      text = '';
    }
  };

  while (i < raw.length) {
    if (raw[i] === '{' && raw[i + 1] === '{') {
      text += '{';
      i += 2;
      continue;
    }
    if (raw[i] === '}' && raw[i + 1] === '}') {
      text += '}';
      i += 2;
      continue;
    }
    if (raw[i] === '{') {
      flushText();
      i++;
      let depth = 1;
      let inner = '';
      let inQ: string | null = null;
      while (i < raw.length && depth > 0) {
        const c = raw[i];
        if (inQ) {
          if (c === '\\' && i + 1 < raw.length) {
            inner += c + raw[i + 1];
            i += 2;
            continue;
          }
          if (c === inQ) inQ = null;
          inner += c;
          i++;
          continue;
        }
        if (c === '"' || c === "'") inQ = c;
        else if (c === '{') depth++;
        else if (c === '}') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        inner += c;
        i++;
      }
      if (depth !== 0) throw new Error("SyntaxError: f-string: expecting '}'");
      // Check top-level ':' format spec
      let exprPart = inner;
      let specPart = '';
      let d = 0;
      let q: string | null = null;
      for (let k = 0; k < inner.length; k++) {
        const c = inner[k];
        if (q) {
          if (c === '\\') { k++; continue; }
          if (c === q) q = null;
          continue;
        }
        if (c === '"' || c === "'") q = c;
        else if ('([{'.includes(c)) d++;
        else if (')]}'.includes(c)) d--;
        else if (c === ':' && d === 0) {
          exprPart = inner.slice(0, k);
          specPart = inner.slice(k + 1);
          break;
        }
      }
      const jsExpr = compilePyExpr(exprPart.trim());
      parts.push(`__fmt(${jsExpr}${specPart ? `, ${JSON.stringify(specPart)}` : ''})`);
      continue;
    }
    text += raw[i++];
  }
  flushText();
  return parts.length ? `(${parts.join(' + ')})` : '""';
}

class PyExprParser {
  private pos = 0;
  constructor(private toks: Tok[]) {}

  private peek(offset = 0): Tok | undefined {
    return this.toks[this.pos + offset];
  }

  private next(): Tok {
    const t = this.toks[this.pos];
    if (!t) throw new Error('SyntaxError: unexpected EOF while parsing');
    this.pos++;
    return t;
  }

  private match(type: TokType, val?: string): boolean {
    const t = this.peek();
    if (!t || t.type !== type) return false;
    if (val !== undefined && t.val !== val) return false;
    this.pos++;
    return true;
  }

  private expect(type: TokType, val?: string): Tok {
    const t = this.peek();
    if (!t || t.type !== type || (val !== undefined && t.val !== val)) {
      throw new Error(`SyntaxError: expected '${val ?? type}' near '${t?.val ?? 'EOF'}'`);
    }
    this.pos++;
    return t;
  }

  parseFullExpr(): string {
    const e = this.parseTernary();
    if (this.pos < this.toks.length) {
      throw new Error(`SyntaxError: unexpected token '${this.toks[this.pos].val}'`);
    }
    return e;
  }

  parseTupleOrExpr(): string {
    const first = this.parseTernary();
    if (!this.match('PUNC', ',')) return first;
    const items = [first];
    while (this.pos < this.toks.length) {
      items.push(this.parseTernary());
      if (!this.match('PUNC', ',')) break;
    }
    return `[${items.join(', ')}]`;
  }

  private parseTernary(): string {
    if (this.peek()?.type === 'ID' && this.peek()?.val === 'lambda') {
      return this.parseLambda();
    }
    const expr = this.parseOr();
    if (this.peek()?.type === 'ID' && this.peek()?.val === 'if') {
      this.next();
      const cond = this.parseOr();
      this.expect('ID', 'else');
      const alt = this.parseTernary();
      return `(__truthy(${cond}) ? (${expr}) : (${alt}))`;
    }
    return expr;
  }

  private parseLambda(): string {
    this.expect('ID', 'lambda');
    const params: string[] = [];
    while (this.peek() && !(this.peek()?.type === 'PUNC' && this.peek()?.val === ':')) {
      const id = this.expect('ID').val;
      params.push(id);
      if (!this.match('PUNC', ',')) break;
    }
    this.expect('PUNC', ':');
    const body = this.parseTernary();
    return `((${params.join(', ')}) => (${body}))`;
  }

  private parseOr(): string {
    let left = this.parseAnd();
    while (this.peek()?.type === 'ID' && this.peek()?.val === 'or') {
      this.next();
      const right = this.parseAnd();
      left = `((__t) => __truthy(__t) ? __t : (${right}))(${left})`;
    }
    return left;
  }

  private parseAnd(): string {
    let left = this.parseNot();
    while (this.peek()?.type === 'ID' && this.peek()?.val === 'and') {
      this.next();
      const right = this.parseNot();
      left = `((__t) => __truthy(__t) ? (${right}) : __t)(${left})`;
    }
    return left;
  }

  private parseNot(): string {
    if (this.peek()?.type === 'ID' && this.peek()?.val === 'not') {
      this.next();
      return `(!__truthy(${this.parseNot()}))`;
    }
    return this.parseComparison();
  }

  private isCompOp(): string | null {
    const t = this.peek();
    if (!t) return null;
    if (t.type === 'OP' && ['==', '!=', '<', '<=', '>', '>='].includes(t.val)) return t.val;
    if (t.type === 'ID' && t.val === 'in') return 'in';
    if (t.type === 'ID' && t.val === 'not' && this.peek(1)?.type === 'ID' && this.peek(1)?.val === 'in') {
      return 'not in';
    }
    if (t.type === 'ID' && t.val === 'is') {
      if (this.peek(1)?.type === 'ID' && this.peek(1)?.val === 'not') return 'is not';
      return 'is';
    }
    return null;
  }

  private parseComparison(): string {
    const first = this.parseAdd();
    const ops: { op: string; rhs: string }[] = [];
    while (true) {
      const op = this.isCompOp();
      if (!op) break;
      if (op === 'not in' || op === 'is not') {
        this.next();
        this.next();
      } else {
        this.next();
      }
      ops.push({ op, rhs: this.parseAdd() });
    }
    if (ops.length === 0) return first;

    const singleCmp = (l: string, op: string, r: string): string => {
      switch (op) {
        case '==': return `__eq(${l}, ${r})`;
        case '!=': return `(!__eq(${l}, ${r}))`;
        case 'in': return `__in(${l}, ${r})`;
        case 'not in': return `(!__in(${l}, ${r}))`;
        case 'is': return `(${l} === ${r})`;
        case 'is not': return `(${l} !== ${r})`;
        default: return `(${l} ${op} ${r})`;
      }
    };

    if (ops.length === 1) {
      return singleCmp(first, ops[0].op, ops[0].rhs);
    }

    // Chained comparison: a < b < c
    const vars = [`__c0 = ${first}`, ...ops.map((o, idx) => `__c${idx + 1} = ${o.rhs}`)];
    const checks = ops.map((o, idx) => singleCmp(`__c${idx}`, o.op, `__c${idx + 1}`));
    return `((() => { let ${vars.join(', ')}; return ${checks.join(' && ')}; })())`;
  }

  private parseAdd(): string {
    let left = this.parseMul();
    while (this.peek()?.type === 'OP' && (this.peek()?.val === '+' || this.peek()?.val === '-')) {
      const op = this.next().val;
      const right = this.parseMul();
      left = op === '+' ? `__add(${left}, ${right})` : `(${left} - ${right})`;
    }
    return left;
  }

  private parseMul(): string {
    let left = this.parseUnary();
    while (this.peek()?.type === 'OP' && ['*', '/', '//', '%'].includes(this.peek()!.val)) {
      const op = this.next().val;
      const right = this.parseUnary();
      if (op === '*') left = `__mul(${left}, ${right})`;
      else if (op === '/') left = `__div(${left}, ${right})`;
      else if (op === '//') left = `__floordiv(${left}, ${right})`;
      else left = `__mod(${left}, ${right})`;
    }
    return left;
  }

  private parseUnary(): string {
    const t = this.peek();
    if (t?.type === 'OP' && (t.val === '-' || t.val === '+')) {
      this.next();
      return `(${t.val}${this.parseUnary()})`;
    }
    return this.parsePower();
  }

  private parsePower(): string {
    const base = this.parsePostfix();
    if (this.peek()?.type === 'OP' && this.peek()?.val === '**') {
      this.next();
      const exp = this.parseUnary();
      return `Math.pow(${base}, ${exp})`;
    }
    return base;
  }

  private parsePostfix(): string {
    let expr = this.parseAtom();
    while (this.pos < this.toks.length) {
      if (this.match('PUNC', '.')) {
        const attr = this.expect('ID').val;
        if (this.match('PUNC', '(')) {
          const args = this.parseCallArgs();
          expr = `__method(${expr}, ${JSON.stringify(attr)}, [${args.join(', ')}])`;
        } else {
          expr = `${expr}.${attr}`;
        }
        continue;
      }
      if (this.match('PUNC', '(')) {
        const args = this.parseCallArgs();
        expr = `${expr}(${args.join(', ')})`;
        continue;
      }
      if (this.match('PUNC', '[')) {
        expr = this.parseSubscript(expr);
        continue;
      }
      break;
    }
    return expr;
  }

  private parseCallArgs(): string[] {
    const args: string[] = [];
    const kwargs: string[] = [];
    while (!this.match('PUNC', ')')) {
      // Check keyword argument name=value
      if (
        this.peek()?.type === 'ID' &&
        this.peek(1)?.type === 'OP' &&
        this.peek(1)?.val === '='
      ) {
        const key = this.next().val;
        this.next(); // =
        const val = this.parseTernary();
        kwargs.push(`${JSON.stringify(key)}: ${val}`);
      } else {
        args.push(this.parseTernary());
      }
      if (!this.match('PUNC', ',')) {
        this.expect('PUNC', ')');
        break;
      }
    }
    if (kwargs.length > 0) {
      args.push(`{ __pyKw: true, ${kwargs.join(', ')} }`);
    }
    return args;
  }

  private parseSubscript(target: string): string {
    let start = 'null';
    let stop = 'null';
    let step = 'null';

    if (!this.match('PUNC', ':')) {
      start = this.parseTernary();
      if (!this.match('PUNC', ':')) {
        this.expect('PUNC', ']');
        return `__get(${target}, ${start})`;
      }
    }

    // Já consumiu o primeiro ':'
    if (!(this.peek()?.type === 'PUNC' && (this.peek()?.val === ':' || this.peek()?.val === ']'))) {
      stop = this.parseTernary();
    }

    if (this.match('PUNC', ':')) {
      if (!(this.peek()?.type === 'PUNC' && this.peek()?.val === ']')) {
        step = this.parseTernary();
      }
    }

    this.expect('PUNC', ']');
    return `__slice(${target}, ${start}, ${stop}, ${step})`;
  }

  private parseAtom(): string {
    const t = this.next();
    if (t.type === 'NUM') return t.val;
    if (t.type === 'STR') return JSON.stringify(t.val);
    if (t.type === 'FSTR') return compileFString(t.val);
    if (t.type === 'ID') {
      if (t.val === 'True') return 'true';
      if (t.val === 'False') return 'false';
      if (t.val === 'None') return 'null';
      return t.val;
    }
    if (t.type === 'PUNC' && t.val === '(') {
      if (this.match('PUNC', ')')) return '[]';
      const first = this.parseTernary();
      if (this.match('PUNC', ',')) {
        const items = [first];
        while (!this.match('PUNC', ')')) {
          items.push(this.parseTernary());
          if (!this.match('PUNC', ',')) {
            this.expect('PUNC', ')');
            break;
          }
        }
        return `[${items.join(', ')}]`;
      }
      this.expect('PUNC', ')');
      return `(${first})`;
    }
    if (t.type === 'PUNC' && t.val === '[') {
      if (this.match('PUNC', ']')) return '[]';
      const first = this.parseTernary();
      // List comprehension: [expr for target in iter (if cond)?]
      if (this.peek()?.type === 'ID' && this.peek()?.val === 'for') {
        this.next();
        const target = this.parseCompTarget();
        this.expect('ID', 'in');
        const iter = this.parseOr();
        let cond = '';
        if (this.peek()?.type === 'ID' && this.peek()?.val === 'if') {
          this.next();
          cond = this.parseOr();
        }
        this.expect('PUNC', ']');
        return `((() => { const __res = []; for (const ${target} of __iter(${iter})) { __tick(); ${cond ? `if (__truthy(${cond})) ` : ''}__res.push(${first}); } return __res; })())`;
      }
      const items = [first];
      while (this.match('PUNC', ',')) {
        if (this.peek()?.type === 'PUNC' && this.peek()?.val === ']') break;
        items.push(this.parseTernary());
      }
      this.expect('PUNC', ']');
      return `[${items.join(', ')}]`;
    }
    if (t.type === 'PUNC' && t.val === '{') {
      if (this.match('PUNC', '}')) return '({})';
      const firstKey = this.parseTernary();
      if (this.match('PUNC', ':')) {
        const firstVal = this.parseTernary();
        const pairs = [`[${firstKey}]: ${firstVal}`];
        while (this.match('PUNC', ',')) {
          if (this.peek()?.type === 'PUNC' && this.peek()?.val === '}') break;
          const k = this.parseTernary();
          this.expect('PUNC', ':');
          const v = this.parseTernary();
          pairs.push(`[${k}]: ${v}`);
        }
        this.expect('PUNC', '}');
        return `({ ${pairs.join(', ')} })`;
      }
      // Set literal
      const items = [firstKey];
      while (this.match('PUNC', ',')) {
        if (this.peek()?.type === 'PUNC' && this.peek()?.val === '}') break;
        items.push(this.parseTernary());
      }
      this.expect('PUNC', '}');
      return `(new Set([${items.join(', ')}]))`;
    }
    throw new Error(`SyntaxError: unexpected token '${t.val}'`);
  }

  private parseCompTarget(): string {
    const names = [this.expect('ID').val];
    while (this.match('PUNC', ',')) {
      names.push(this.expect('ID').val);
    }
    return names.length === 1 ? names[0] : `[${names.join(', ')}]`;
  }
}

function compilePyExpr(expr: string, allowTuple = false): string {
  const toks = tokenizePyExpr(expr);
  if (toks.length === 0) throw new Error('SyntaxError: invalid syntax');
  const parser = new PyExprParser(toks);
  return allowTuple ? parser.parseTupleOrExpr() : parser.parseFullExpr();
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (quote) {
      cur += c;
      if (c === '\\' && i + 1 < str.length) {
        cur += str[++i];
      } else if (c === quote) {
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if ('([{'.includes(c)) {
      depth++;
      cur += c;
    } else if (')]}'.includes(c)) {
      depth--;
      cur += c;
    } else if (c === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function findTopLevelAssign(stmt: string): { lhs: string; op: string; rhs: string } | null {
  let depth = 0;
  let quote: string | null = null;
  const augOps = ['//=', '**=', '+=', '-=', '*=', '/=', '%='];
  for (let i = 0; i < stmt.length; i++) {
    const c = stmt[i];
    if (quote) {
      if (c === '\\' && i + 1 < stmt.length) { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if ('([{'.includes(c)) { depth++; continue; }
    if (')]}'.includes(c)) { depth--; continue; }
    if (depth !== 0) continue;

    for (const op of augOps) {
      if (stmt.startsWith(op, i)) {
        return { lhs: stmt.slice(0, i).trim(), op, rhs: stmt.slice(i + op.length).trim() };
      }
    }
    if (c === '=' && stmt[i + 1] !== '=' && !'<>!='.includes(stmt[i - 1] || '')) {
      return { lhs: stmt.slice(0, i).trim(), op: '=', rhs: stmt.slice(i + 1).trim() };
    }
  }
  return null;
}

function stripPyComment(line: string): string {
  let quote: string | null = null;
  let triple = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\' && i + 1 < line.length) { i++; continue; }
      if (triple) {
        if (line.slice(i, i + 3) === quote.repeat(3)) {
          quote = null;
          triple = false;
          i += 2;
        }
      } else if (c === quote) {
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      if (line.slice(i, i + 3) === c.repeat(3)) {
        quote = c;
        triple = true;
        i += 2;
      } else {
        quote = c;
      }
      continue;
    }
    if (c === '#') return line.slice(0, i);
  }
  return line;
}

interface LogicalLine {
  indent: number;
  text: string;
  lineNo: number;
}

function joinLogicalLines(source: string): LogicalLine[] {
  const rawLines = source.split(/\r?\n/);
  const result: LogicalLine[] = [];
  let buf = '';
  let startIndent = 0;
  let startLineNo = 1;
  let parenDepth = 0;

  const countParens = (s: string): number => {
    let q: string | null = null;
    let delta = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') { i++; continue; }
        if (c === q) q = null;
        continue;
      }
      if (c === '"' || c === "'") q = c;
      else if ('([{'.includes(c)) delta++;
      else if (')]}'.includes(c)) delta--;
    }
    return delta;
  };

  for (let idx = 0; idx < rawLines.length; idx++) {
    const expanded = rawLines[idx].replace(/\t/g, '    ');
    const clean = stripPyComment(expanded);
    const trimmed = clean.trim();
    if (!trimmed && parenDepth <= 0 && !buf) continue;

    if (!buf) {
      startIndent = clean.search(/\S|$/);
      startLineNo = idx + 1;
      buf = trimmed;
    } else if (trimmed) {
      buf += ' ' + trimmed;
    }

    parenDepth += countParens(trimmed);
    const lineCont = buf.endsWith('\\');
    if (lineCont) {
      buf = buf.slice(0, -1).trimEnd();
      continue;
    }
    if (parenDepth <= 0) {
      if (buf) result.push({ indent: startIndent, text: buf, lineNo: startLineNo });
      buf = '';
      parenDepth = 0;
    }
  }
  if (buf) result.push({ indent: startIndent, text: buf, lineNo: startLineNo });
  return result;
}

function compileBlock(
  lines: LogicalLine[],
  startIdx: number,
  expectedIndent: number,
): { js: string; nextIdx: number } {
  const out: string[] = [];
  let i = startIdx;

  while (i < lines.length) {
    const cur = lines[i];
    if (cur.indent < expectedIndent) break;
    if (cur.indent > expectedIndent) {
      throw new Error(`IndentationError: indentação inesperada na linha ${cur.lineNo}`);
    }

    const text = cur.text;

    if (text === 'pass' || text.startsWith('global ') || text.startsWith('nonlocal ')) {
      i++;
      continue;
    }
    if (text === 'break' || text === 'continue') {
      out.push(`${text};`);
      i++;
      continue;
    }
    if (text === 'return' || text.startsWith('return ')) {
      const expr = text.slice(6).trim();
      out.push(expr ? `return ${compilePyExpr(expr, true)};` : 'return null;');
      i++;
      continue;
    }

    // import / from ... import ...
    if (text.startsWith('import ') || text.startsWith('from ')) {
      out.push(compileImport(text, cur.lineNo));
      i++;
      continue;
    }

    // raise Error(...)
    if (text.startsWith('raise ')) {
      const expr = text.slice(6).trim();
      out.push(`throw new Error(String(${compilePyExpr(expr)}));`);
      i++;
      continue;
    }

    // if / elif / else
    if (/^if\b/.test(text) && text.endsWith(':')) {
      const cond = text.slice(2, -1).trim();
      const bodyStart = i + 1;
      if (bodyStart >= lines.length || lines[bodyStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'if' na linha ${cur.lineNo}`);
      }
      const child = compileBlock(lines, bodyStart, lines[bodyStart].indent);
      out.push(`if (__truthy(${compilePyExpr(cond)})) {\n${child.js}\n}`);
      i = child.nextIdx;

      while (i < lines.length && lines[i].indent === cur.indent) {
        const nextText = lines[i].text;
        if (/^elif\b/.test(nextText) && nextText.endsWith(':')) {
          const elifCond = nextText.slice(4, -1).trim();
          const bStart = i + 1;
          if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
            throw new Error(`IndentationError: bloco esperado após 'elif' na linha ${lines[i].lineNo}`);
          }
          const elifBody = compileBlock(lines, bStart, lines[bStart].indent);
          out[out.length - 1] += ` else if (__truthy(${compilePyExpr(elifCond)})) {\n${elifBody.js}\n}`;
          i = elifBody.nextIdx;
        } else if (/^else\s*:$/.test(nextText)) {
          const bStart = i + 1;
          if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
            throw new Error(`IndentationError: bloco esperado após 'else' na linha ${lines[i].lineNo}`);
          }
          const elseBody = compileBlock(lines, bStart, lines[bStart].indent);
          out[out.length - 1] += ` else {\n${elseBody.js}\n}`;
          i = elseBody.nextIdx;
          break;
        } else {
          break;
        }
      }
      continue;
    }

    // for ... in ...:
    const forMatch = text.match(/^for\s+(.+?)\s+in\s+(.+):$/);
    if (forMatch) {
      const [, rawTarget, rawIter] = forMatch;
      const targets = splitTopLevelCommas(rawTarget);
      const bStart = i + 1;
      if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'for' na linha ${cur.lineNo}`);
      }
      const body = compileBlock(lines, bStart, lines[bStart].indent);
      const iterJs = compilePyExpr(rawIter, true);
      if (targets.length === 1) {
        out.push(`for (var ${targets[0]} of __iter(${iterJs})) {\n__tick();\n${body.js}\n}`);
      } else {
        out.push(
          `for (var __loopItem of __iter(${iterJs})) {\n__tick();\n${targets
            .map((t, idx) => `var ${t} = __loopItem[${idx}];`)
            .join('\n')}\n${body.js}\n}`,
        );
      }
      i = body.nextIdx;
      continue;
    }

    // while ...:
    const whileMatch = text.match(/^while\s+(.+):$/);
    if (whileMatch) {
      const bStart = i + 1;
      if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'while' na linha ${cur.lineNo}`);
      }
      const body = compileBlock(lines, bStart, lines[bStart].indent);
      out.push(`while (__truthy(${compilePyExpr(whileMatch[1])})) {\n__tick();\n${body.js}\n}`);
      i = body.nextIdx;
      continue;
    }

    // def name(params):
    const defMatch = text.match(/^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->[^:]+)?\s*:$/);
    if (defMatch) {
      const [, fnName, rawParams] = defMatch;
      const params = rawParams.trim()
        ? splitTopLevelCommas(rawParams).map((p) => {
            const eq = p.indexOf('=');
            if (eq >= 0) {
              const pName = p.slice(0, eq).split(':')[0].trim();
              const defVal = compilePyExpr(p.slice(eq + 1).trim());
              return `${pName} = ${defVal}`;
            }
            return p.split(':')[0].trim();
          })
        : [];
      const bStart = i + 1;
      if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'def' na linha ${cur.lineNo}`);
      }
      const body = compileBlock(lines, bStart, lines[bStart].indent);
      out.push(`function ${fnName}(${params.join(', ')}) {\n__tick();\n${body.js}\n}`);
      i = body.nextIdx;
      continue;
    }

    // class Name:
    const classMatch = text.match(/^class\s+([A-Za-z_]\w*)(?:\([^)]*\))?\s*:$/);
    if (classMatch) {
      const clsName = classMatch[1];
      const bStart = i + 1;
      if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'class' na linha ${cur.lineNo}`);
      }
      const clsBody = compileBlock(lines, bStart, lines[bStart].indent);
      const fnNames: string[] = [];
      const fnRegex = /^function\s+([A-Za-z_]\w*)\(/gm;
      let m: RegExpExecArray | null;
      while ((m = fnRegex.exec(clsBody.js)) !== null) {
        fnNames.push(m[1]);
      }
      const bindMethods = fnNames
        .filter((n) => n !== '__init__')
        .map((n) => `  __self.${n} = function(...__ma) { return ${n}(__self, ...__ma); };`)
        .join('\n');
      const initCall = fnNames.includes('__init__') ? '  __init__(__self, ...__args);' : '';
      out.push(
        `function ${clsName}(...__args) {\n${clsBody.js}\n  var __self = {};\n${bindMethods}\n${initCall}\n  return __self;\n}`,
      );
      i = clsBody.nextIdx;
      continue;
    }

    // try: / except ...:
    if (/^try\s*:$/.test(text)) {
      const bStart = i + 1;
      if (bStart >= lines.length || lines[bStart].indent <= cur.indent) {
        throw new Error(`IndentationError: bloco esperado após 'try' na linha ${cur.lineNo}`);
      }
      const tryBody = compileBlock(lines, bStart, lines[bStart].indent);
      let code = `try {\n${tryBody.js}\n}`;
      i = tryBody.nextIdx;
      if (i < lines.length && lines[i].indent === cur.indent && /^except\b.*:$/.test(lines[i].text)) {
        const excMatch = lines[i].text.match(/^except\b(?:\s+\w+)?(?:\s+as\s+([A-Za-z_]\w*))?\s*:$/);
        const excVar = excMatch?.[1] || '__err';
        const ebStart = i + 1;
        const excBody = compileBlock(lines, ebStart, lines[ebStart].indent);
        code += ` catch (${excVar}) {\n${excBody.js}\n}`;
        i = excBody.nextIdx;
      }
      out.push(code);
      continue;
    }

    // Assignment / Augmented assignment
    const assign = findTopLevelAssign(text);
    if (assign) {
      out.push(compileAssign(assign.lhs, assign.op, assign.rhs));
      i++;
      continue;
    }

    // Expression statement
    out.push(`${compilePyExpr(text)};`);
    i++;
  }

  return { js: out.join('\n'), nextIdx: i };
}

function compileImport(text: string, lineNo: number): string {
  if (text.startsWith('import ')) {
    const mods = text.slice(7).split(',').map((m) => m.trim());
    return mods
      .map((m) => {
        const asMatch = m.match(/^(\S+)\s+as\s+([A-Za-z_]\w*)$/);
        const modName = asMatch ? asMatch[1] : m;
        const alias = asMatch ? asMatch[2] : modName.split('.')[0];
        return `var ${alias} = __import(${JSON.stringify(modName)});`;
      })
      .join('\n');
  }
  const fromMatch = text.match(/^from\s+(\S+)\s+import\s+(.+)$/);
  if (!fromMatch) throw new Error(`SyntaxError: import inválido na linha ${lineNo}`);
  const [, modName, rawNames] = fromMatch;
  if (rawNames.trim() === '*') {
    return `Object.assign(globalThis, {}); var __mod_${modName} = __import(${JSON.stringify(modName)});`;
  }
  const names = rawNames.split(',').map((n) => n.trim());
  return [
    `var __mod = __import(${JSON.stringify(modName)});`,
    ...names.map((n) => {
      const asMatch = n.match(/^(\S+)\s+as\s+([A-Za-z_]\w*)$/);
      const orig = asMatch ? asMatch[1] : n;
      const alias = asMatch ? asMatch[2] : orig;
      return `var ${alias} = __mod[${JSON.stringify(orig)}];`;
    }),
  ].join('\n');
}

function compileAssign(lhs: string, op: string, rhs: string): string {
  const rhsJs = compilePyExpr(rhs, true);
  if (op === '=') {
    // Subscript assignment: a[idx] = val
    const subMatch = lhs.match(/^(.+)\[([^\]]+)\]$/);
    if (subMatch) {
      const objJs = compilePyExpr(subMatch[1].trim());
      const idxJs = compilePyExpr(subMatch[2].trim());
      return `__set(${objJs}, ${idxJs}, ${rhsJs});`;
    }
    // Tuple unpacking: a, b = 1, 2
    const targets = splitTopLevelCommas(lhs);
    if (targets.length > 1) {
      return `var __unpack = __iter(${rhsJs});\n${targets
        .map((t, idx) => (t.includes('.') ? `${t} = __unpack[${idx}];` : `var ${t} = __unpack[${idx}];`))
        .join('\n')}`;
    }
    return lhs.includes('.') ? `${lhs} = ${rhsJs};` : `var ${lhs} = ${rhsJs};`;
  }

  // Augmented: +=, -=, *=, /=, //=, %=, **=
  const subMatch = lhs.match(/^(.+)\[([^\]]+)\]$/);
  const helperMap: Record<string, string> = {
    '+=': '__add',
    '-=': '((a, b) => a - b)',
    '*=': '__mul',
    '/=': '__div',
    '//=': '__floordiv',
    '%=': '__mod',
    '**=': 'Math.pow',
  };
  const fn = helperMap[op];
  if (subMatch) {
    const objJs = compilePyExpr(subMatch[1].trim());
    const idxJs = compilePyExpr(subMatch[2].trim());
    return `(() => { var __o = ${objJs}; var __k = ${idxJs}; __set(__o, __k, ${fn}(__get(__o, __k), ${rhsJs})); })();`;
  }
  return `${lhs} = ${fn}(${lhs}, ${rhsJs});`;
}

function createStdLibModules(out: string[]) {
  const modules: Record<string, Record<string, unknown>> = {
    math: {
      pi: Math.PI,
      e: Math.E,
      tau: Math.PI * 2,
      inf: Infinity,
      nan: NaN,
      sqrt: Math.sqrt,
      pow: Math.pow,
      abs: Math.abs,
      fabs: Math.abs,
      floor: Math.floor,
      ceil: Math.ceil,
      round: Math.round,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      asin: Math.asin,
      acos: Math.acos,
      atan: Math.atan,
      atan2: Math.atan2,
      log: Math.log,
      log10: Math.log10,
      log2: Math.log2,
      exp: Math.exp,
      degrees: (r: number) => (r * 180) / Math.PI,
      radians: (d: number) => (d * Math.PI) / 180,
      factorial: (n: number) => {
        if (n < 0 || !Number.isInteger(n)) throw new Error('ValueError: factorial() invalid');
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
      },
      gcd: (a: number, b: number) => {
        let x = Math.abs(a);
        let y = Math.abs(b);
        while (y) { const t = y; y = x % y; x = t; }
        return x;
      },
    },
    random: {
      random: () => Math.random(),
      randint: (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a,
      randrange: (a: number, b?: number) =>
        b === undefined ? Math.floor(Math.random() * a) : Math.floor(Math.random() * (b - a)) + a,
      choice: (arr: unknown[]) => arr[Math.floor(Math.random() * arr.length)],
      shuffle: (arr: unknown[]) => {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return null;
      },
      uniform: (a: number, b: number) => a + Math.random() * (b - a),
    },
    json: {
      dumps: (obj: unknown) => JSON.stringify(obj),
      loads: (s: string) => JSON.parse(s),
    },
    datetime: {
      datetime: {
        now: () => new Date().toISOString().replace('T', ' ').slice(0, 19),
        today: () => new Date().toISOString().slice(0, 10),
      },
      date: {
        today: () => new Date().toISOString().slice(0, 10),
      },
    },
    time: {
      time: () => Date.now() / 1000,
      sleep: (sec: number) => {
        out.push(`[time.sleep(${sec}s) concluído]`);
      },
    },
    os: {
      name: 'posix',
      getcwd: () => '/home/ubuntu',
      environ: { USER: 'ubuntu', HOME: '/home/ubuntu', SHELL: '/bin/bash' },
    },
    sys: {
      version: '3.14.3 (Ubuntu 26.04.1 LTS Mobile)',
      platform: 'linux-ios-arm64',
      argv: ['script.py'],
    },
    re: {
      findall: (pattern: string, text: string) => text.match(new RegExp(pattern, 'g')) ?? [],
      sub: (pattern: string, repl: string, text: string) =>
        text.replace(new RegExp(pattern, 'g'), repl),
      search: (pattern: string, text: string) => {
        const m = text.match(new RegExp(pattern));
        return m ? { group: () => m[0] } : null;
      },
    },
  };
  return (name: string) => {
    const mod = modules[name];
    if (!mod) throw new Error(`ModuleNotFoundError: No module named '${name}'`);
    return mod;
  };
}

export function runPython(source: string, stdin = ''): { output: string; isError: boolean } {
  const out: string[] = [];
  const stdinLines = stdin ? stdin.split(/\r?\n/) : [];
  let stdinCursor = 0;
  try {
    const lines = joinLogicalLines(source);
    if (lines.length === 0) {
      return { output: '', isError: false };
    }
    const { js } = compileBlock(lines, 0, lines[0].indent);

    let ticks = 0;
    const __tick = () => {
      if (++ticks > 10000) {
        throw new Error('RuntimeError: limite de 10.000 iterações atingido (possível loop infinito)');
      }
    };

    const print = (...rawArgs: unknown[]) => {
      let sep = ' ';
      let end = '\n';
      const args = [...rawArgs];
      const last = args[args.length - 1];
      if (last && typeof last === 'object' && (last as { __pyKw?: boolean }).__pyKw) {
        const kw = args.pop() as Record<string, unknown>;
        if ('sep' in kw) sep = kw.sep === null ? ' ' : String(kw.sep);
        if ('end' in kw) end = kw.end === null ? '\n' : String(kw.end);
      }
      const rendered = args.map((a) => pyStr(a)).join(sep);
      if (end === '\n') {
        out.push(rendered);
      } else {
        const full = rendered + end;
        if (out.length === 0) out.push(full);
        else out[out.length - 1] += full;
      }
    };

    const len = (x: unknown): number => {
      if (typeof x === 'string' || Array.isArray(x)) return x.length;
      if (x instanceof Set || x instanceof Map) return x.size;
      if (x && typeof x === 'object') return Object.keys(x as object).length;
      throw new TypeError(`TypeError: object of type '${typeof x}' has no len()`);
    };

    const range = (a: number, b?: number, step = 1): number[] => {
      const start = b === undefined ? 0 : a;
      const stop = b === undefined ? a : b;
      if (step === 0) throw new Error('ValueError: range() arg 3 must not be zero');
      const res: number[] = [];
      if (step > 0) {
        for (let i = start; i < stop && res.length < 10000; i += step) res.push(i);
      } else {
        for (let i = start; i > stop && res.length < 10000; i += step) res.push(i);
      }
      return res;
    };

    const pyRound = (n: number, digits = 0) => {
      const f = Math.pow(10, digits);
      return Math.round(n * f) / f;
    };

    const pyInt = (v: unknown) => {
      const n = Number.parseInt(String(v), 10);
      if (Number.isNaN(n)) throw new Error(`ValueError: invalid literal for int(): ${pyRepr(v)}`);
      return n;
    };

    const pyFloat = (v: unknown) => {
      const n = Number.parseFloat(String(v));
      if (Number.isNaN(n)) throw new Error(`ValueError: could not convert string to float: ${pyRepr(v)}`);
      return n;
    };

    const pySum = (it: unknown, start = 0) =>
      pyIter(it).reduce<number>((acc, x) => acc + Number(x), start);

    const pyMin = (...args: unknown[]) => {
      const arr = args.length === 1 ? pyIter(args[0]) : args;
      if (arr.length === 0) throw new Error('ValueError: min() arg is an empty sequence');
      return Math.min(...arr.map(Number));
    };

    const pyMax = (...args: unknown[]) => {
      const arr = args.length === 1 ? pyIter(args[0]) : args;
      if (arr.length === 0) throw new Error('ValueError: max() arg is an empty sequence');
      return Math.max(...arr.map(Number));
    };

    const pySorted = (it: unknown, kw?: { __pyKw?: boolean; reverse?: boolean }) => {
      const arr = [...pyIter(it)].sort((a, b) => {
        if (typeof a === 'number' && typeof b === 'number') return a - b;
        return String(a).localeCompare(String(b));
      });
      if (kw?.__pyKw && kw.reverse) arr.reverse();
      return arr;
    };

    const enumerate = (it: unknown, start = 0) =>
      pyIter(it).map((v, idx) => [start + idx, v]);

    const zip = (...iters: unknown[]) => {
      const arrays = iters.map(pyIter);
      const n = Math.min(...arrays.map((a) => a.length));
      const res: unknown[][] = [];
      for (let i = 0; i < n; i++) res.push(arrays.map((a) => a[i]));
      return res;
    };

    const input = (prompt = '') => {
      if (prompt) out.push(String(prompt));
      if (stdinCursor < stdinLines.length) {
        return stdinLines[stdinCursor++];
      }
      return '';
    };

    const pyType = (v: unknown) => {
      if (v === null) return "<class 'NoneType'>";
      if (typeof v === 'boolean') return "<class 'bool'>";
      if (typeof v === 'number') return Number.isInteger(v) ? "<class 'int'>" : "<class 'float'>";
      if (typeof v === 'string') return "<class 'str'>";
      if (Array.isArray(v)) return "<class 'list'>";
      if (v instanceof Set) return "<class 'set'>";
      return "<class 'dict'>";
    };

    const runtime = {
      __tick,
      __truthy: pyTruthy,
      __eq: pyEq,
      __in: pyIn,
      __add: pyAdd,
      __mul: pyMul,
      __div: pyDiv,
      __floordiv: pyFloorDiv,
      __mod: pyMod,
      __get: pyGet,
      __set: pySet,
      __slice: pySlice,
      __iter: pyIter,
      __method: pyMethod,
      __fmt: pyFmt,
      __import: createStdLibModules(out),
      print,
      len,
      range,
      int: pyInt,
      float: pyFloat,
      str: pyStr,
      bool: pyTruthy,
      abs: Math.abs,
      round: pyRound,
      min: pyMin,
      max: pyMax,
      sum: pySum,
      sorted: pySorted,
      reversed: (it: unknown) => [...pyIter(it)].reverse(),
      enumerate,
      zip,
      list: (it?: unknown) => (it === undefined ? [] : [...pyIter(it)]),
      tuple: (it?: unknown) => (it === undefined ? [] : [...pyIter(it)]),
      set: (it?: unknown) => new Set(it === undefined ? [] : pyIter(it)),
      dict: (it?: unknown) => (it && typeof it === 'object' ? { ...(it as object) } : {}),
      type: pyType,
      chr: (code: number) => String.fromCharCode(code),
      ord: (ch: string) => String(ch).charCodeAt(0),
      pow: Math.pow,
      divmod: (a: number, b: number) => [pyFloorDiv(a, b), pyMod(a, b)],
      any: (it: unknown) => pyIter(it).some(pyTruthy),
      all: (it: unknown) => pyIter(it).every(pyTruthy),
      input,
    };

    const paramNames = Object.keys(runtime);
    const paramVals = Object.values(runtime);
    const fn = new Function(...paramNames, `"use strict";\n${js}`);
    fn(...paramVals);

    return { output: out.join('\n'), isError: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const partial = out.length ? out.join('\n') + '\n' : '';
    return { output: `${partial}Traceback (Ubuntu Python):\n  ${msg}`, isError: true };
  }
}

// ---------------------------------------------------------------------------
// JavaScript / TypeScript Runner
// ---------------------------------------------------------------------------

function formatJsVal(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || v === null || v === undefined) {
    return String(v);
  }
  if (typeof v === 'function') return `[Function: ${v.name || 'anonymous'}]`;
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function stripBasicTypeScript(source: string): string {
  return source
    .replace(/^\s*export\s+(?=function|const|let|var|class)/gm, '')
    .replace(/^\s*(?:export\s+)?interface\s+\w+[^{]*\{[\s\S]*?\}\s*$/gm, '')
    .replace(/^\s*(?:export\s+)?type\s+\w+\s*=[^;]+;\s*$/gm, '')
    .replace(/(\b(?:const|let|var)\s+\w+)\s*:\s*[^=;\n]+(?==)/g, '$1 ')
    .replace(/(\b\w+)\s*:\s*(?:string|number|boolean|any|unknown|void|never|object)(?:\[\])?(?=[,)])/g, '$1')
    .replace(/\)\s*:\s*(?:string|number|boolean|any|unknown|void|never|object)(?:\[\])?\s*\{/g, ') {');
}

export function runJavaScript(
  source: string,
  stripTsTypes = false,
): { output: string; isError: boolean } {
  const logs: string[] = [];
  let hasError = false;
  const fakeConsole = {
    log: (...args: unknown[]) => logs.push(args.map(formatJsVal).join(' ')),
    info: (...args: unknown[]) => logs.push(args.map(formatJsVal).join(' ')),
    warn: (...args: unknown[]) => logs.push(`[warn] ${args.map(formatJsVal).join(' ')}`),
    error: (...args: unknown[]) => {
      hasError = true;
      logs.push(`[error] ${args.map(formatJsVal).join(' ')}`);
    },
    table: (data: unknown) => logs.push(formatJsVal(data)),
  };

  try {
    const code = stripTsTypes ? stripBasicTypeScript(source) : source;
    const fn = new Function('console', 'Math', 'JSON', 'Date', `"use strict";\n${code}`);
    const ret = fn(fakeConsole, Math, JSON, Date);
    if (logs.length === 0 && ret !== undefined) {
      logs.push(formatJsVal(ret));
    }
    return { output: logs.join('\n'), isError: hasError };
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const partial = logs.length ? logs.join('\n') + '\n' : '';
    return { output: `${partial}${msg}`, isError: true };
  }
}

// ---------------------------------------------------------------------------
// Local SQLite-like SQL Engine (Offline)
// ---------------------------------------------------------------------------

type SqlVal = string | number | null;
type SqlRow = Record<string, SqlVal>;

function splitSqlStatements(source: string): string[] {
  const cleaned = source.replace(/--[^\r\n]*/g, '');
  const stmts: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === ';') {
      if (cur.trim()) stmts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) stmts.push(cur.trim());
  return stmts;
}

function parseSqlLiteral(tok: string): SqlVal {
  const t = tok.trim();
  if (/^null$/i.test(t)) return null;
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.slice(1, -1);
  }
  const n = Number(t);
  return Number.isNaN(n) ? t : n;
}

function splitSqlArgs(str: string): string[] {
  const res: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === '(') {
      depth++;
      cur += ch;
    } else if (ch === ')') {
      depth--;
      cur += ch;
    } else if (ch === ',' && depth === 0) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) res.push(cur.trim());
  return res;
}

function matchSqlWhere(row: SqlRow, whereExpr?: string): boolean {
  if (!whereExpr) return true;
  const parts = whereExpr.split(/\s+AND\s+/i);
  for (const part of parts) {
    const m = part.trim().match(/^([A-Za-z_]\w*)\s*(=|!=|<>|<=|>=|<|>|LIKE)\s*(.+)$/i);
    if (!m) throw new Error(`Expressão WHERE não suportada localmente: ${part}`);
    const [, col, rawOp, rhsRaw] = m;
    const val = row[col];
    const rhs = parseSqlLiteral(rhsRaw);
    const op = rawOp.toUpperCase();
    if (op === '=') {
      if (val !== rhs) return false;
    } else if (op === '!=' || op === '<>') {
      if (val === rhs) return false;
    } else if (op === '<') {
      if (!(Number(val) < Number(rhs))) return false;
    } else if (op === '<=') {
      if (!(Number(val) <= Number(rhs))) return false;
    } else if (op === '>') {
      if (!(Number(val) > Number(rhs))) return false;
    } else if (op === '>=') {
      if (!(Number(val) >= Number(rhs))) return false;
    } else if (op === 'LIKE') {
      const pattern = String(rhs ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
      if (!new RegExp(`^${pattern}$`, 'i').test(String(val ?? ''))) return false;
    }
  }
  return true;
}

function formatAsciiTable(cols: string[], rows: SqlRow[]): string {
  if (cols.length === 0) return '(0 colunas)';
  const widths = cols.map((c) =>
    Math.max(c.length, ...rows.map((r) => String(r[c] ?? 'NULL').length)),
  );
  const sep = '+-' + widths.map((w) => '-'.repeat(w)).join('-+-') + '-+';
  const hdr = '| ' + cols.map((c, i) => c.padEnd(widths[i])).join(' | ') + ' |';
  const body = rows.map(
    (r) => '| ' + cols.map((c, i) => String(r[c] ?? 'NULL').padEnd(widths[i])).join(' | ') + ' |',
  );
  return [sep, hdr, sep, ...body, sep].join('\n');
}

export function runSqlLocal(source: string): { output: string; isError: boolean; needsRemote?: boolean } {
  const tables: Record<string, { cols: string[]; rows: SqlRow[] }> = {};
  const outputs: string[] = [];

  try {
    const stmts = splitSqlStatements(source);
    if (stmts.length === 0) return { output: '', isError: false };

    for (const stmt of stmts) {
      const upper = stmt.trim().toUpperCase();

      if (/^CREATE\s+TABLE\s+/i.test(stmt)) {
        const m = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)\s*\(([\s\S]+)\)$/i);
        if (!m) return { output: `SQL Syntax Error em CREATE TABLE: ${stmt}`, isError: true };
        const [, tName, colsBody] = m;
        const cols = splitSqlArgs(colsBody).map((def) => def.trim().split(/\s+/)[0]);
        tables[tName] = { cols, rows: [] };
        continue;
      }

      if (/^INSERT\s+INTO\s+/i.test(stmt)) {
        const m = stmt.match(
          /^INSERT\s+INTO\s+([A-Za-z_]\w*)\s*(?:\(([^)]+)\))?\s*VALUES\s*\(([\s\S]+)\)$/i,
        );
        if (!m) return { output: `SQL Syntax Error em INSERT: ${stmt}`, isError: true };
        const [, tName, explicitCols, valsBody] = m;
        const tbl = tables[tName];
        if (!tbl) throw new Error(`Tabela inexistente: ${tName}`);
        const targetCols = explicitCols
          ? splitSqlArgs(explicitCols).map((c) => c.trim())
          : tbl.cols;
        const vals = splitSqlArgs(valsBody).map(parseSqlLiteral);
        const row: SqlRow = {};
        for (const c of tbl.cols) row[c] = null;
        targetCols.forEach((c, idx) => {
          row[c] = vals[idx] ?? null;
        });
        tbl.rows.push(row);
        continue;
      }

      if (/^SELECT\s+/i.test(stmt)) {
        if (/\bJOIN\b|\bGROUP\s+BY\b|\bUNION\b/i.test(upper)) {
          return {
            output: 'Consulta SQL avançada requer SQLite 3.46 real (online).',
            isError: true,
            needsRemote: true,
          };
        }
        const m = stmt.match(
          /^SELECT\s+([\s\S]+?)\s+FROM\s+([A-Za-z_]\w*)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([A-Za-z_]\w*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i,
        );
        if (!m) {
          return {
            output: `SQL não suportado offline: ${stmt}`,
            isError: true,
            needsRemote: true,
          };
        }
        const [, rawCols, tName, whereExpr, orderCol, orderDir, limitStr] = m;
        const tbl = tables[tName];
        if (!tbl) throw new Error(`no such table: ${tName}`);

        let filtered = tbl.rows.filter((r) => matchSqlWhere(r, whereExpr));
        if (orderCol) {
          const dir = orderDir?.toUpperCase() === 'DESC' ? -1 : 1;
          filtered = [...filtered].sort((a, b) => {
            const va = a[orderCol];
            const vb = b[orderCol];
            if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
            return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
          });
        }
        if (limitStr) filtered = filtered.slice(0, Number(limitStr));

        const colExprs = splitSqlArgs(rawCols);
        const isAggregate = colExprs.some((e) => /^(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(e.trim()));
        if (isAggregate) {
          const aggRow: SqlRow = {};
          const outCols: string[] = [];
          for (const expr of colExprs) {
            const aggMatch = expr
              .trim()
              .match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*([^)]+)\s*\)(?:\s+AS\s+([A-Za-z_]\w*))?$/i);
            if (!aggMatch) throw new Error(`Agregação inválida: ${expr}`);
            const [, fnNameRaw, argRaw, alias] = aggMatch;
            const fnName = fnNameRaw.toUpperCase();
            const label = alias || `${fnName}(${argRaw.trim()})`;
            outCols.push(label);
            if (fnName === 'COUNT') {
              aggRow[label] =
                argRaw.trim() === '*'
                  ? filtered.length
                  : filtered.filter((r) => r[argRaw.trim()] !== null).length;
            } else {
              const nums = filtered.map((r) => Number(r[argRaw.trim()])).filter((n) => !Number.isNaN(n));
              if (fnName === 'SUM') aggRow[label] = nums.reduce((a, b) => a + b, 0);
              else if (fnName === 'AVG')
                aggRow[label] = nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : 0;
              else if (fnName === 'MIN') aggRow[label] = nums.length ? Math.min(...nums) : null;
              else if (fnName === 'MAX') aggRow[label] = nums.length ? Math.max(...nums) : null;
            }
          }
          outputs.push(formatAsciiTable(outCols, [aggRow]));
        } else {
          const outCols =
            colExprs.length === 1 && colExprs[0] === '*'
              ? tbl.cols
              : colExprs.map((c) => c.trim().split(/\s+AS\s+/i).pop()!.trim());
          outputs.push(formatAsciiTable(outCols, filtered));
        }
        continue;
      }

      if (/^UPDATE\s+/i.test(stmt)) {
        const m = stmt.match(/^UPDATE\s+([A-Za-z_]\w*)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
        if (!m) throw new Error(`SQL Syntax Error em UPDATE: ${stmt}`);
        const [, tName, setClause, whereExpr] = m;
        const tbl = tables[tName];
        if (!tbl) throw new Error(`no such table: ${tName}`);
        const assignments = splitSqlArgs(setClause).map((a) => {
          const eq = a.indexOf('=');
          return { col: a.slice(0, eq).trim(), val: parseSqlLiteral(a.slice(eq + 1)) };
        });
        let changed = 0;
        for (const r of tbl.rows) {
          if (matchSqlWhere(r, whereExpr)) {
            for (const a of assignments) r[a.col] = a.val;
            changed++;
          }
        }
        outputs.push(`(${changed} linha(s) atualizada(s))`);
        continue;
      }

      if (/^DELETE\s+FROM\s+/i.test(stmt)) {
        const m = stmt.match(/^DELETE\s+FROM\s+([A-Za-z_]\w*)(?:\s+WHERE\s+([\s\S]+))?$/i);
        if (!m) throw new Error(`SQL Syntax Error em DELETE: ${stmt}`);
        const [, tName, whereExpr] = m;
        const tbl = tables[tName];
        if (!tbl) throw new Error(`no such table: ${tName}`);
        const before = tbl.rows.length;
        tbl.rows = tbl.rows.filter((r) => !matchSqlWhere(r, whereExpr));
        outputs.push(`(${before - tbl.rows.length} linha(s) removida(s))`);
        continue;
      }

      return {
        output: `Comando SQL requer SQLite 3.46 real: ${stmt}`,
        isError: true,
        needsRemote: true,
      };
    }

    return {
      output: outputs.join('\n\n') || '(SQLite local: comandos executados com sucesso)',
      isError: false,
    };
  } catch (err) {
    return {
      output: `SQLite Error: ${err instanceof Error ? err.message : String(err)}`,
      isError: true,
    };
  }
}

// ---------------------------------------------------------------------------
// Unified Runner for Editor & VS Code (Sync + Universal Async)
// ---------------------------------------------------------------------------

export function runCodeSource(
  filePath: string,
  source: string,
  runBash: (script: string) => string,
  stdin = '',
): CodeRunResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const lang = detectLanguage(filePath, source);

  const elapsed = () =>
    Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));

  if (lang === 'python') {
    const res = runPython(source, stdin);
    return {
      output: res.output || '(Python executado com sucesso — sem saída no console)',
      isError: res.isError,
      exitCode: res.isError ? 1 : 0,
      durationMs: elapsed(),
      language: 'Python 3.14 (Local)',
    };
  }

  if (lang === 'javascript' || lang === 'typescript') {
    const res = runJavaScript(source, lang === 'typescript');
    return {
      output: res.output || '(Node/JS executado com sucesso — sem saída no console)',
      isError: res.isError,
      exitCode: res.isError ? 1 : 0,
      durationMs: elapsed(),
      language: lang === 'typescript' ? 'TypeScript (Local)' : 'JavaScript (Local)',
    };
  }

  if (lang === 'sql') {
    const res = runSqlLocal(source);
    return {
      output: res.output,
      isError: res.isError,
      exitCode: res.isError ? 1 : 0,
      durationMs: elapsed(),
      language: 'SQLite Local',
    };
  }

  if (lang === 'bash') {
    const out = runBash(source);
    return {
      output: out || '(Bash concluído com código 0 — sem saída)',
      isError: false,
      exitCode: 0,
      durationMs: elapsed(),
      language: 'Bash 5.3',
    };
  }

  if (lang === 'html') {
    return {
      output: 'Preview HTML renderizado abaixo.',
      isError: false,
      exitCode: 0,
      durationMs: elapsed(),
      language: 'HTML5',
      isHtmlPreview: true,
      htmlContent: source,
    };
  }

  return {
    output: `Formato não executável no modo offline (${filePath || 'sem extensão'}).\nUse o modo "Auto (Local + Linux Real)" para compilar C, C++, Java, Go, Rust, C#, PHP, Ruby, Lua, Swift, etc.`,
    isError: true,
    exitCode: 1,
    durationMs: elapsed(),
    language: 'Texto',
  };
}

export async function executeCodeUniversal(options: {
  filePath: string;
  source: string;
  stdin?: string;
  mode: 'auto' | 'cloud' | 'local';
  customServerUrl?: string;
  languageId?: string;
  runBash: (script: string) => string;
}): Promise<CodeRunResult> {
  const { filePath, source, stdin = '', mode, customServerUrl, languageId, runBash } = options;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));

  const localLang = detectLanguage(filePath, source);

  // HTML sempre renderiza localmente no WebKit do Ubuntu
  if (localLang === 'html') {
    return runCodeSource(filePath, source, runBash, stdin);
  }

  const remoteSpec =
    (languageId ? findLanguageById(languageId) : null) ?? findLanguageByPath(filePath, source);

  // Bash sempre modifica o VFS local quando no modo auto ou local
  if (localLang === 'bash' && mode !== 'cloud') {
    return runCodeSource(filePath, source, runBash, stdin);
  }

  // Python WASM real offline quando já estiver carregado em memória
  if (localLang === 'python' && mode !== 'cloud' && isPyodideReady()) {
    const wasmRes = await runPythonWasm(source, stdin);
    return {
      output: wasmRes.output,
      isError: wasmRes.isError,
      exitCode: wasmRes.isError ? 1 : 0,
      durationMs: elapsed(),
      language: 'Python 3.12 (WASM Offline)',
    };
  }

  if (mode === 'local') {
    return runCodeSource(filePath, source, runBash, stdin);
  }

  // Modo 'auto': JS local direto; Python & SQL tentam local e promovem para Linux Real se precisar; compiladas vão para Linux Real
  if (mode === 'auto') {
    if (localLang === 'javascript' && !stdin.trim()) {
      return runCodeSource(filePath, source, runBash, stdin);
    }
    if (localLang === 'python') {
      const pyRes = runPython(source, stdin);
      if (!pyRes.isError) {
        return {
          output: pyRes.output || '(Python executado com sucesso — sem saída no console)',
          isError: false,
          exitCode: 0,
          durationMs: elapsed(),
          language: 'Python 3.14 (Local)',
        };
      }
      // Se erro for módulo ausente ou sintaxe não coberta offline, tenta no CPython Linux real
      const shouldTryCloud =
        /ModuleNotFoundError|SyntaxError|IndentationError/i.test(pyRes.output) && remoteSpec;
      if (!shouldTryCloud) {
        return {
          output: pyRes.output,
          isError: true,
          exitCode: 1,
          durationMs: elapsed(),
          language: 'Python 3.14 (Local)',
        };
      }
    }
    if (localLang === 'sql') {
      const sqlRes = runSqlLocal(source);
      if (!sqlRes.needsRemote) {
        return {
          output: sqlRes.output,
          isError: sqlRes.isError,
          exitCode: sqlRes.isError ? 1 : 0,
          durationMs: elapsed(),
          language: 'SQLite Local',
        };
      }
    }
  }

  if (!remoteSpec) {
    return runCodeSource(filePath, source, runBash, stdin);
  }

  const remoteRes = await runRemoteCompiler({
    language: remoteSpec,
    source,
    stdin,
    customEndpoint: customServerUrl,
  });

  if (remoteRes.networkError) {
    // Fallback offline se possível
    if (remoteSpec.hasOfflineFallback) {
      const fallback = runCodeSource(filePath, source, runBash, stdin);
      return {
        ...fallback,
        output: `[Offline — usando motor local]\n${fallback.output}`,
        durationMs: elapsed(),
      };
    }
    return {
      output: `Sem conexão com o compilador Linux (${remoteRes.networkError}).\nConecte à internet ou configure um servidor próprio em Ajustes -> Compiladores para rodar ${remoteSpec.label}.`,
      isError: true,
      exitCode: 1,
      durationMs: elapsed(),
      language: remoteSpec.runtimeLabel,
    };
  }

  return {
    output: remoteRes.output,
    isError: remoteRes.isError,
    exitCode: remoteRes.exitCode,
    durationMs: elapsed(),
    language: remoteRes.engineLabel,
  };
}
