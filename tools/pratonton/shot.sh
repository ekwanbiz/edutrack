#!/bin/bash
# usage: shot.sh nama "#/laluan" [lebar tinggi] [cerah|gelap]  -> /tmp/bukti/<nama>.png (2x)
W=${3:-390}; H=${4:-844}; MOD=${5:-cerah}
Q=""; [ "$MOD" = "gelap" ] && Q="?mod=gelap"
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=$W,$H --virtual-time-budget=6000 --screenshot=/tmp/bukti/$1.png "file:///tmp/harness/index.html$Q$2" 2>&1 | grep -iv "^$\|soda\|ERROR:" | tail -1
