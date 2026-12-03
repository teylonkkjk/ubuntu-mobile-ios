import { Download, Plus, Search, Star, Trash2, Upload, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { exportVCard, parseVCard, type ContactItem } from '../os/vcardEngine';
import { mkdir, readFile, writeFile } from '../os/vfs';

const STORAGE_KEY = 'ubuntu_contacts_v1';

const STARTER_CONTACTS: ContactItem[] = [
  {
    id: 'c_1',
    name: 'Suporte Ubuntu',
    phone: '+55 11 99999-0000',
    email: 'suporte@ubuntu-mobile.local',
    org: 'Ubuntu 26.04 LTS',
    notes: 'Contato de exemplo Offline.',
    favorite: true,
  },
];

function loadContacts(): ContactItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return STARTER_CONTACTS;
    return JSON.parse(raw) as ContactItem[];
  } catch {
    return STARTER_CONTACTS;
  }
}

export function ContactsApp() {
  const { vfs, setVfs, showToast, guestMode } = useUbuntu();
  const [contacts, setContacts] = useState<ContactItem[]>(loadContacts);
  const [search, setSearch] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [org, setOrg] = useState('');
  const [notes, setNotes] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
    } catch {
      // ignore
    }
  }, [contacts, guestMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => (!onlyFavs || c.favorite))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.org.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.name.localeCompare(b.name));
  }, [contacts, search, onlyFavs]);

  const addContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Informe o nome do contato.');
      return;
    }
    setContacts((prev) => [
      {
        id: `c_${Date.now().toString(36)}`,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        org: org.trim(),
        notes: notes.trim(),
        favorite: false,
      },
      ...prev,
    ]);
    setName('');
    setPhone('');
    setEmail('');
    setOrg('');
    setNotes('');
    showToast('Contato adicionado!');
  };

  const exportAllVcf = () => {
    const vcf = exportVCard(contacts);
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), '/home/ubuntu/Documentos/contatos.vcf', vcf, false));
    showToast(`Exportado (${contacts.length}) em ~/Documentos/contatos.vcf`);
  };

  const importVcfText = (raw: string) => {
    const parsed = parseVCard(raw);
    if (parsed.length === 0) {
      showToast('Nenhum contato válido encontrado no .vcf.');
      return;
    }
    const created: ContactItem[] = parsed.map((p, idx) => ({
      ...p,
      id: `c_imp_${Date.now().toString(36)}_${idx}`,
      favorite: false,
    }));
    setContacts((prev) => [...created, ...prev]);
    showToast(`${created.length} contato(s) importado(s)!`);
  };

  const importFromVfs = () => {
    const raw = readFile(vfs, '/home/ubuntu/Documentos/contatos.vcf');
    if (raw === null) {
      showToast('Arquivo ~/Documentos/contatos.vcf não existe ainda.');
      return;
    }
    importVcfText(raw);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10, overflowY: 'auto' }}>
      <div className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 160, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '0 10px' }}>
          <Search size={14} color="var(--yaru-text-dim)" />
          <input
            style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', padding: '8px 0', fontSize: 14, outline: 'none' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar contato, telefone..."
          />
        </div>
        <button type="button" className={`yaru-btn ${onlyFavs ? 'primary' : ''}`} style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => setOnlyFavs((v) => !v)}>
          <Star size={13} /> Favoritos
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '7px 10px', fontSize: 12 }} onClick={exportAllVcf}>
          <Download size={13} /> Exportar .vcf
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".vcf,text/vcard"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) importVcfText(await f.text());
            e.target.value = '';
          }}
        />
        <button type="button" className="yaru-btn" style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => fileInputRef.current?.click()}>
          <Upload size={13} /> Importar .vcf
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '7px 10px', fontSize: 12 }} onClick={importFromVfs}>
          Ler do VFS
        </button>
      </div>

      <form onSubmit={addContact} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <strong style={{ fontSize: 13 }}>Novo Contato Local</strong>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <input className="yaru-input" style={{ fontSize: 14 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo *" />
          <input className="yaru-input mono" style={{ fontSize: 14 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefone" />
          <input className="yaru-input" style={{ fontSize: 14 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" />
          <input className="yaru-input" style={{ fontSize: 14 }} value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Empresa / Tag" />
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="yaru-input" style={{ flex: 1, fontSize: 13 }} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações..." />
          <button type="submit" className="yaru-btn primary"><Plus size={14} /> Salvar</button>
        </div>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.map((c) => (
          <div key={c.id} className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(233,84,32,0.2)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <User size={18} color="var(--yaru-accent)" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{c.name} {c.org && <span style={{ fontSize: 11.5, opacity: 0.7 }}>({c.org})</span>}</div>
                <div className="mono" style={{ fontSize: 12, color: '#93C5FD' }}>{c.phone || 'Sem telefone'} {c.email ? `• ${c.email}` : ''}</div>
                {c.notes && <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>{c.notes}</div>}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '5px 8px' }}
                onClick={() => setContacts((prev) => prev.map((x) => (x.id === c.id ? { ...x, favorite: !x.favorite } : x)))}
              >
                <Star size={13} color={c.favorite ? '#FBBF24' : 'currentColor'} />
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '5px 8px' }}
                onClick={() => setContacts((prev) => prev.filter((x) => x.id !== c.id))}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
