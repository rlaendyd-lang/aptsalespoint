#!/bin/bash
# 랜드 인사이트(Land Insight) 원클릭 복구 및 실행 스크립트 (macOS용)
# 압축을 푼 폴더 안에서 이 파일(복구_및_실행.command)을 더블클릭하면 자동으로 복구 및 실행됩니다.

set -e
cd "$(dirname "$0")"

echo "=================================================="
echo "  랜드 인사이트 (Land Insight) 자동 복구 및 실행"
echo "=================================================="
echo ""

# 1. Node.js 및 npm 설치 확인
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[오류] Node.js가 설치되어 있지 않습니다."
  echo "Homebrew가 있다면 'brew install node'를 실행하거나,"
  echo "https://nodejs.org 에서 LTS 버전을 설치한 뒤 이 파일을 다시 실행해 주세요."
  read -r -p "엔터를 누르면 종료합니다..."
  exit 1
fi

echo "[1/4] Node.js 확인 완료: $(node -v)"

# 2. 환경변수(.env.local) 확인
if [ ! -f ".env.local" ]; then
  echo "[주의] .env.local 파일이 없습니다. API 키(GEMINI_API_KEY, DATA_GO_KR_API_KEY 등)를 .env.local에 넣어주세요."
else
  echo "[2/4] 환경변수(.env.local) 확인 완료"
fi

# 3. 패키지 설치 (node_modules)
if [ ! -d "node_modules" ]; then
  echo "[3/4] 필수 패키지(node_modules) 설치 중... (약 1~2분 소요)"
  npm install
else
  echo "[3/4] 필수 패키지 이미 설치됨 (건너뜀)"
fi

# 4. 프로덕션 빌드 (.next)
if [ ! -d ".next" ]; then
  echo "[4/4] 프로그램 빌드 중... (약 30초~1분 소요)"
  npm run build
else
  echo "[4/4] 빌드 파일 이미 존재함 (건너뜀)"
fi

echo ""
echo "복구가 완료되었습니다! 잠시 후 브라우저에서 랜드 인사이트가 열립니다."
echo "(종료하려면 이 터미널 창을 닫거나 Ctrl+C를 누르세요)"
echo ""

# 백그라운드에서 2초 뒤 브라우저 자동 열기
(sleep 2 && open "http://localhost:3000") &

# 서버 실행
npm run start
