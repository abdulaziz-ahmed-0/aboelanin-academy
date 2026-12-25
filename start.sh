#!/usr/bin/env bash
# أبوالعنين أكاديمي — تشغيل المنصة بنقرة.
# (نفس الملف بيتستخدم على ماك باسم start.command وعلى لينكس باسم start.sh)

cd "$(dirname "$0")" || exit 1

pause_on_error() {
  echo ""
  read -r -p "اضغط Enter عشان تقفل النافذة..." _ || true
}

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "============================================================"
  echo " Node.js مش متسطّب على الجهاز."
  echo " نزّله من https://nodejs.org (اختار LTS) وسطّبه،"
  echo " وبعدها شغّل الملف ده تاني."
  echo "============================================================"
  pause_on_error
  exit 1
fi

node "./start.mjs" "$@"
code=$?

if [ "$code" -ne 0 ]; then
  echo ""
  echo "============================================================"
  echo " تم إيقاف التشغيل مع خطأ (كود $code)."
  echo " راجع الرسالة اللي فوق."
  echo "============================================================"
  pause_on_error
fi

exit "$code"
