import qrcode from 'qrcode-generator';

/** Возвращает инлайновый SVG с QR-кодом для ссылки (тёмные модули — currentColor). */
export function qrSvg(text: string, label: string, size = 220): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 2;
  const total = count + quiet * 2;
  let d = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        const x = col + quiet;
        const y = row + quiet;
        d += `M${x} ${y}h1v1h-1z`;
      }
    }
  }
  return (
    `<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="${label}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#FAFAFA"/><path d="${d}" fill="#23272B"/></svg>`
  );
}
