import type { AppId } from './types';

export type QuickCommandAction =
  | { type: 'toggleTorch'; label: string }
  | { type: 'setTheme'; theme: 'dark' | 'light'; label: string }
  | { type: 'setProfile'; profile: 'normal' | 'focus' | 'night' | 'eco' | 'work'; label: string }
  | { type: 'screenshot'; label: string }
  | { type: 'lock'; label: string }
  | { type: 'startTimer'; minutes: number; label: string }
  | { type: 'enterGuest'; label: string }
  | { type: 'openApp'; appId: AppId; label: string }
  | { type: 'pingHost'; host: string; label: string };

export function parseQuickCommand(raw: string): QuickCommandAction | null {
  const s = raw.trim();
  if (!s.startsWith('>')) return null;
  const cmd = s.slice(1).trim().toLowerCase();
  if (!cmd) return null;

  if (/^(lanterna|torch|flash)/.test(cmd)) {
    return { type: 'toggleTorch', label: 'Alternar Lanterna do dispositivo' };
  }
  if (/^tema claro|claro|light/.test(cmd)) {
    return { type: 'setTheme', theme: 'light', label: 'Mudar para Tema Claro' };
  }
  if (/^tema escuro|escuro|dark/.test(cmd)) {
    return { type: 'setTheme', theme: 'dark', label: 'Mudar para Tema Escuro' };
  }
  if (/^(foco|focus|nao perturbe|dnd)/.test(cmd)) {
    return { type: 'setProfile', profile: 'focus', label: 'Ativar Perfil Foco (DND)' };
  }
  if (/^(noite|noturno|night)/.test(cmd)) {
    return { type: 'setProfile', profile: 'night', label: 'Ativar Modo Noite (Filtro Azul + Escuro)' };
  }
  if (/^(economia|eco|bateria)/.test(cmd)) {
    return { type: 'setProfile', profile: 'eco', label: 'Ativar Perfil Economia de Bateria' };
  }
  if (/^(trabalho|work)/.test(cmd)) {
    return { type: 'setProfile', profile: 'work', label: 'Ativar Perfil Trabalho' };
  }
  if (/^normal/.test(cmd)) {
    return { type: 'setProfile', profile: 'normal', label: 'Restaurar Perfil Normal' };
  }
  if (/^(print|screenshot|captura)/.test(cmd)) {
    return { type: 'screenshot', label: 'Tirar Screenshot e salvar na Galeria' };
  }
  if (/^(bloquear|lock|travar)/.test(cmd)) {
    return { type: 'lock', label: 'Bloquear Sessão Ubuntu' };
  }
  if (/^(convidado|guest)/.test(cmd)) {
    return { type: 'enterGuest', label: 'Entrar no Modo Convidado Temporário' };
  }

  const timerMatch = cmd.match(/^(?:timer|temporizador)\s+(\d+)/);
  if (timerMatch) {
    const mins = Math.max(1, Math.min(180, parseInt(timerMatch[1], 10)));
    return { type: 'startTimer', minutes: mins, label: `Iniciar Timer de ${mins} min` };
  }

  const pingMatch = cmd.match(/^ping\s+([^\s]+)/);
  if (pingMatch) {
    return { type: 'pingHost', host: pingMatch[1], label: `Abrir NetTools para testar ${pingMatch[1]}` };
  }

  const quickApps: Record<string, AppId> = {
    terminal: 'terminal',
    arquivos: 'files',
    notas: 'notes',
    devtools: 'devtools',
    cofre: 'vault',
    camera: 'camera',
    wallet: 'wallet',
    financas: 'wallet',
    habitos: 'habits',
    pomodoro: 'habits',
    sensores: 'sensors',
    bussola: 'sensors',
    rss: 'rss',
    noticias: 'rss',
    contatos: 'contacts',
    ebook: 'reader',
    leitor: 'reader',
    automacoes: 'automations',
    scripts: 'scripthub',
  };
  for (const [k, appId] of Object.entries(quickApps)) {
    if (cmd.includes(k)) {
      return { type: 'openApp', appId, label: `Abrir ${appId}` };
    }
  }

  return null;
}
