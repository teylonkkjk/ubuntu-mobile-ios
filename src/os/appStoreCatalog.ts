import type { CustomAppCategory } from './types';

export interface CatalogAppSpec {
  slug: string;
  name: string;
  description: string;
  category: CustomAppCategory;
  target: string;
  color: string;
  emoji: string;
  openMode?: 'native' | 'embed';
}

export const APP_STORE_CATALOG: CatalogAppSpec[] = [
  // Redes & Chat
  { slug: 'whatsapp', name: 'WhatsApp Web', description: 'Mensagens e chamadas no navegador', category: 'social', target: 'https://web.whatsapp.com', color: 'linear-gradient(135deg, #25D366, #128C7E)', emoji: '💬' },
  { slug: 'instagram', name: 'Instagram', description: 'Fotos, Reels e Direct', category: 'social', target: 'https://www.instagram.com', color: 'linear-gradient(135deg, #F58529, #DD2A7B)', emoji: '📸' },
  { slug: 'tiktok', name: 'TikTok', description: 'Vídeos curtos e tendências', category: 'social', target: 'https://www.tiktok.com', color: 'linear-gradient(135deg, #111827, #EF4444)', emoji: '🎵' },
  { slug: 'twitter', name: 'X (Twitter)', description: 'Notícias e publicações ao vivo', category: 'social', target: 'https://x.com', color: 'linear-gradient(135deg, #0F172A, #334155)', emoji: '𝕏' },
  { slug: 'discord', name: 'Discord', description: 'Comunidades, voz e texto', category: 'social', target: 'https://discord.com/app', color: 'linear-gradient(135deg, #5865F2, #4338CA)', emoji: '🎮' },
  { slug: 'telegram', name: 'Telegram Web', description: 'Chats rápidos em nuvem', category: 'social', target: 'https://web.telegram.org', color: 'linear-gradient(135deg, #38BDF8, #0284C7)', emoji: '✈️' },
  { slug: 'reddit', name: 'Reddit', description: 'Fóruns e comunidades técnicas', category: 'social', target: 'https://www.reddit.com', color: 'linear-gradient(135deg, #FF4500, #C2410C)', emoji: '🤖' },
  { slug: 'linkedin', name: 'LinkedIn', description: 'Rede profissional e vagas', category: 'social', target: 'https://www.linkedin.com', color: 'linear-gradient(135deg, #0A66C2, #1E3A8A)', emoji: '💼' },

  // Vídeo, Música & Jogos
  { slug: 'youtube', name: 'YouTube', description: 'Vídeos, lives e músicas', category: 'media', target: 'https://m.youtube.com', color: 'linear-gradient(135deg, #FF0000, #991B1B)', emoji: '▶️' },
  { slug: 'spotify', name: 'Spotify', description: 'Streaming de músicas e podcasts', category: 'media', target: 'https://open.spotify.com', color: 'linear-gradient(135deg, #1DB954, #15803D)', emoji: '🎧' },
  { slug: 'netflix', name: 'Netflix', description: 'Filmes e séries em streaming', category: 'media', target: 'https://www.netflix.com', color: 'linear-gradient(135deg, #E50914, #7F1D1D)', emoji: '🎬' },
  { slug: 'twitch', name: 'Twitch', description: 'Lives e gameplay ao vivo', category: 'media', target: 'https://m.twitch.tv', color: 'linear-gradient(135deg, #9146FF, #5B21B6)', emoji: '🟣' },
  { slug: 'soundcloud', name: 'SoundCloud', description: 'Faixas independentes e sets', category: 'media', target: 'https://soundcloud.com', color: 'linear-gradient(135deg, #FF5500, #EA580C)', emoji: '🔊' },
  { slug: 'xcloud', name: 'Xbox Cloud', description: 'Jogos na nuvem Xbox Game Pass', category: 'media', target: 'https://www.xbox.com/play', color: 'linear-gradient(135deg, #107C10, #14532D)', emoji: '🕹️' },
  { slug: 'geforcenow', name: 'GeForce NOW', description: 'PC Gaming em nuvem NVIDIA', category: 'media', target: 'https://play.geforcenow.com', color: 'linear-gradient(135deg, #76B900, #3F6212)', emoji: '⚡' },

  // IA & Produtividade
  { slug: 'chatgpt', name: 'ChatGPT', description: 'Assistente IA OpenAI', category: 'ai', target: 'https://chatgpt.com', color: 'linear-gradient(135deg, #10A37F, #065F46)', emoji: '🧠' },
  { slug: 'gemini', name: 'Google Gemini', description: 'IA multimodal do Google', category: 'ai', target: 'https://gemini.google.com', color: 'linear-gradient(135deg, #4F46E5, #06B6D4)', emoji: '✨' },
  { slug: 'claude', name: 'Claude AI', description: 'Assistente Anthropic para código e texto', category: 'ai', target: 'https://claude.ai', color: 'linear-gradient(135deg, #D97757, #9A3412)', emoji: '☀️' },
  { slug: 'notion', name: 'Notion', description: 'Notas, wikis e gestão de projetos', category: 'ai', target: 'https://www.notion.so', color: 'linear-gradient(135deg, #374151, #111827)', emoji: '🗒️' },
  { slug: 'gmail', name: 'Gmail', description: 'E-mail Google rápido', category: 'ai', target: 'https://mail.google.com', color: 'linear-gradient(135deg, #EA4335, #B91C1C)', emoji: '✉️' },
  { slug: 'gdrive', name: 'Google Drive', description: 'Arquivos e backups em nuvem', category: 'ai', target: 'https://drive.google.com', color: 'linear-gradient(135deg, #2563EB, #16A34A)', emoji: '☁️' },
  { slug: 'gdocs', name: 'Google Docs', description: 'Documentos colaborativos online', category: 'ai', target: 'https://docs.google.com', color: 'linear-gradient(135deg, #2563EB, #1D4ED8)', emoji: '📄' },

  // Dev & Design
  { slug: 'github', name: 'GitHub', description: 'Repositórios, PRs e Actions', category: 'dev', target: 'https://github.com', color: 'linear-gradient(135deg, #24292E, #090D16)', emoji: '🐙' },
  { slug: 'canva', name: 'Canva', description: 'Design gráfico, posts e apresentações', category: 'dev', target: 'https://www.canva.com', color: 'linear-gradient(135deg, #00C4CC, #7D2AE8)', emoji: '🎨' },
  { slug: 'figma', name: 'Figma', description: 'UI/UX design colaborativo', category: 'dev', target: 'https://www.figma.com', color: 'linear-gradient(135deg, #F24E1E, #A259FF)', emoji: '📐' },
  { slug: 'photopea', name: 'Photopea', description: 'Editor estilo Photoshop (PSD) online', category: 'dev', target: 'https://www.photopea.com', color: 'linear-gradient(135deg, #18A497, #0F766E)', emoji: '🖼️' },
  { slug: 'excalidraw', name: 'Excalidraw', description: 'Quadro branco e diagramas', category: 'dev', target: 'https://excalidraw.com', color: 'linear-gradient(135deg, #6965DB, #4338CA)', emoji: '✏️' },
  { slug: 'replit', name: 'Replit', description: 'IDE em nuvem e deploy', category: 'dev', target: 'https://replit.com', color: 'linear-gradient(135deg, #F26207, #C2410C)', emoji: '💻' },
  { slug: 'stackoverflow', name: 'Stack Overflow', description: 'Perguntas e soluções de código', category: 'dev', target: 'https://stackoverflow.com', color: 'linear-gradient(135deg, #F48024, #B45309)', emoji: '📚' },

  // Compras & Utilidades
  { slug: 'mercadolivre', name: 'Mercado Livre', description: 'Compras e entregas no Brasil', category: 'shop', target: 'https://www.mercadolivre.com.br', color: 'linear-gradient(135deg, #FACC15, #CA8A04)', emoji: '🛒' },
  { slug: 'shopee', name: 'Shopee', description: 'Ofertas e rastreio de pedidos', category: 'shop', target: 'https://shopee.com.br', color: 'linear-gradient(135deg, #EE4D2D, #B91C1C)', emoji: '🛍️' },
  { slug: 'amazon', name: 'Amazon Brasil', description: 'Loja e Prime', category: 'shop', target: 'https://www.amazon.com.br', color: 'linear-gradient(135deg, #232F3E, #0F172A)', emoji: '📦' },
  { slug: 'wikipedia', name: 'Wikipedia PT', description: 'Enciclopédia livre', category: 'tools', target: 'https://pt.wikipedia.org', color: 'linear-gradient(135deg, #475569, #1E293B)', emoji: '🌐' },
  { slug: 'duolingo', name: 'Duolingo', description: 'Aprenda idiomas diariamente', category: 'tools', target: 'https://www.duolingo.com', color: 'linear-gradient(135deg, #58CC02, #15803D)', emoji: '🦉' },
];

export function normalizeAppUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s.startsWith('/')) return s;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) return s;
  return `https://${s}`;
}

export function findCatalogApp(query: string): CatalogAppSpec | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return APP_STORE_CATALOG.find(
    (item) => item.slug.toLowerCase() === q || item.name.toLowerCase() === q,
  );
}
