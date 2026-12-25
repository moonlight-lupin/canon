// The recovery key's sheet to print. Its QR code is drawn in the page itself (SVG), never an <img>: the window prints as
// soon as it is written, and a browser that hasn't read the picture by then prints an empty box.
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function recoverySheet(r: { key: string; id: string; qr_svg: string }, church: string, made: string, t: (s: string) => string): string {
  const groups = r.key.split('-');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('Canon recovery key'))}</title>
<style>body{font:15px/1.5 Georgia,'SimSun',serif;margin:18mm;color:#1e2430}h1{font-size:24px;margin:0 0 4px}.k{font:600 22px Consolas,'Courier New',monospace;letter-spacing:.06em;margin:18px 0;line-height:1.7}.m{color:#555;font-size:13px}svg{display:block;width:58mm;height:58mm}ol{padding-left:1.2em}</style></head><body>
<h1>${esc(t('Canon recovery key'))}</h1><div class="m">${esc(church)} · ${esc(made)} · ${esc(t('ID'))} ${esc(r.id)}</div>
<div class="k">${groups.slice(0, 4).map(esc).join(' &nbsp;')}<br>${groups.slice(4).map(esc).join(' &nbsp;')}</div>
${r.qr_svg}
<ol>
<li>${esc(t('Keep this sheet away from the computer Canon runs on: with the church’s important papers, or in a safe.'))}</li>
<li>${esc(t('It opens Canon’s encrypted data if that computer, or its Windows account, is lost or replaced, and it restores the church’s backups on any computer.'))}</li>
<li>${esc(t('Anyone holding it, with a copy of the data or a backup, can read members’ personal data. Don’t photograph it or send it by e-mail.'))}</li>
<li>${esc(t('If a new recovery key is made, this one no longer opens the database; keep it for the backups made before then.'))}</li>
</ol></body></html>`;
}
