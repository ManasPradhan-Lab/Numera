// A small XML reader for data files (Tally exports): elements, attributes and text. No DTDs, no namespaces needed.
// Tally files carry character references such as &#4; and &#13; that strict parsers refuse; they are read as text here.
export type XNode = { tag: string; attrs: Record<string, string>; children: XNode[]; text: string };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unescapeXml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n === 4 ? '' : Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : ''; }
  return ENT[e.toLowerCase()] ?? m;
});

export function parseXml(src: string): XNode {
  const root: XNode = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack: XNode[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] != null) top.text += m[1];
    else if (m[2]) { const t = m[2].toUpperCase(); for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === t) { stack.length = i; break; } }
    else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of (m[4] || '').matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1].toUpperCase()] = unescapeXml(a[2] ?? a[3] ?? '');
      const n: XNode = { tag: m[3].toUpperCase(), attrs, children: [], text: '' };
      top.children.push(n); if (!m[5]) stack.push(n);
    } else if (m[6] != null) top.text += unescapeXml(m[6]);
  }
  return root;
}

/** All descendants with this tag (depth first). */
export function findAll(n: XNode, tag: string, out: XNode[] = []): XNode[] { for (const c of n.children) { if (c.tag === tag) out.push(c); else findAll(c, tag, out); } return out; }
/** Text of the first descendant with this tag path, e.g. 'LEDGSTREGDETAILS.LIST/GSTIN'. */
export function textOf(n: XNode, path: string): string {
  let cur: XNode | undefined = n;
  for (const t of path.split('/')) { cur = cur && (cur.children.find(c => c.tag === t) ?? findAll(cur, t)[0]); if (!cur) return ''; }
  return (cur?.text || '').trim();
}
