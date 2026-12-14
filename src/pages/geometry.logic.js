// Sheet geometry: rows, header, body and footer of an A4 sheet, and where blocks land on the sheets.
// Pure maths on numbers (px); used by pages.js and by the tests. y = 0 is the top of the first sheet.

const EPS = 0.5; // layout rounds to fractions of a pixel; half a pixel is never a real overlap

/** One sheet = header rows + body rows + footer rows, all whole rows of the same height. */
export function pageGeometry({ pageHeight, deskGap, linesPerPage, headerRows, footerRows }) {
  const bodyRows = linesPerPage - headerRows - footerRows;
  if (bodyRows < 1) throw new Error(`No body rows left: ${linesPerPage} lines, ${headerRows} header, ${footerRows} footer`);
  const row = pageHeight / linesPerPage;
  return {
    row,
    pageHeight,
    deskGap,
    pitch: pageHeight + deskGap,
    headerRows,
    bodyRows,
    footerRows,
    header: headerRows * row,
    body: bodyRows * row,
    footer: footerRows * row,
  };
}

export function sheetAt(y, g) {
  return Math.max(0, Math.floor((y + EPS) / g.pitch));
}

export function bodyTop(sheet, g) {
  return sheet * g.pitch + g.header;
}

export function bodyBottom(sheet, g) {
  return bodyTop(sheet, g) + g.body;
}

/** True when a block from top to bottom lies inside one sheet's body. */
export function fitsInBody(top, bottom, g) {
  const sheet = sheetAt(top, g);
  return top >= bodyTop(sheet, g) - EPS && bottom <= bodyBottom(sheet, g) + EPS;
}

/** Where a block that would start at y really starts: moved to the next body if it would cross a footer. */
export function placeBlock(y, height, g) {
  const sheet = sheetAt(y, g);
  const top = bodyTop(sheet, g);
  if (y < top) return top;
  if (fitsInBody(y, y + height, g)) return y;
  // A block taller than a whole body cannot fit anywhere; it stays where it starts a body.
  if (y <= top + EPS) return y;
  return bodyTop(sheet + 1, g);
}

/** The number of sheets needed for content that ends at y. */
export function sheetCount(y, g) {
  return y <= 0 ? 1 : sheetAt(y - 2 * EPS, g) + 1;
}

/**
 * Plans the fallback paging. blocks: [{ top, height }] measured without any pushes, in order.
 * Returns how far each block must be pushed down, and how many sheets the note fills.
 */
export function planPages(blocks, g) {
  let shift = 0;
  let end = g.header;
  const pushes = blocks.map(({ top, height }) => {
    if (height <= 0) return 0;
    const y = top + shift;
    const placed = placeBlock(y, height, g);
    shift += placed - y;
    end = Math.max(end, placed + height);
    return placed - y;
  });
  return { pushes, sheets: sheetCount(end, g) };
}
