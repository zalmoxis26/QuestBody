# Abrir QuestBody desde el celular

1. Inicia sesión en GitHub desde el navegador del teléfono y abre:
   https://github.com/codespaces/new?repo=zalmoxis26%2FQuestBody&ref=feat%2Fphase-1-foundation
2. Pulsa **Create codespace**. La primera preparación instala dependencias y puede tardar unos minutos. GitHub puede pedir que habilites Codespaces en la cuenta.
3. Cuando cargue el editor web, abre **Ports** y pulsa el enlace del puerto **8000**. El contenedor levanta Laravel y el navegador abre QuestBody.
4. Regístrate para crear tu propia cuenta y prueba el flujo del perfil. Los datos viven en SQLite dentro del Codespace; cerrar sesión no los borra. No compartas el enlace del puerto: es privado a tu cuenta.
5. Para regresar después, abre **github.com/codespaces** e inicia el mismo Codespace.

## Actualizar el mismo Codespace

En la terminal del proyecto y en la rama `feat/phase-1-foundation`, actualiza las migraciones, el catálogo y la interfaz. El puerto 8000 sirve los recursos compilados.

```bash
git pull --ff-only &&
php artisan config:clear &&
php artisan migrate &&
php artisan db:seed --class=GameContentSeeder &&
npm run build &&
bash .devcontainer/start.sh
```

Abre **Ports → 8000** y recarga la página. Mantén el puerto privado. Si falla la carga de ejercicios, revisa `php artisan migrate:status` y los errores recientes en `storage/logs/laravel*.log`. La salida de la terminal del servidor queda en `/tmp/questbody/laravel.log`.
