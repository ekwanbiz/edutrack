#!/bin/bash
# Bina harness: salinan app + Supabase palsu (data rekaan) ke /tmp/harness. Jalankan dari akar repo.
set -e
rm -rf /tmp/harness && mkdir -p /tmp/harness /tmp/bukti
cp -r index.html styles.css app.js config.js sw.js icons manifest.webmanifest vendor /tmp/harness/
[ -d fonts ] && cp -r fonts /tmp/harness/ || true
cp tools/pratonton/supabase-palsu.js /tmp/harness/vendor/supabase.js
# Harness sahaja: ?mod=gelap menetapkan et_mod=dark sebelum app dimuat (bukan sebahagian app)
sed -i 's#<script#<script>try{if(/mod=gelap/.test(location.search))localStorage.setItem("et_mod","\\"dark\\"");}catch(e){}</script><script#' /tmp/harness/index.html
echo "harness sedia: /tmp/harness"
