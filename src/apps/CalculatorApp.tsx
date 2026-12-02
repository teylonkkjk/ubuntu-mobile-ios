import { useState } from 'react';

export function CalculatorApp() {
  const [expr, setExpr] = useState('0');

  const press = (val: string) => {
    if (val === 'C') {
      setExpr('0');
      return;
    }
    if (val === '⌫') {
      setExpr((e) => (e.length <= 1 ? '0' : e.slice(0, -1)));
      return;
    }
    if (val === '=') {
      try {
        const sanitized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/√/g, 'Math.sqrt');
        if (!/^[0-9+\-*/().\sMathsqrt]+$/.test(sanitized)) return;
        const result = Function(`"use strict"; return (${sanitized});`)();
        setExpr(String(Number.isFinite(result) ? result : 'Erro'));
      } catch {
        setExpr('Erro');
      }
      return;
    }
    setExpr((prev) => (prev === '0' || prev === 'Erro' ? val : prev + val));
  };

  const keys = [
    ['C', '(', ')', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '⌫', '='],
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 14, gap: 12 }}>
      <div
        className="yaru-card mono"
        style={{
          padding: 18,
          textAlign: 'right',
          fontSize: 34,
          fontWeight: 700,
          overflowX: 'auto',
          whiteSpace: 'nowrap',
        }}
      >
        {expr}
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateRows: 'repeat(5, 1fr)', gap: 8 }}>
        {keys.map((row, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {row.map((k) => (
              <button
                key={k}
                type="button"
                className={`yaru-btn ${k === '=' ? 'primary' : ''}`}
                style={{ fontSize: 20, borderRadius: 14 }}
                onClick={() => press(k)}
              >
                {k}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
