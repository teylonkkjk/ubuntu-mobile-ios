import { ArrowDownCircle, ArrowUpCircle, Download, Plus, Trash2, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { jsonToCsv } from '../os/devHelpers';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, writeFile } from '../os/vfs';

const STORAGE_KEY = 'ubuntu_wallet_v1';

interface WalletEntry {
  id: string;
  desc: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
}

const CATEGORIES = ['Salário', 'Moradia', 'Alimentação', 'Transporte', 'Tech & Dev', 'Lazer', 'Outros'];

const STARTER_ENTRIES: WalletEntry[] = [
  { id: 'w1', desc: 'Projeto Freelance', amount: 3200, type: 'income', category: 'Salário', date: new Date().toISOString().slice(0, 10) },
  { id: 'w2', desc: 'Servidor Cloud / Domínio', amount: 120, type: 'expense', category: 'Tech & Dev', date: new Date().toISOString().slice(0, 10) },
  { id: 'w3', desc: 'Mercado & Café', amount: 245.5, type: 'expense', category: 'Alimentação', date: new Date().toISOString().slice(0, 10) },
];

function loadEntries(): WalletEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return STARTER_ENTRIES;
    return JSON.parse(raw) as WalletEntry[];
  } catch {
    return STARTER_ENTRIES;
  }
}

function brl(val: number): string {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function WalletApp() {
  const { setVfs, showToast, guestMode } = useUbuntu();
  const [entries, setEntries] = useState<WalletEntry[]>(loadEntries);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState('Alimentação');
  const [filterCat, setFilterCat] = useState<string>('ALL');

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore
    }
  }, [entries, guestMode]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCat: Record<string, number> = {};
    for (const e of entries) {
      if (e.type === 'income') income += e.amount;
      else {
        expense += e.amount;
        byCat[e.category] = (byCat[e.category] || 0) + e.amount;
      }
    }
    const catList = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    return { income, expense, net: income - expense, catList };
  }, [entries]);

  const visible = useMemo(
    () => (filterCat === 'ALL' ? entries : entries.filter((e) => e.category === filterCat)),
    [entries, filterCat],
  );

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(',', '.'));
    if (!desc.trim() || !Number.isFinite(num) || num <= 0) {
      showToast('Informe descrição e valor válido.');
      return;
    }
    const item: WalletEntry = {
      id: `w_${Date.now().toString(36)}`,
      desc: desc.trim(),
      amount: Math.round(num * 100) / 100,
      type,
      category,
      date: new Date().toISOString().slice(0, 10),
    };
    setEntries((prev) => [item, ...prev]);
    setDesc('');
    setAmount('');
  };

  const exportCsv = () => {
    const csv = jsonToCsv(entries);
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), '/home/ubuntu/Documentos/financas.csv', csv, false));
    showToast('Exportado para ~/Documentos/financas.csv');
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10, overflowY: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <div className="yaru-card" style={{ padding: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>Saldo Atual</div>
          <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: totals.net >= 0 ? '#4ADE80' : '#FCA5A5', marginTop: 4 }}>
            {brl(totals.net)}
          </div>
        </div>
        <div className="yaru-card" style={{ padding: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowUpCircle size={12} color="#4ADE80" /> Receitas
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: '#86EFAC', marginTop: 4 }}>{brl(totals.income)}</div>
        </div>
        <div className="yaru-card" style={{ padding: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowDownCircle size={12} color="#FCA5A5" /> Despesas
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: '#FCA5A5', marginTop: 4 }}>{brl(totals.expense)}</div>
        </div>
      </div>

      {totals.catList.length > 0 && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <Wallet size={14} color="var(--yaru-accent)" /> Gastos por Categoria
            </strong>
            <button type="button" className="yaru-btn" style={{ padding: '5px 9px', fontSize: 11.5 }} onClick={exportCsv}>
              <Download size={12} /> Exportar CSV
            </button>
          </div>
          <svg width="100%" height={totals.catList.length * 24 + 6} role="img" aria-label="Gráfico de gastos por categoria">
            {totals.catList.map(([cat, val], idx) => {
              const pct = totals.expense > 0 ? Math.max(4, (val / totals.expense) * 100) : 0;
              const y = idx * 24 + 4;
              return (
                <g key={cat}>
                  <text x="0" y={y + 12} fill="#D1D5DB" fontSize="11">{cat}</text>
                  <rect x="96" y={y + 2} width={`${pct * 0.56}%`} height="13" rx="6" fill="#E95420" opacity="0.88" />
                  <text x="98%" y={y + 12} textAnchor="end" fill="#FCA5A5" fontSize="11">{brl(val)}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <form onSubmit={addEntry} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ fontSize: 13 }}>Novo Lançamento</strong>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input className="yaru-input" style={{ flex: 2, minWidth: 140, fontSize: 14 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrição (ex: Almoço)" />
          <input className="yaru-input mono" style={{ flex: 1, minWidth: 90, fontSize: 14 }} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Valor R$" inputMode="decimal" />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select className="yaru-input" style={{ flex: 1, fontSize: 13 }} value={type} onChange={(e) => setType(e.target.value as 'income' | 'expense')}>
            <option value="expense">Despesa (-)</option>
            <option value="income">Receita (+)</option>
          </select>
          <select className="yaru-input" style={{ flex: 1, fontSize: 13 }} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button type="submit" className="yaru-btn primary">
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </form>

      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <strong style={{ fontSize: 13 }}>Extrato ({visible.length})</strong>
          <select className="yaru-input" style={{ width: 145, fontSize: 12 }} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="ALL">Todas categorias</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {visible.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>Nenhum lançamento encontrado.</div>
        ) : (
          visible.map((e) => (
            <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderRadius: 8, background: 'var(--yaru-surface-elevated)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{e.desc}</div>
                <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>{e.category} • {e.date}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: e.type === 'income' ? '#4ADE80' : '#FCA5A5' }}>
                  {e.type === 'income' ? '+' : '-'}{brl(e.amount)}
                </span>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '4px 6px' }}
                  onClick={() => setEntries((prev) => prev.filter((x) => x.id !== e.id))}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
