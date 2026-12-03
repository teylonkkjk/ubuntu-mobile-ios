import { normalizePath, readFile, type VfsNode } from './vfs';

function isExternalRef(ref: string): boolean {
  return /^(https?:|data:|blob:|mailto:|tel:|\/\/)/i.test(ref.trim());
}

export function bundleLocalHtml(vfs: VfsNode, htmlAbsPath: string): string {
  const html = readFile(vfs, htmlAbsPath);
  if (html === null) return '';

  const slash = htmlAbsPath.lastIndexOf('/');
  const baseDir = slash > 0 ? htmlAbsPath.slice(0, slash) : '/';

  let bundled = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (fullTag, href: string) => {
      if (isExternalRef(href)) return fullTag;
      const cssAbs = normalizePath(href, baseDir);
      const css = readFile(vfs, cssAbs);
      if (css === null) return fullTag;
      return `<style>/* ${href} */\n${css}</style>`;
    },
  );

  bundled = bundled.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*>/gi,
    (fullTag, href: string) => {
      if (isExternalRef(href)) return fullTag;
      const cssAbs = normalizePath(href, baseDir);
      const css = readFile(vfs, cssAbs);
      if (css === null) return fullTag;
      return `<style>/* ${href} */\n${css}</style>`;
    },
  );

  bundled = bundled.replace(
    /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (fullTag, _before: string, src: string) => {
      if (isExternalRef(src)) return fullTag;
      const jsAbs = normalizePath(src, baseDir);
      const js = readFile(vfs, jsAbs);
      if (js === null) return fullTag;
      return `<script>/* ${src} */\n${js}</script>`;
    },
  );

  bundled = bundled.replace(
    /(<img\b[^>]*\bsrc=["'])([^"']+)(["'][^>]*>)/gi,
    (fullTag, p1: string, src: string, p3: string) => {
      if (isExternalRef(src)) return fullTag;
      const imgAbs = normalizePath(src, baseDir);
      const data = readFile(vfs, imgAbs);
      if (!data) return fullTag;
      if (data.startsWith('data:')) return `${p1}${data}${p3}`;
      if (imgAbs.toLowerCase().endsWith('.svg')) {
        return `${p1}data:image/svg+xml;utf8,${encodeURIComponent(data)}${p3}`;
      }
      return fullTag;
    },
  );

  return bundled;
}
