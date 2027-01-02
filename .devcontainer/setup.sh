#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody

if ! php -m | grep -qi '^pdo_sqlite$'; then
  echo "Falta la extensión PDO SQLite de PHP."
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
fi
sed -i 's/^DB_CONNECTION=.*/DB_CONNECTION=sqlite/' .env
sed -i "s#^DB_DATABASE=.*#DB_DATABASE=/workspaces/QuestBody/database/database.sqlite#" .env
touch database/database.sqlite

composer install --no-interaction --prefer-dist
if ! grep -qE '^APP_KEY=.+$' .env; then
  php artisan key:generate --force
fi
php artisan migrate --seed --force
npm ci --include=dev
npm run build
bash .devcontainer/start.sh
