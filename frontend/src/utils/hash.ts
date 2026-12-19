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
