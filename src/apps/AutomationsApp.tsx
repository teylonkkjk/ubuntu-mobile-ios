import { Play, Plus, Sparkles, Star, Trash2, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';
import { executeShellLine } from '../os/shellEngine';
import type { AppId } from '../os/types';
import { useUbuntu } from '../os/useUbuntuStore';

const STORAGE_KEY = 'ubuntu_automations_v1';

type MacroStep =
  | { kind: 'profile'; value: 'normal' | 'focus' | 'night' | 'eco' | 'work' }
  | { kind: 'openApp'; value: AppId }
  | { kind: 'nightLight'; value: boolean }
  | { kind: 'dnd'; value: boolean }
  | { kind: 'torch' }
  | { kind: 'shell'; value: string }
  | { kind: 'url'; value: string };

interface MacroRule {
  id: string;
  name: string;
  emoji: string;
  description: string;
  pinned?: boolean;
  steps: MacroStep[];
}

const DEFAULT_MACROS: MacroRule[] = [
  {
    id: 'preset_study',
    name: 'Modo Estudos',
    emoji: '📚',
    description: 'Ativa Perfil Foco, Não Perturbe e abre Notas + Leitor.',
    pinned: true,
    steps: [
      { kind: 'profile', value: 'focus' },
      { kind: 'dnd', value: true },
      { kind: 'openApp', value: 'notes' },
      { kind: 'openApp', value: 'habits' },
    ],
  },
  {
    id: 'preset_night',
    name: 'Modo Noturno',
    emoji: '🌙',
    description: 'Ativa Filtro Azul (Night Light), reduz brilho e ativa perfil Noite.',
    pinned: true,
    steps: [
      { kind: 'profile', value: 'night' },
      { kind: 'nightLight', value: true },
      { kind: 'dnd', value: true },
    ],
  },
  {
    id: 'preset_backup',
    name: 'Backup Rápido VFS',
    emoji: '💾',
    description: 'Compacta ~/Documentos em ~/Documentos/backup_notas.zip via shell.',
    steps: [
      { kind: 'shell', value: 'zip ~/backup_docs.zip ~/Documentos' },
      { kind: 'openApp', value: 'files' },
    ],
  },
  {
    id: 'preset_dev',
    name: 'Ambiente Dev',
    emoji: '🧑‍💻',
    description: 'Abre Terminal, Editor de Código e DevTools Linux.',
    steps: [
      { kind: 'profile', value: 'work' },
      { kind: 'openApp', value: 'terminal' },
      { kind: 'openApp', value: 'devtools' },
    ],
  },
];

function loadMacros(): MacroRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_MACROS;
    return JSON.parse(raw) as MacroRule[];
  } catch {
    return DEFAULT_MACROS;
  }
}

function describeStep(step: MacroStep): string {
  switch (step.kind) {
    case 'profile': return `Perfil → ${step.value}`;
    case 'openApp': return `Abrir app → ${step.value}`;
    case 'nightLight': return `Luz Noturna → ${step.value ? 'ON' : 'OFF'}`;
    case 'dnd': return `Não Perturbe → ${step.value ? 'ON' : 'OFF'}`;
    case 'torch': return 'Alternar Lanterna';
    case 'shell': return `Shell: ${step.value}`;
    case 'url': return `URL: ${step.value}`;
  }
}

export function AutomationsApp() {
  const {
    vfs,
    setVfs,
    cwd,
    setCwd,
    settings,
    updateSettings,
    installedExtra,
    setInstalledExtra,
    uptimeSec,
    openApp,
    applySystemProfile,
    toggleTorch,
    togglePinSystemApp,
    showToast,
    guestMode,
  } = useUbuntu();

  const [macros, setMacros] = useState<MacroRule[]>(loadMacros);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('⚡');
  const [stepKind, setStepKind] = useState<MacroStep['kind']>('openApp');
  const [stepValue, setStepValue] = useState('terminal');
  const [draftSteps, setDraftSteps] = useState<MacroStep[]>([]);
  const [execLog, setExecLog] = useState<string[]>([]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(macros));
    } catch {
      // ignore quota error
    }
  }, [macros, guestMode]);

  const runMacro = (macro: MacroRule) => {
    const logs: string[] = [`Executando "${macro.name}"...`];
    let curVfs = vfs;
    let curCwd = cwd;
    let curExtra = installedExtra;

    for (const step of macro.steps) {
      if (step.kind === 'profile') {
        applySystemProfile(step.value);
        logs.push(`✓ Perfil alterado para ${step.value}`);
      } else if (step.kind === 'nightLight') {
        updateSettings({ nightLight: step.value });
        logs.push(`✓ Luz Noturna ${step.value ? 'ativada' : 'desativada'}`);
      } else if (step.kind === 'dnd') {
        updateSettings({ dndEnabled: step.value });
        logs.push(`✓ Não Perturbe ${step.value ? 'ativado' : 'desativado'}`);
      } else if (step.kind === 'torch') {
        void toggleTorch();
        logs.push('✓ Lanterna alternada');
      } else if (step.kind === 'openApp') {
        openApp(step.value);
        logs.push(`✓ App aberto: ${step.value}`);
      } else if (step.kind === 'shell') {
        const res = executeShellLine(step.value, {
          vfs: curVfs,
          cwd: curCwd,
          userName: settings.userName,
          hostname: settings.hostname,
          history: [],
          installedExtra: curExtra,
          uptimeSec,
        });
        curVfs = res.vfs;
        curCwd = res.cwd;
        curExtra = res.installedExtra;
        logs.push(`✓ $ ${step.value}${res.output ? ` → ${res.output.slice(0, 80)}` : ''}`);
      } else if (step.kind === 'url') {
        void openUrlNative(step.value, macro.name);
        logs.push(`✓ URL aberta: ${step.value}`);
      }
    }

    if (curVfs !== vfs) setVfs(curVfs);
    if (curCwd !== cwd) setCwd(curCwd);
    if (curExtra !== installedExtra) setInstalledExtra(curExtra);

    setExecLog(logs);
    showToast(`Automação "${macro.name}" concluída!`);
  };

  const addDraftStep = () => {
    let nextStep: MacroStep;
    if (stepKind === 'torch') {
      nextStep = { kind: 'torch' };
    } else if (stepKind === 'nightLight' || stepKind === 'dnd') {
      nextStep = { kind: stepKind, value: stepValue !== 'false' };
    } else if (stepKind === 'profile') {
      const valid = ['normal', 'focus', 'night', 'eco', 'work'].includes(stepValue) ? stepValue : 'focus';
      nextStep = { kind: 'profile', value: valid as 'normal' | 'focus' | 'night' | 'eco' | 'work' };
    } else if (stepKind === 'openApp') {
      nextStep = { kind: 'openApp', value: (stepValue.trim() || 'terminal') as AppId };
    } else if (stepKind === 'shell') {
      if (!stepValue.trim()) return;
      nextStep = { kind: 'shell', value: stepValue.trim() };
    } else {
      if (!stepValue.trim()) return;
      nextStep = { kind: 'url', value: stepValue.trim() };
    }
    setDraftSteps((prev) => [...prev, nextStep]);
  };

  const saveNewMacro = () => {
    if (!name.trim() || draftSteps.length === 0) {
      showToast('Informe um nome e adicione ao menos 1 ação.');
      return;
    }
    const created: MacroRule = {
      id: `macro_${Date.now().toString(36)}`,
      name: name.trim(),
      emoji: emoji.trim() || '⚡',
      description: draftSteps.map(describeStep).join(' • '),
      pinned: true,
      steps: draftSteps,
    };
    setMacros((prev) => [created, ...prev]);
    setName('');
    setDraftSteps([]);
    showToast('Automação salva!');
  };

  const sorted = [...macros].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10, overflowY: 'auto' }}>
      <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
            <Zap size={16} color="var(--yaru-accent)" /> Automações & Macros
          </strong>
          <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>Execute rotinas completas com 1 toque.</div>
        </div>
        <button
          type="button"
          className="yaru-btn"
          style={{ fontSize: 12, padding: '6px 10px' }}
          onClick={() => togglePinSystemApp('automations')}
        >
          <Star size={13} /> Fixar no Dock
        </button>
      </div>

      {execLog.length > 0 && (
        <div className="yaru-card mono" style={{ background: '#0B0B10', fontSize: 11.5, color: '#86EFAC' }}>
          {execLog.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
        {sorted.map((macro) => (
          <div key={macro.id} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>{macro.emoji} {macro.name}</strong>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 6px' }}
                    onClick={() => setMacros((prev) => prev.map((m) => (m.id === macro.id ? { ...m, pinned: !m.pinned } : m)))}
                    title="Destacar"
                  >
                    <Star size={12} color={macro.pinned ? '#FBBF24' : 'currentColor'} />
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 6px' }}
                    onClick={() => setMacros((prev) => prev.filter((m) => m.id !== macro.id))}
                    title="Excluir"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)', marginTop: 4 }}>{macro.description}</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                {macro.steps.map((s, idx) => (
                  <span key={idx} className="yaru-pill" style={{ fontSize: 10.5 }}>{describeStep(s)}</span>
                ))}
              </div>
            </div>
            <button type="button" className="yaru-btn primary" onClick={() => runMacro(macro)}>
              <Play size={14} /> Executar Macro
            </button>
          </div>
        ))}
      </div>

      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
          <Sparkles size={14} color="var(--yaru-accent)" /> Criar Nova Automação
        </strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="yaru-input" style={{ width: 54, textAlign: 'center', fontSize: 16 }} value={emoji} onChange={(e) => setEmoji(e.target.value)} />
          <input className="yaru-input" style={{ flex: 1, fontSize: 14 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da rotina (ex: Cheguei no Trabalho)" />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select
            className="yaru-input"
            style={{ width: 150, fontSize: 13 }}
            value={stepKind}
            onChange={(e) => {
              const k = e.target.value as MacroStep['kind'];
              setStepKind(k);
              if (k === 'profile') setStepValue('focus');
              else if (k === 'nightLight' || k === 'dnd') setStepValue('true');
              else if (k === 'openApp') setStepValue('terminal');
              else if (k === 'shell') setStepValue('ls -la ~/Projetos');
              else if (k === 'url') setStepValue('https://ubuntu.com');
            }}
          >
            <option value="openApp">Abrir App</option>
            <option value="profile">Aplicar Perfil</option>
            <option value="nightLight">Luz Noturna</option>
            <option value="dnd">Não Perturbe</option>
            <option value="torch">Lanterna iPhone</option>
            <option value="shell">Comando Terminal</option>
            <option value="url">Abrir Site</option>
          </select>
          {stepKind !== 'torch' && (
            <input
              className="yaru-input mono"
              style={{ flex: 1, minWidth: 150, fontSize: 13 }}
              value={stepValue}
              onChange={(e) => setStepValue(e.target.value)}
              placeholder={stepKind === 'profile' ? 'normal | focus | night | eco | work' : 'Valor da ação...'}
            />
          )}
          <button type="button" className="yaru-btn" onClick={addDraftStep}>
            <Plus size={14} /> Ação
          </button>
        </div>

        {draftSteps.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {draftSteps.map((s, idx) => (
              <span key={idx} className="yaru-pill" style={{ fontSize: 11 }}>
                {idx + 1}. {describeStep(s)}
              </span>
            ))}
          </div>
        )}

        <button type="button" className="yaru-btn primary" onClick={saveNewMacro}>
          Salvar Automação
        </button>
      </div>
    </div>
  );
}
