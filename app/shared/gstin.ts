// GST-09 GSTIN check, shared by the API and the screens. Offline only: format, state code, embedded PAN and the
// check character (15th) worked out from the first 14 the way the GST portal does (mod 36, factors 1 and 2 in turn).
// Whether a GSTIN is active or cancelled on the portal needs a GST Suvidha Provider and is not checked here.
const C = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const GSTIN_FORMAT = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
/** Special GSTINs (UN bodies, non-resident OIDAR, TDS/TCS) have other layouts; they are left to the portal. */
const OTHER = /^[0-9]{2}[0-9A-Z]{13}$/;

export function gstinCheckChar(g: string) {
  let s = 0;
  for (let i = 0; i < 14; i++) { const v = C.indexOf(g[i]); if (v < 0) return null; const p = v * (i % 2 ? 2 : 1); s += Math.floor(p / 36) + (p % 36); }
  return C[(36 - (s % 36)) % 36];
}

/** States and UTs by GST state code (01 to 38, 97 other territory, 99 centre jurisdiction). */
export const validState = (code: string) => { const n = Number(code); return (n >= 1 && n <= 38) || n === 97 || n === 99; };

/** null when the GSTIN passes every offline check, else what is wrong in plain words. */
export function gstinProblem(raw: string | null | undefined): string | null {
  const g = String(raw ?? '').trim().toUpperCase();
  if (!g) return null;
  if (g.length !== 15) return `A GSTIN has 15 characters; this one has ${g.length}`;
  if (!validState(g.slice(0, 2))) return `${g.slice(0, 2)} is not a GST state code`;
  if (!GSTIN_FORMAT.test(g)) return OTHER.test(g) ? null : 'GSTIN is not in the right format (e.g. 27AAPFU0939F1ZV)';
  const ch = gstinCheckChar(g);
  if (ch !== g[14]) return `The last character should be ${ch} for this GSTIN: one of the characters is probably mistyped`;
  return null;
}
