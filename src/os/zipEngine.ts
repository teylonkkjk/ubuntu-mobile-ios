import { getNode, mkdir, normalizePath, readFile, writeFile, type VfsNode } from './vfs';

export interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function createZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.path.replace(/^\/+/, ''));
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = new Uint8Array(offset + centralSize + eocd.length);
  let cursor = 0;
  for (const p of localParts) {
    total.set(p, cursor);
    cursor += p.length;
  }
  for (const c of centralParts) {
    total.set(c, cursor);
    cursor += c.length;
  }
  total.set(eocd, cursor);
  return total;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream (deflate-raw) indisponível neste ambiente.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  await writer.write(copy);
  await writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

export async function extractZipArchive(bytes: Uint8Array): Promise<ZipEntryInput[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const results: ZipEntryInput[] = [];

  // Tenta localizar EOCD para suportar data descriptors (bit 3) também
  let eocdPos = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }

  if (eocdPos >= 0) {
    const cdCount = view.getUint16(eocdPos + 10, true);
    let cdOffset = view.getUint32(eocdPos + 16, true);
    for (let i = 0; i < cdCount && cdOffset + 46 <= bytes.length; i++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOffset = view.getUint32(cdOffset + 42, true);
      const path = dec.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (path.endsWith('/')) continue;
      if (view.getUint32(localOffset, true) !== 0x04034b50) continue;
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const rawData = bytes.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        results.push({ path, data: rawData });
      } else if (method === 8) {
        results.push({ path, data: await inflateRawBytes(rawData) });
      } else {
        throw new Error(`Método ZIP não suportado (${method}) para ${path}`);
      }
    }
    return results;
  }

  throw new Error('Arquivo ZIP inválido (assinatura EOCD não encontrada).');
}

function vfsContentToBytes(content: string): Uint8Array {
  if (content.startsWith('data:')) {
    const comma = content.indexOf(',');
    if (comma >= 0) return base64ToBytes(content.slice(comma + 1));
  }
  return new TextEncoder().encode(content);
}

function bytesToVfsContent(path: string, data: Uint8Array): string {
  const lower = path.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|pdf|mp3|wav|m4a|ogg|mp4|mov|webm|zip)$/i.test(lower)) {
    const mime = lower.endsWith('.pdf')
      ? 'application/pdf'
      : lower.endsWith('.zip')
        ? 'application/zip'
        : lower.endsWith('.png')
          ? 'image/png'
          : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
            ? 'image/jpeg'
            : 'application/octet-stream';
    return `data:${mime};base64,${bytesToBase64(data)}`;
  }
  return new TextDecoder().decode(data);
}

export function zipVfsPath(
  vfs: VfsNode,
  targetAbs: string,
  outZipAbs: string,
): { vfs: VfsNode; fileCount: number; bytes: number } {
  const normTarget = normalizePath(targetAbs, '/home/ubuntu');
  const node = getNode(vfs, normTarget);
  if (!node) throw new Error(`zip: caminho não encontrado: ${normTarget}`);

  const entries: ZipEntryInput[] = [];
  function walk(cur: VfsNode, relPath: string) {
    if (cur.type === 'file') {
      entries.push({ path: relPath, data: vfsContentToBytes(cur.content ?? '') });
      return;
    }
    for (const child of Object.values(cur.children || {})) {
      walk(child, relPath ? `${relPath}/${child.name}` : child.name);
    }
  }
  walk(node, node.name);

  const archive = createZipArchive(entries);
  const normOut = normalizePath(outZipAbs, '/home/ubuntu');
  const slash = normOut.lastIndexOf('/');
  const parent = slash > 0 ? normOut.slice(0, slash) : '/';
  const withDir = parent !== '/' ? mkdir(vfs, parent, true) : vfs;
  const dataUrl = `data:application/zip;base64,${bytesToBase64(archive)}`;
  const nextVfs = writeFile(withDir, normOut, dataUrl, false);
  return { vfs: nextVfs, fileCount: entries.length, bytes: archive.length };
}

export async function unzipVfsFile(
  vfs: VfsNode,
  zipAbs: string,
  destDirAbs: string,
): Promise<{ vfs: VfsNode; extracted: string[] }> {
  const normZip = normalizePath(zipAbs, '/home/ubuntu');
  const raw = readFile(vfs, normZip);
  if (raw === null) throw new Error(`unzip: arquivo não encontrado: ${normZip}`);

  const bytes = vfsContentToBytes(raw);
  const entries = await extractZipArchive(bytes);
  const normDest = normalizePath(destDirAbs, '/home/ubuntu');
  let nextVfs = mkdir(vfs, normDest, true);
  const extracted: string[] = [];

  for (const entry of entries) {
    const cleanRel = entry.path.replace(/^\/+/, '').replace(/\.\.\//g, '');
    if (!cleanRel) continue;
    const outPath = normalizePath(cleanRel, normDest);
    const slash = outPath.lastIndexOf('/');
    const parent = slash > 0 ? outPath.slice(0, slash) : '/';
    if (parent !== '/') nextVfs = mkdir(nextVfs, parent, true);
    nextVfs = writeFile(nextVfs, outPath, bytesToVfsContent(cleanRel, entry.data), false);
    extracted.push(outPath);
  }

  return { vfs: nextVfs, extracted };
}
