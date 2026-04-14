#!/bin/bash
set -e

cd "$(dirname "$0")"

echo "══════════════════════════════════════"
echo "  n8n-nodes-postzee — Build & Deploy"
echo "══════════════════════════════════════"
echo ""

VERSION=$(node -p "require('./package.json').version")
echo "Version: $VERSION"
echo ""

# 1. Build
echo "[1/4] Building..."
pnpm run build
echo "  Build OK"
echo ""

# 2. Lint fix
echo "[2/4] Fixing lint..."
pnpm run lintfix 2>/dev/null || true
echo "  Lint fix done"
echo ""

# 3. Lint check
echo "[3/4] Lint check..."
if ! pnpm run lint; then
  echo ""
  echo "  Lint failed. Fix the errors above and try again."
  exit 1
fi
echo "  Lint OK"
echo ""

# 4. Publish
echo "[4/4] Publishing v$VERSION to npm..."

if [ -z "$NPM_TOKEN" ] && [ -f .env.deploy ]; then
  export $(grep -v '^#' .env.deploy | xargs)
fi

if [ -z "$NPM_TOKEN" ]; then
  read -sp "NPM token (postzee-n8n): " NPM_TOKEN
  echo ""
fi

echo "//registry.npmjs.org/:_authToken=$NPM_TOKEN" > .npmrc
npm publish --access public
rm -f .npmrc

echo ""
echo "══════════════════════════════════════"
echo "  Published n8n-nodes-postzee@$VERSION"
echo "══════════════════════════════════════"
