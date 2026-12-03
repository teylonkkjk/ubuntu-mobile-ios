export interface ContactItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  org: string;
  notes: string;
  favorite?: boolean;
}

function escapeVCardText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

function unescapeVCardText(val: string): string {
  return val.replace(/\\n/gi, '\n').replace(/\\;/g, ';').replace(/\\,/g, ',').replace(/\\\\/g, '\\');
}

/** Exports contacts in standard vCard 3.0 (.vcf) format. */
export function exportVCard(contacts: ContactItem[]): string {
  return contacts
    .map((c) => {
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${escapeVCardText(c.name)}`,
      ];
      if (c.phone.trim()) lines.push(`TEL;TYPE=CELL:${c.phone.trim()}`);
      if (c.email.trim()) lines.push(`EMAIL;TYPE=INTERNET:${c.email.trim()}`);
      if (c.org.trim()) lines.push(`ORG:${escapeVCardText(c.org.trim())}`);
      if (c.notes.trim()) lines.push(`NOTE:${escapeVCardText(c.notes.trim())}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    })
    .join('\r\n');
}

/** Parses one or more BEGIN:VCARD blocks into contact drafts. */
export function parseVCard(raw: string): Omit<ContactItem, 'id' | 'favorite'>[] {
  const normalized = raw.replace(/\r\n[ \t]/g, '').replace(/\r\n/g, '\n');
  const blocks = normalized.split(/BEGIN:VCARD/i).slice(1);
  const results: Omit<ContactItem, 'id' | 'favorite'>[] = [];

  for (const block of blocks) {
    const endIdx = block.search(/END:VCARD/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    let name = '';
    let phone = '';
    let email = '';
    let org = '';
    let notes = '';

    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      const colon = line.indexOf(':');
      if (colon <= 0) continue;
      const keyPart = line.slice(0, colon).toUpperCase();
      const val = line.slice(colon + 1).trim();
      const prop = keyPart.split(';')[0];

      if (prop === 'FN' && !name) name = unescapeVCardText(val);
      else if (prop === 'N' && !name) {
        const parts = val.split(';').map((p) => p.trim()).filter(Boolean);
        name = parts.reverse().join(' ');
      } else if (prop === 'TEL' && !phone) phone = val;
      else if (prop === 'EMAIL' && !email) email = val;
      else if (prop === 'ORG' && !org) org = unescapeVCardText(val.replace(/;+$/, ''));
      else if (prop === 'NOTE' && !notes) notes = unescapeVCardText(val);
    }

    if (name || phone || email) {
      results.push({
        name: name || phone || email || 'Contato',
        phone,
        email,
        org,
        notes,
      });
    }
  }

  return results;
}
