// Measurement helpers shared by every layout pass.
// Called by passes during their measure phase; reading only, never writing.

/**
 * The pixel value of a length custom property on an element. The property must be registered with
 * @property as a <length> (see pages.css), so the browser resolves mm and calc() to px for us.
 */
export function px(el, cssVar) {
  const raw = getComputedStyle(el).getPropertyValue(cssVar).trim();
  const value = Number.parseFloat(raw);
  if (!raw.endsWith("px") || !Number.isFinite(value)) {
    throw new Error(`${cssVar} is not a resolved length (got "${raw}")`);
  }
  return value;
}
