#!/usr/bin/env bash
# Clones Langfuse at the commit this example was built against, applies the
# Encore port, and builds what `encore run` needs on a fresh checkout.
#
#   ./setup.sh [directory]   (defaults to ./langfuse)
set -euo pipefail

LANGFUSE_REPO="https://github.com/langfuse/langfuse.git"
LANGFUSE_COMMIT="ce1049696d188e1e6cfcca104c26f95be7751df6"
HERE="$(cd "$(dirname "$0")" && pwd)"
DIR="${1:-langfuse}"

for tool in git node pnpm cargo encore; do
  command -v "$tool" >/dev/null || { echo "missing: $tool (see README.md)" >&2; exit 1; }
done

if [ ! -d "$DIR/.git" ]; then
  git init -q "$DIR"
  git -C "$DIR" remote add origin "$LANGFUSE_REPO"
fi
cd "$DIR"
echo "==> Fetching Langfuse at ${LANGFUSE_COMMIT:0:7}"
git fetch -q --depth 1 origin "$LANGFUSE_COMMIT"
git checkout -q --detach FETCH_HEAD

echo "==> Applying the Encore port"
git apply --whitespace=nowarn "$HERE/langfuse-encore.patch"

echo "==> Installing dependencies"
pnpm install

echo "==> Building Langfuse's native addon (Rust)"
pnpm --filter @langfuse/native run build

echo "==> Generating the Prisma client"
# Prisma reads the URL to load its schema, though codegen never connects.
(cd packages/shared && DATABASE_URL=postgresql://localhost/codegen \
  DIRECT_URL=postgresql://localhost/codegen npx prisma generate --no-hints)

echo "==> Building the shared package"
pnpm --filter @langfuse/shared run build

cat <<EOF

Done. Next, from $DIR:

  cp env.encore.example .env
  ./scripts/encore-migrate.sh
  encore run

See README.md for sending a first trace.
EOF
