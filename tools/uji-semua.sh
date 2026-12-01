#!/bin/bash
# Satu arahan regression. Jalankan dari akar repo:  bash tools/uji-semua.sh
# Keluar 0 = semua lulus; bukan 0 = ada yang gagal. Jangan gabung ke main jika gagal.
cd "$(dirname "$0")/.." || exit 2
gagal=0
echo "== Semakan kontras warna"; node tools/semak-kontras.mjs | tail -2 || gagal=1
echo "== Semakan reka"; node tools/semak-reka.mjs | tail -4 || gagal=1
echo "== Sintaks app.js / sw.js"; node --check app.js && node --check sw.js && echo "  LULUS" || gagal=1
echo "== Versi sama di semua tempat"
v=$(grep -o "VERSI = '[0-9]*'" app.js | grep -o "[0-9]*")
for n in "sw.js:edutrack-v$v" "sw.js:styles.css?v=$v" "sw.js:app.js?v=$v" "index.html:styles.css?v=$v" "index.html:app.js?v=$v" "version.json:\"v\":\"$v\""; do
  f=${n%%:*}; s=${n#*:}; grep -qF "$s" "$f" && echo "  LULUS  $f ($v)" || { echo "  GAGAL  $f tiada '$s'"; gagal=1; }
done
echo "== Ujian pelayar (data palsu)"
bash tools/pratonton/bina.sh >/dev/null && python3 tools/uji-semua.py || gagal=1
echo; [ $gagal = 0 ] && echo "SEMUA LULUS" || echo "ADA YANG GAGAL"
exit $gagal
