# Ubuntu 26.04 Mobile (iOS)

Ambiente completo de desktop **Ubuntu 26.04.1 LTS ("Resolute Raccoon")** autossuficiente para iPhone/iPad e Web, construído com **React 19 + TypeScript + Vite 6 + Capacitor 8** e camadas nativas em **Swift (`WKWebView` / UIKit)** para operar em tela cheia sem dependência do sistema hospedeiro.

## Principais Recursos

- **Shell & Multitarefa estilo GNOME 50 / Yaru:** Dock personalizável, pastas no desktop, múltiplos espaços de trabalho, janela dividida (Split View) e modo flutuante horizontal.
- **Sistema de Arquivos Virtual (VFS) Persistente:** Armazenamento local em IndexedDB com suporte a pastas padrão (`/home/ubuntu`), lixeira, permissões `chmod`/`chown`, ZIP/Unzip nativo em TypeScript e backup completo criptografado.
- **Terminal & Engines embutidos:** Bash simulado com pipes, redirecionamento, ANSI colors, Python, JavaScript/TypeScript, SQLite local, Docker CLI simulado e Git engine.
- **Browser Pro Nativo (Swift):** Barra de abas persistente, Modo Leitura, zoom (`A-`/`A+`), favoritos sincronizados com o desktop e menu de compartilhamento.
- **Suíte Completa de Aplicativos:**
  - **Produtividade & Mídia:** Arquivos 2.0 (com leitor de PDF), Editor de Código & VS Code, Notas estilo Obsidian (`#tags`, checklists e leitura em voz alta TTS), Leitor de eBooks (`.txt`, `.md`, `.epub`), Contatos (importação/exportação `.vcf`), Carteira Financeira (`.csv` e gráficos SVG), Hábitos & Pomodoro Pro (com Live Activity e notificações).
  - **Hardware & Segurança:** Câmera Pro (scanner de documentos P&B, QR Code, gravador de voz com transcrição), Sensores de Hardware (Nível de Bolha, Bússola, Acelerômetro), Monitor do Sistema com telemetria nativa (RAM, CPU, estado térmico, armazenamento), Cofre de Senhas + Arquivos Secretos em **AES-256**.
  - **Desenvolvimento & Rede:** DevTools Pro (Live HTML Preview responsivo com captura de `console`, Git Visual, Diff/YAML/CSV), NetTools + WebSocket/IoT Tester, API Client (REST), Terminal SSH, PC Remoto, Script Hub offline, Leitor RSS offline e Automações/Macros.
- **Privacidade & Isolamento:**
  - **Zero telemetria ou servidores obrigatórios:** seus dados ficam exclusivamente no seu dispositivo.
  - **Modo Convidado Temporário:** sessão isolada a partir da tela de bloqueio que não sobrescreve arquivos, notas ou preferências do usuário principal.
  - **Criptografia Local:** Cofre de senhas, arquivos secretos e backups na nuvem usam criptografia AES-256 via WebCrypto.

## Como Executar Localmente (Web / Desenvolvimento)

```bash
npm ci
npm run dev
```

### Verificações e Testes

```bash
npm run typecheck
npm run test
npm run build
```

## Build do `.ipa` para iOS (GitHub Actions / Xcode)

Este repositório inclui dois workflows automáticos em `.github/workflows/`:
- [`ci.yml`](.github/workflows/ci.yml): valida `typecheck`, testes (`vitest`) e `vite build` em cada push/PR.
- [`build-ios-ipa.yml`](.github/workflows/build-ios-ipa.yml): sincroniza o projeto Capacitor (`npx cap sync ios`), compila no `macos-latest` com `xcodebuild` (sem assinatura / unsigned) e publica o artefato `Ubuntu-26.04-Mobile-iOS.ipa`.

### Instalar no iPhone via Sideloadly
1. Baixe o artefato `Ubuntu-26.04-Mobile-iOS-ipa` na aba **Actions** do GitHub.
2. Extraia o arquivo `Ubuntu-26.04-Mobile-iOS.ipa`.
3. Conecte seu iPhone, arraste o `.ipa` para o **Sideloadly** e assine com sua Apple ID.

> **Aviso Legal:** Projeto independente de código aberto inspirado na estética e experiência do Ubuntu/GNOME. Ubuntu é marca registrada da Canonical Ltd.; este projeto não possui afiliação oficial com a Canonical ou Apple Inc.
