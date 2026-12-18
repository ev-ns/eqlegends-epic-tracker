/**
 * Normalize item names for resilient matching between EverQuest Legends
 * inventory dumps (e.g., "+10", "(Exaltation)", hyphens/backticks)
 * and epic quest loot definitions.
 */
export function normalizeItemName(rawName) {
  if (!rawName || typeof rawName !== 'string') {
    return '';
  }

  return rawName
    .trim()
    .replace(/\s*\(Exaltation\)\s*$/i, '')
    .replace(/\s*\+\d+\s*$/, '')
    .replace(/[`’‘]/g, "'")
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Parse a tab-delimited EverQuest inventory dump in memory.
 * Format:
 *   Location	Name	ID	Count	Slots
 *   ...
 *   KeyRing	Name	ID
 *
 * Nothing is written to disk or sent over the network.
 */
export function parseInventoryText(fileText) {
  if (typeof fileText !== 'string' || !fileText.trim()) {
    return { ok: false, entries: [], error: 'The selected file is empty.' };
  }

  const lines = fileText.split(/\r?\n/);
  const entries = [];
  let sawValidHeader = false;
  let currentSection = 'inventory';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    const cols = rawLine.split('\t');
    if (cols.length < 2) {
      continue;
    }

    const col0 = cols[0].trim();
    const col1 = cols[1].trim();
    const col2 = cols[2] ? cols[2].trim() : '';

    if (col0 === 'Location' && col1 === 'Name') {
      sawValidHeader = true;
      currentSection = 'inventory';
      continue;
    }

    if (col0 === 'KeyRing' && col1 === 'Name') {
      sawValidHeader = true;
      currentSection = 'keyring';
      continue;
    }

    if (!col1 || col1.toLowerCase() === 'empty' || col2 === '0') {
      continue;
    }

    entries.push({
      section: currentSection,
      location: col0,
      rawName: col1,
      normalizedName: normalizeItemName(col1),
      id: col2,
      count: cols[3] ? Number(cols[3].trim()) || 1 : 1,
    });
  }

  if (!sawValidHeader && entries.length === 0) {
    return {
      ok: false,
      entries: [],
      error:
        'Unrecognized inventory format. Expected tab-delimited Location/Name/ID/Count/Slots columns.',
    };
  }

  return { ok: true, entries, error: null };
}
