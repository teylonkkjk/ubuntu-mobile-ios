export type AiAgentAction =
  | { type: 'writeFile'; path: string; content: string }
  | { type: 'runCommand'; command: string }
  | { type: 'installWebApp'; name: string; url: string; emoji?: string };

export const AI_SYSTEM_PROMPT = [
  'Você é o Assistente Agente do Ubuntu 26.04 Mobile.',
  'Responda sempre em português claro e direto.',
  'Quando o usuário pedir para criar/editar um arquivo no sistema, use um bloco exatamente assim:',
  '```ubuntu-file:/home/ubuntu/Projetos/exemplo.py',
  'print("Olá Ubuntu")',
  '```',
  'Quando precisar rodar um comando no terminal Ubuntu (apt install, python3, git, ls, etc.), use:',
  '```ubuntu-cmd',
  'python3 /home/ubuntu/Projetos/exemplo.py',
  '```',
  'Quando o usuário pedir para instalar um site/app web no Ubuntu, use:',
  '```ubuntu-webapp',
  '{"name":"GitHub","url":"https://github.com","emoji":"🐙"}',
  '```',
].join('\n');

export function parseAiAgentActions(markdown: string): AiAgentAction[] {
  const actions: AiAgentAction[] = [];
  const blockRegex = /```([^\n`]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(markdown)) !== null) {
    const header = match[1].trim();
    const body = match[2].trimEnd();
    if (!body) continue;

    if (header.startsWith('ubuntu-file:')) {
      const targetPath = header.slice('ubuntu-file:'.length).trim();
      if (targetPath.startsWith('/')) {
        actions.push({ type: 'writeFile', path: targetPath, content: body });
      }
      continue;
    }

    if (header === 'ubuntu-cmd' || header === 'bash' || header === 'sh') {
      const cmd = body.trim();
      if (cmd) actions.push({ type: 'runCommand', command: cmd });
      continue;
    }

    if (header === 'ubuntu-webapp') {
      try {
        const parsed = JSON.parse(body) as { name?: string; url?: string; emoji?: string };
        if (parsed.name && parsed.url) {
          actions.push({
            type: 'installWebApp',
            name: parsed.name.trim(),
            url: parsed.url.trim(),
            emoji: parsed.emoji,
          });
        }
      } catch {
        // ignora JSON inválido
      }
    }
  }

  return actions;
}
