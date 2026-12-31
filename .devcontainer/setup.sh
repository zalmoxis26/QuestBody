#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody
php -m | grep -qi '^pdo_sqlite$' || {
  echo "PHP PDO SQLite is required by the mobile preview container."
  exit 1
}

if [[ ! -f .env ]]; then
  cp .env.example .env
fi
sed -i 's/^DB_CONNECTION=.*/DB_CONNECTION=sqlite/' .env
sed -i "s#^DB_DATABASE=.*#DB_DATABASE=/workspaces/QuestBody/database/database.sqlite#" .env
touch database/database.sqlite

composer install --no-interaction --prefer-dist
if ! grep -qE '^APP_KEY=.+
php artisan migrate --force
npm ci
npm run build

bash .devcontainer/start.sh
 .env; then
  php artisan key:generate --force
fi
php artisan migrate --force
npm ci
npm run build

bash .devcontainer/start.sh
