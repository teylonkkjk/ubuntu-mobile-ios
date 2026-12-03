export interface RssArticle {
  title: string;
  link: string;
  pubDate: string;
  summary: string;
}

function unwrapCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, n: string) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTags(raw: string): string {
  return decodeXmlEntities(unwrapCdata(raw))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const rx = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = rx.exec(block);
  return m ? m[1] : '';
}

function extractAtomLink(block: string): string {
  const alt = /<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (alt?.[1]) return decodeXmlEntities(alt[1]);
  const anyHref = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (anyHref?.[1]) return decodeXmlEntities(anyHref[1]);
  const textLink = extractTag(block, 'link');
  return stripTags(textLink);
}

/** Pure regex/string RSS 2.0 & Atom XML parser (safe in Node Vitest and browser). */
export function parseRssXml(xml: string): RssArticle[] {
  const articles: RssArticle[] = [];

  const rssItems = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi));
  for (const m of rssItems) {
    const block = m[1];
    const title = stripTags(extractTag(block, 'title')) || 'Sem título';
    const link = stripTags(extractTag(block, 'link'));
    const pubDate = stripTags(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'));
    const rawDesc = extractTag(block, 'description') || extractTag(block, 'content:encoded');
    const summary = stripTags(rawDesc).slice(0, 260);
    articles.push({ title, link, pubDate, summary });
  }

  if (articles.length > 0) return articles;

  const atomEntries = Array.from(xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi));
  for (const m of atomEntries) {
    const block = m[1];
    const title = stripTags(extractTag(block, 'title')) || 'Sem título';
    const link = extractAtomLink(block);
    const pubDate = stripTags(extractTag(block, 'updated') || extractTag(block, 'published'));
    const rawDesc = extractTag(block, 'summary') || extractTag(block, 'content');
    const summary = stripTags(rawDesc).slice(0, 260);
    articles.push({ title, link, pubDate, summary });
  }

  return articles;
}
