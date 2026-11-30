// Semak kontras WCAG token dalam styles.css (antara /* TOKEN-MULA */ dan /* TOKEN-TAMAT */).
// Guna: node tools/semak-kontras.mjs   -> kod keluar 1 jika ada pasangan di bawah minimum.
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const m = css.match(/\/\* TOKEN-MULA \*\/([\s\S]*?)\/\* TOKEN-TAMAT \*\//);
if (!m) { console.log('GAGAL: penanda TOKEN-MULA / TOKEN-TAMAT tiada dalam styles.css'); process.exit(1); }
function blok(sel) {
  const re = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const b = m[1].match(re); const o = {};
  if (b) for (const x of b[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) o[x[1]] = x[2].trim();
  return o;
}
const cerah = blok(':root'), gelap = Object.assign({}, cerah, blok('[data-mode="dark"]'));
function nilai(t, k) { let v = t[k]; for (let i = 0; v && v.startsWith('var(') && i < 4; i++) v = t[v.slice(4, -1)]; return v; }
function lum(h) { h = h.replace('#', ''); const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }
function kontras(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }
// [fg, bg, minimum, penerangan]
const SENARAI = [
  ['--text', '--bg', 4.5], ['--text', '--card', 4.5], ['--text', '--soft', 4.5],
  ['--sub', '--bg', 4.5], ['--sub', '--card', 4.5], ['--sub', '--soft', 4.5],
  ['--muted', '--bg', 4.5], ['--muted', '--card', 4.5],
  ['--emas-teks', '--bg', 4.5], ['--emas-teks', '--card', 4.5], ['--emas-teks', '--soft', 4.5],
  ['--acc', '--bg', 4.5], ['--acc', '--card', 4.5], ['--acc', '--soft', 4.5],
  ['--emas', '--navy', 4.5], ['--on-navy', '--navy', 4.5], ['--on-navy-sub', '--navy', 4.5], ['--emas', '--navy-2', 4.5], ['--on-navy', '--navy-2', 4.5],
  ['--btn-fg', '--btn-bg', 4.5], ['--navy', '--emas', 4.5],
  ['--ok', '--ok-bg', 4.5], ['--bahaya', '--bahaya-bg', 4.5], ['--amaran', '--amaran-bg', 4.5], ['--oren', '--oren-bg', 4.5],
  ['--ok', '--card', 4.5], ['--bahaya', '--card', 4.5]
];
const KELAS = ['#13294F', '#1F6B45', '#9A3412', '#5B3A9A', '#0E6B73', '#8B1E3F']; // 6 warna kelas, putih atasnya
let gagal = 0, bil = 0;
function semak(nama, t) {
  for (const [f, b, min] of SENARAI) {
    const fv = nilai(t, f), bv = nilai(t, b);
    if (!fv || !bv) { console.log(`GAGAL [${nama}] token tiada: ${f} / ${b}`); gagal++; continue; }
    const k = kontras(fv, bv); bil++;
    if (k < min) { console.log(`GAGAL [${nama}] ${f} ${fv} atas ${b} ${bv} = ${k.toFixed(2)} (min ${min})`); gagal++; }
  }
}
semak('cerah', cerah); semak('gelap', gelap);
for (const c of KELAS) { bil++; const k = kontras('#FFFFFF', c); if (k < 4.5) { console.log(`GAGAL [kelas] putih atas ${c} = ${k.toFixed(2)}`); gagal++; } }
console.log(gagal ? `${gagal} pasangan GAGAL daripada ${bil}` : `LULUS: ${bil} pasangan kontras`);
process.exit(gagal ? 1 : 0);
