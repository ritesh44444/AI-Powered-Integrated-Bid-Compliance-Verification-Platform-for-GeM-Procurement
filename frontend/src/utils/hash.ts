import type { AuditRecord, IntegrityCheckResult } from '../types/compliance';

function fallbackDigestHex(input: string): string {
  // Deterministic 64-hex-char fallback only when Web Crypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const parts: string[] = [];
  for (let r = 0; r < 8; r++) {
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    parts.push(((h2 >>> 0) ^ (r * 0x9e3779b1)).toString(16).padStart(8, '0'));
  }
  return parts.join('').slice(0, 64);
}

export async function sha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  return fallbackDigestHex(payload);
}

export function buildAuditPayloadString(
  entry: Omit<AuditRecord, 'record_hash'>
): string {
  return [
    entry.sequence,
    entry.timestamp,
    entry.actor,
    entry.event_type,
    entry.tender_id,
    entry.bidder_id ?? 'NONE',
    entry.summary,
    entry.previous_hash,
  ].join('|');
}

export async function createLinkedAuditRecord(
  entry: Omit<AuditRecord, 'record_hash'>
): Promise<AuditRecord> {
  const payload = buildAuditPayloadString(entry);
  const record_hash = await sha256Hex(payload);
  return { ...entry, record_hash };
}

export async function verifyAuditChain(
  records: AuditRecord[]
): Promise<IntegrityCheckResult> {
  const ordered = [...records].sort((a, b) => a.sequence - b.sequence);
  let expectedPrev = '0'.repeat(64);

  for (const record of ordered) {
    if (record.previous_hash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtSequence: record.sequence,
        verifiedAt: new Date().toISOString(),
      };
    }
    const recomputed = await sha256Hex(buildAuditPayloadString(record));
    if (recomputed !== record.record_hash) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtSequence: record.sequence,
        verifiedAt: new Date().toISOString(),
      };
    }
    expectedPrev = record.record_hash;
  }

  return {
    valid: true,
    checkedCount: ordered.length,
    brokenAtSequence: null,
    verifiedAt: new Date().toISOString(),
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatINRCompact(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return formatINR(amount);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function truncateHash(hash: string, edge = 8): string {
  if (hash.length <= edge * 2 + 3) return hash;
  return `${hash.slice(0, edge)}…${hash.slice(-edge)}`;
}

export interface DiffToken {
  text: string;
  changed: boolean;
}

/**
 * Computes simple token-level diff arrays for side-by-side comparison of
 * extracted document values versus verified government registry values.
 */
export function computeTokenDiff(
  extracted: string,
  verified: string
): { extractedTokens: DiffToken[]; verifiedTokens: DiffToken[]; hasDiff: boolean } {
  const a = extracted.trim();
  const b = verified.trim();
  if (a === b) {
    return {
      extractedTokens: [{ text: a, changed: false }],
      verifiedTokens: [{ text: b, changed: false }],
      hasDiff: false,
    };
  }

  const aWords = a.split(/(\s+)/);
  const bWords = b.split(/(\s+)/);
  const bSet = new Set(bWords.filter((w) => w.trim().length > 0).map((w) => w.toLowerCase()));
  const aSet = new Set(aWords.filter((w) => w.trim().length > 0).map((w) => w.toLowerCase()));

  const extractedTokens: DiffToken[] = aWords.map((part) => ({
    text: part,
    changed: part.trim().length > 0 && !bSet.has(part.toLowerCase()),
  }));

  const verifiedTokens: DiffToken[] = bWords.map((part) => ({
    text: part,
    changed: part.trim().length > 0 && !aSet.has(part.toLowerCase()),
  }));

  // If word sets are identical (e.g., ordering or punctuation change), mark full strings
  const anyExtractedChanged = extractedTokens.some((t) => t.changed);
  const anyVerifiedChanged = verifiedTokens.some((t) => t.changed);
  if (!anyExtractedChanged && !anyVerifiedChanged) {
    return {
      extractedTokens: [{ text: a, changed: true }],
      verifiedTokens: [{ text: b, changed: true }],
      hasDiff: true,
    };
  }

  return { extractedTokens, verifiedTokens, hasDiff: true };
}
