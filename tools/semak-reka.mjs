// Semak token reka: node tools/semak-reka.mjs [--ratchet]  (--ratchet = turunkan had ke bilangan semasa)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const baca = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = baca('styles.css'), js = baca('app.js'), html = baca('index.html'), sw = baca('sw.js');
const luarToken = css.replace(/\/\* TOKEN-MULA \*\/[\s\S]*?\/\* TOKEN-TAMAT \*\//, '');
const bil = (s, re) => (s.match(re) || []).length;
const semasa = {
  hexCss: bil(luarToken, /#[0-9A-Fa-f]{6}\b/g),
  hexJs: bil(js, /#[0-9A-Fa-f]{6}\b/g),
  gradien: bil(luarToken, /linear-gradient/g) + bil(js, /linear-gradient/g)
};
const hadFail = new URL('./had-reka.json', import.meta.url);
const had = existsSync(hadFail) ? JSON.parse(readFileSync(hadFail, 'utf8')) : null;
let gagal = 0; const lapor = (ok, t) => { console.log((ok ? 'LULUS ' : 'GAGAL ') + t); if (!ok) gagal++; };
lapor(!/Plus Jakarta/.test(css + html + sw + js), 'tiada "Plus Jakarta" dalam css/html/sw/js');
lapor(!/\[data-theme="(teal|ungu|oren|biru)"\]/.test(css), 'tiada blok tema lama (teal/ungu/oren/biru)');
lapor(!/MINGGU\s*\d/.test(js), 'tiada "MINGGU <nombor>" rekaan');
lapor(!/fonts\.googleapis|fonts\.gstatic/.test(html + sw), 'tiada pautan Google Fonts (fon dihoskan sendiri)');
if (had) for (const k of Object.keys(semasa)) lapor(semasa[k] <= had[k], `${k}: ${semasa[k]} (had ${had[k]})`);
else console.log('Garis dasar (belum ada had):', semasa);
if (process.argv.includes('--ratchet')) { writeFileSync(hadFail, JSON.stringify(semasa, null, 2) + '\n'); console.log('had dikemas:', semasa); }
process.exit(gagal ? 1 : 0);
