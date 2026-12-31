#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody
mkdir -p /tmp/questbody
if ! curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
  nohup php artisan serve --host=0.0.0.0 --port=8000 >/tmp/questbody/laravel.log 2>&1 &
fi
