export interface TerminalToken {
  text: string;
  color?: string;
  bold?: boolean;
}

const ANSI_COLORS: Record<number, string> = {
  30: '#64748B',
  31: '#F87171',
  32: '#4ADE80',
  33: '#FBBF24',
  34: '#60A5FA',
  35: '#C084FC',
  36: '#22D3EE',
  37: '#F1F5F9',
  90: '#94A3B8',
  91: '#FCA5A5',
  92: '#86EFAC',
  93: '#FDE68A',
  94: '#93C5FD',
  95: '#D8B4FE',
  96: '#67E8F9',
  97: '#FFFFFF',
};

function semanticLineColor(line: string): string | undefined {
  const low = line.toLowerCase();
  if (/error|traceback|exception|falha|não encontrado|fatal|denied/.test(low)) {
    return '#F87171';
  }
  if (/active \(running\)|\bpass\b|✓|sucesso|concluído|instalado/.test(low)) {
    return '#4ADE80';
  }
  if (/aviso|warning|deprecated|warn/.test(low)) {
    return '#FBBF24';
  }
  return undefined;
}

export function colorizeTerminalLine(line: string): TerminalToken[] {
  // Se contém sequências ANSI explícitas (\x1b[...m), faz parsing real
  // eslint-disable-next-line no-control-regex
  if (/\x1b\[[0-9;]*m/.test(line)) {
    const tokens: TerminalToken[] = [];
    // eslint-disable-next-line no-control-regex
    const regex = /\x1b\[([0-9;]*)m/g;
    let lastIdx = 0;
    let curColor: string | undefined;
    let curBold = false;
    let m: RegExpExecArray | null;

    while ((m = regex.exec(line)) !== null) {
      if (m.index > lastIdx) {
        tokens.push({ text: line.slice(lastIdx, m.index), color: curColor, bold: curBold });
      }
      const codes = m[1]
        .split(';')
        .filter(Boolean)
        .map((n) => parseInt(n, 10));
      if (codes.length === 0 || codes.includes(0)) {
        curColor = undefined;
        curBold = false;
      } else {
        for (const c of codes) {
          if (c === 1) curBold = true;
          else if (ANSI_COLORS[c]) curColor = ANSI_COLORS[c];
        }
      }
      lastIdx = regex.lastIndex;
    }
    if (lastIdx < line.length) {
      tokens.push({ text: line.slice(lastIdx), color: curColor, bold: curBold });
    }
    return tokens.length ? tokens : [{ text: '' }];
  }

  const lineColor = semanticLineColor(line);
  if (lineColor) {
    return [{ text: line, color: lineColor }];
  }

  // Realça caminhos absolutos Linux em ciano (/home/..., /etc/..., /usr/...)
  const pathRegex = /(\/(?:home|etc|usr|var|tmp|bin)\/[^\s'":,;)]+)/g;
  const tokens: TerminalToken[] = [];
  let last = 0;
  let pm: RegExpExecArray | null;
  while ((pm = pathRegex.exec(line)) !== null) {
    if (pm.index > last) tokens.push({ text: line.slice(last, pm.index) });
    tokens.push({ text: pm[1], color: '#38BDF8' });
    last = pathRegex.lastIndex;
  }
  if (last < line.length) tokens.push({ text: line.slice(last) });
  return tokens.length ? tokens : [{ text: line }];
}
