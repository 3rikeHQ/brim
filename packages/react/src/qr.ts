import QRCode from "qrcode";

/** A QR code with softened squares, rounded corner markers and a clear centre for an icon. */
export function qrImage(text: string, color = "#17171c"): string {
  // A quarter of the code may be lost and still read; the centre takes far less.
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "Q" });
  const size = modules.size;
  const quiet = 2;
  const hole = size * 0.11;
  const middle = (size - 1) / 2;
  const inFinder = (row: number, col: number) =>
    (row < 7 && (col < 7 || col >= size - 7)) || (col < 7 && row >= size - 7);

  let dots = "";
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!modules.get(row, col) || inFinder(row, col)) continue;
      if (Math.abs(row - middle) <= hole && Math.abs(col - middle) <= hole) continue;
      // Softened squares. Separate round dots failed to decode at some sizes.
      dots += `<rect x="${col}" y="${row}" width="1.02" height="1.02" rx="0.35"/>`;
    }
  }
  const finder = (x: number, y: number) =>
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="2" fill="none" ` +
    `stroke="${color}" stroke-width="1"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="1"/>`;

  const box = size + quiet * 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-quiet} ${-quiet} ${box} ${box}">` +
    `<rect x="${-quiet}" y="${-quiet}" width="${box}" height="${box}" fill="#fff"/>` +
    `<g fill="${color}">${dots}${finder(0, 0)}${finder(size - 7, 0)}${finder(0, size - 7)}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
