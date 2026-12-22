# Runs inside the "Android check" job, on a simulated phone that is thrown away afterwards.
O=/tmp/out
adb shell 'echo "chrome --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
sleep 20 # let the phone settle after starting
adb install public/enroute.apk 2>&1 | tee $O/run.txt
adb shell am start -W -n com.enrouteconsultants.app/com.google.androidbrowserhelper.trusted.LauncherActivity 2>&1 | tee -a $O/run.txt
sleep 25
adb exec-out screencap -p > $O/open.png
adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell monkey -p com.enrouteconsultants.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 12
adb exec-out screencap -p > $O/reopen.png
adb shell dumpsys activity activities | grep -E 'ResumedActivity' >> $O/run.txt
adb shell pm get-app-links com.enrouteconsultants.app >> $O/run.txt 2>&1
adb shell dumpsys package com.android.chrome | grep versionName | head -1 >> $O/run.txt
adb logcat -d | grep -iE 'AndroidRuntime|digital|asset ?link|OriginVerif|TWA' | tail -30 >> $O/run.txt
! adb logcat -d | grep -q "Process: com.enrouteconsultants.app" && grep -q "ResumedActivity.*chrome" $O/run.txt
