/**
 * 中文数字单位 —— 四位一节，一节一个汉字。
 *
 * 万以下直接显示；以上按「万、亿、兆、京、垓、秭、穰、沟、涧、正、载、极、
 * 恒河沙、阿僧祇、那由他、不可思议、无量、大数」依次顺延（每级 ×10^4）。
 *
 * 例：
 *   9999        → "9999"
 *   10000       → "1万"
 *   123456789   → "1亿2345万6789"
 *   1000000000000 → "1兆"
 */

// 每个单位代表 10^(4 * (i+1))，units[0] = 万。
const UNITS = ['万', '亿', '兆', '京', '垓', '秭', '穰', '沟', '涧', '正', '载', '极',
  '恒河沙', '阿僧祇', '那由他', '不可思议', '无量', '大数'];

/**
 * Format a number with Chinese 4-digit-group units.
 * @param {number} n value to format (floor applied for display)
 * @param {number} maxSegments most segments to show (default 3)
 * @returns {string}
 */
export function fmt(n, maxSegments = 3) {
  if (!Number.isFinite(n)) return '∞';
  n = Math.floor(n);
  if (n < 0) return '-' + fmt(-n, maxSegments);
  if (n < 10000) return String(n);

  // Split into 4-digit groups from the least significant end.
  const groups = []; // [lowGroup, ..., highGroup], each 0..9999
  let rest = n;
  while (rest > 0) {
    groups.push(rest % 10000);
    rest = Math.floor(rest / 10000);
  }

  // Beyond the last unit, fall back to scientific notation.
  if (groups.length > UNITS.length + 1) {
    return n.toExponential(2).replace('+', '');
  }

  // Build "高组单位低组单位..." reading, highest segment first,
  // skipping zero groups (but keeping at most maxSegments segments).
  const parts = [];
  for (let i = groups.length - 1; i >= 0 && parts.length < maxSegments; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const unit = i === 0 ? '' : UNITS[i - 1];
    parts.push(String(g) + unit);
  }
  if (parts.length === 0) return '0';
  return parts.join('');
}

/** Format with one decimal place for small fractional values (e.g. dps). */
export function fmt1(n) {
  if (n < 100 && n % 1 !== 0) return n.toFixed(1);
  return fmt(n);
}