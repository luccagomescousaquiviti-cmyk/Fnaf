#!/bin/bash
# Instala o APK num Android virtual, abre o jogo, inicia a Noite 1 por toque e guarda capturas.
set -x
mkdir -p evidencias
adb install -r app.apk || exit 1
adb logcat -c
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell am start -W -n com.plantao.fornalha/.MainActivity || exit 1
for i in $(seq 1 60); do adb logcat -d -s BFGAME | grep -q BF-PRONTO && break; sleep 5; done
adb logcat -d -s BFGAME | grep -q BF-PRONTO || { adb logcat -d | tail -200; exit 1; }
sleep 20; adb exec-out screencap -p > evidencias/menu.png
adb logcat -d -s BFGAME AndroidRuntime:E > evidencias/log.txt
adb shell pidof com.plantao.fornalha || exit 1
cat evidencias/log.txt
! grep -E "FATAL|ERROR Uncaught" evidencias/log.txt
