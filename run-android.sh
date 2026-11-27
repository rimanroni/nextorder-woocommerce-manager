#!/usr/bin/env bash
# Android helper: sets SDK paths, starts emulator if possible, then runs the app.
export ANDROID_HOME="/c/Users/riman/AppData/Local/Android/Sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"

if ! adb devices | grep -q 'device$'; then
  echo "No device. Trying emulator Medium_Phone_API_37.0 ..."
  nohup emulator -avd Medium_Phone_API_37.0 >/tmp/nextorder-emulator.log 2>&1 &
  ok=no
  for i in $(seq 1 40); do
    if adb devices | grep -q 'device$'; then ok=yes; break; fi
    sleep 1
  done
  if [ "$ok" != "yes" ]; then
    echo "Emulator failed (BIOS virtualization is OFF). Use a USB phone with USB debugging ON."
    exit 1
  fi
fi
adb devices
npm run android