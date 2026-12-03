export interface DiffLine {
  type: 'same' | 'add' | 'remove';
  oldLine?: number;
  newLine?: number;
  text: string;
}

/** Line-by-line LCS diff for DevTools and Git Visual. */
export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');

  // Guard huge inputs against O(N*M) memory blowup
  if (a.length * b.length > 160000) {
    const out: DiffLine[] = [];
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) {
        out.push({ type: 'same', oldLine: i + 1, newLine: i + 1, text: a[i] ?? '' });
      } else {
        if (a[i] !== undefined) out.push({ type: 'remove', oldLine: i + 1, text: a[i] });
        if (b[i] !== undefined) out.push({ type: 'add', newLine: i + 1, text: b[i] });
      }
    }
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'remove', oldLine: i + 1, text: a[i] });
      i++;
    } else {
      out.push({ type: 'add', newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: 'remove', oldLine: i + 1, text: a[i] });
    i++;
  }
  while (j < n) {
    out.push({ type: 'add', newLine: j + 1, text: b[j] });
    j++;
  }
  return out;
}

function formatYamlScalar(val: unknown): string {
  if (val === null) return 'null';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  const str = String(val);
  if (str === '') return '""';
  if (/[:#\-\[\]{},&*!|>'"%@`\n]|^\s|\s$/.test(str) || str === 'true' || str === 'false' || str === 'null' || !Number.isNaN(Number(str))) {
    return JSON.stringify(str);
  }
  return str;
}

/** Converts a JSON value to clean readable YAML. */
export function jsonToYaml(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || typeof value !== 'object') {
    return formatYamlScalar(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object') {
          const nested = jsonToYaml(item, indent + 1);
          const lines = nested.split('\n');
          return `${pad}- ${lines[0].trimStart()}${lines.length > 1 ? '\n' + lines.slice(1).join('\n') : ''}`;
        }
        return `${pad}- ${formatYamlScalar(item)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return '{}';
  return entries
    .map(([key, val]) => {
      const safeKey = /^[a-zA-Z0-9_.-]+$/.test(key) ? key : JSON.stringify(key);
      if (val !== null && typeof val === 'object' && (!Array.isArray(val) ? Object.keys(val).length > 0 : val.length > 0)) {
        return `${pad}${safeKey}:\n${jsonToYaml(val, indent + 1)}`;
      }
      return `${pad}${safeKey}: ${jsonToYaml(val, indent)}`;
    })
    .join('\n');
}

function parseYamlScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === '[]') return [];
  if (s === '{}') return {};
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.startsWith('"')) {
      try {
        return JSON.parse(s);
      } catch {
        return s.slice(1, -1);
      }
    }
    return s.slice(1, -1);
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

/** Parses common subset of YAML (objects, nested keys, lists, scalars) to JS/JSON. */
export function yamlToJson(yamlText: string): unknown {
  const rawLines = yamlText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+#.*$/, ''))
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#') && line.trim() !== '---');

  if (rawLines.length === 0) return {};

  interface YLine {
    indent: number;
    text: string;
  }

  const lines: YLine[] = rawLines.map((line) => ({
    indent: line.length - line.trimStart().length,
    text: line.trim(),
  }));

  let idx = 0;

  function parseBlock(minIndent: number): unknown {
    if (idx >= lines.length) return {};
    if (lines[idx].text.startsWith('- ')) {
      const arr: unknown[] = [];
      while (idx < lines.length && lines[idx].indent === minIndent && lines[idx].text.startsWith('- ')) {
        const afterDash = lines[idx].text.slice(2).trim();
        idx++;
        if (afterDash === '') {
          if (idx < lines.length && lines[idx].indent > minIndent) {
            arr.push(parseBlock(lines[idx].indent));
          } else {
            arr.push(null);
          }
        } else {
          const colonIdx = afterDash.indexOf(':');
          if (colonIdx > 0 && !afterDash.startsWith('"') && !afterDash.startsWith("'")) {
            const k = afterDash.slice(0, colonIdx).trim();
            const v = afterDash.slice(colonIdx + 1).trim();
            const obj: Record<string, unknown> = {
              [k]: v ? parseYamlScalar(v) : idx < lines.length && lines[idx].indent > minIndent ? parseBlock(lines[idx].indent) : null,
            };
            while (idx < lines.length && lines[idx].indent > minIndent && !lines[idx].text.startsWith('- ')) {
              const nested = parseBlock(lines[idx].indent);
              if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
                Object.assign(obj, nested);
              } else {
                break;
              }
            }
            arr.push(obj);
          } else {
            arr.push(parseYamlScalar(afterDash));
          }
        }
      }
      return arr;
    }

    const obj: Record<string, unknown> = {};
    while (idx < lines.length && lines[idx].indent >= minIndent) {
      if (lines[idx].indent > minIndent) {
        idx++;
        continue;
      }
      if (lines[idx].text.startsWith('- ')) break;
      const line = lines[idx].text;
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) {
        idx++;
        continue;
      }
      const rawKey = line.slice(0, colonIdx).trim();
      const key = (rawKey.startsWith('"') && rawKey.endsWith('"')) || (rawKey.startsWith("'") && rawKey.endsWith("'"))
        ? rawKey.slice(1, -1)
        : rawKey;
      const rest = line.slice(colonIdx + 1).trim();
      idx++;
      if (rest !== '') {
        obj[key] = parseYamlScalar(rest);
      } else if (idx < lines.length && lines[idx].indent > minIndent) {
        obj[key] = parseBlock(lines[idx].indent);
      } else {
        obj[key] = null;
      }
    }
    return obj;
  }

  return parseBlock(lines[0].indent);
}

/** Converts an array of flat/nested JSON objects (or single object) to CSV. */
export function jsonToCsv(value: unknown): string {
  const rows: Record<string, unknown>[] = Array.isArray(value)
    ? value.map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : { value: item }))
    : value && typeof value === 'object'
      ? [value as Record<string, unknown>]
      : [{ value }];

  if (rows.length === 0) return '';
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const escapeCell = (cell: unknown): string => {
    const str = cell === null || cell === undefined
      ? ''
      : typeof cell === 'object'
        ? JSON.stringify(cell)
        : String(cell);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  return lines.join('\n');
}
