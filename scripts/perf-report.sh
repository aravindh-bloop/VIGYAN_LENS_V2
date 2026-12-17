#!/usr/bin/env bash
# A 5-minute performance session for ONE experiment on a USB-connected Android phone, measured with adb.
#
#   scripts/perf-report.sh <experiment-id> [minutes=5]
#
# 1. Open VIGYAN LENS on the phone, open the experiment (e.g. "magnet") and start measuring.
# 2. Run this script. It resets the counters, samples for the chosen time, then saves everything under
#    perf/<experiment>-<time>/ and prints a summary you can paste into PERF.md.
# Keep the screen on and use the experiment normally while it runs. Needs: adb, a device with USB debugging.
set -euo pipefail
export PATH="$HOME/Android/Sdk/platform-tools:$PATH"
EXP="${1:?usage: perf-report.sh <experiment-id> [minutes]}"
MIN="${2:-5}"
PKG="in.vigyanlens.app"
OUT="perf/${EXP}-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"

adb get-state >/dev/null 2>&1 || { echo "No phone found. Connect it with USB debugging on (try: adb kill-server)."; exit 1; }
PID="$(adb shell pidof "$PKG" | tr -d '\r' | awk '{print $1}')"
[ -n "$PID" ] || { echo "The app is not running. Open it on the phone first."; exit 1; }

echo "Experiment: $EXP · $MIN min · pid $PID · output $OUT"
adb shell dumpsys batterystats --reset >/dev/null
adb shell dumpsys gfxinfo "$PKG" reset >/dev/null 2>&1 || true
adb shell dumpsys battery > "$OUT/battery-start.txt"
adb shell dumpsys meminfo "$PKG" > "$OUT/meminfo-start.txt"

# every 10 s: CPU share of the app, its memory (PSS, KB) and the battery temperature (tenths of a degree C)
: > "$OUT/samples.csv"; echo "t_s,cpu_pct,pss_kb,battery_temp_x10" >> "$OUT/samples.csv"
END=$(( $(date +%s) + MIN * 60 )); START=$(date +%s)
while [ "$(date +%s)" -lt "$END" ]; do
  CPU="$(adb shell top -b -n 1 -p "$PID" 2>/dev/null | awk -v p="$PID" '$1==p {print $9}' | tr -d '\r' | head -1)"
  PSS="$(adb shell dumpsys meminfo "$PKG" 2>/dev/null | awk '/TOTAL PSS:/ {print $3; exit} /^ *TOTAL +[0-9]/ {print $2; exit}' | tr -d '\r')"
  TMP="$(adb shell dumpsys battery | awk '/temperature/ {print $2}' | tr -d '\r')"
  echo "$(( $(date +%s) - START )),${CPU:-},${PSS:-},${TMP:-}" >> "$OUT/samples.csv"
  sleep 10
done

adb shell dumpsys battery > "$OUT/battery-end.txt"
adb shell dumpsys batterystats --charged "$PKG" > "$OUT/batterystats.txt"
adb shell dumpsys meminfo "$PKG" > "$OUT/meminfo-end.txt"
adb shell dumpsys gfxinfo "$PKG" > "$OUT/gfxinfo.txt"
adb shell dumpsys thermalservice > "$OUT/thermal.txt" 2>&1 || true

{
  echo "== $EXP, $MIN min, $(adb shell getprop ro.product.model | tr -d '\r') =="
  echo "-- frames (gfxinfo)";    grep -E "Total frames rendered|Janky frames|50th percentile|90th percentile|95th percentile|99th percentile" "$OUT/gfxinfo.txt" || true
  echo "-- memory PSS KB (first, last, max)"
  awk -F, 'NR>1 && $3!="" {if(!f){f=$3}; l=$3; if($3>m)m=$3} END{print f, l, m}' "$OUT/samples.csv"
  echo "-- CPU % of the app (mean, max)"
  awk -F, 'NR>1 && $2!="" {s+=$2; n++; if($2>m)m=$2} END{if(n) printf "%.1f %.1f\n", s/n, m}' "$OUT/samples.csv"
  echo "-- battery temperature, tenths of C (start, end)"
  echo "$(grep temperature "$OUT/battery-start.txt" | awk '{print $2}') $(grep temperature "$OUT/battery-end.txt" | awk '{print $2}')"
  echo "-- battery level (start, end)"
  echo "$(grep level "$OUT/battery-start.txt" | awk '{print $2}') $(grep level "$OUT/battery-end.txt" | awk '{print $2}')"
  echo "-- estimated app power use (batterystats, mAh)"
  grep -iE "Uid u0a[0-9]+:|Estimated power use" "$OUT/batterystats.txt" | head -5 || true
} | tee "$OUT/summary.txt"
echo "Saved: $OUT/ (summary.txt is what to copy into PERF.md)"
