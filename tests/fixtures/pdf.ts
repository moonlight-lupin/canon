// A small PDF made in the test: each page a staff with notes, a title, and its number (fictional music).
export function musicPdf(pages: number, size = [595, 842]): Buffer {
  const objs: string[] = [];
  const kids = Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (let p = 1; p <= pages; p++) {
    const draw = [`BT /F1 24 Tf 60 760 Td (A Fictional Hymn, page ${p}) Tj ET`, `BT /F1 12 Tf 60 640 Td (Key of G   4/4   Morn- ing light) Tj ET`];
    for (let l = 0; l < 5; l++) draw.push(`0.7 w 60 ${680 + l * 8} m 535 ${680 + l * 8} l S`);
    for (let n = 0; n < 8; n++) draw.push(`${90 + n * 50} ${676 + (n % 5) * 8} 10 7 re f`, `1 w ${99.5 + n * 50} ${680 + (n % 5) * 8} m ${99.5 + n * 50} ${710 + (n % 5) * 8} l S`);
    const s = draw.join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.join(' ')}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + (p - 1) * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => {
    const pos = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return pos;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
