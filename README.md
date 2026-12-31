# QuestBody

Entrenamiento RPG: convierte tus registros de actividad física en el progreso de un avatar.

**Estado:** primera entrega de la fase 1. El registro, acceso y perfil funcionan. El avatar, las misiones, el registro de series y el motor de premios se incorporarán en los siguientes bloques de [PLAN.md](PLAN.md).

## Stack

- PHP 8.4+, Composer 2 y Laravel 13.
- Starter kit oficial de Laravel para React 19, TypeScript, Inertia 3, Tailwind CSS 4 y Vite (Vite Plus).
- MySQL 8.4 (InnoDB, utf8mb4); SQLite para pruebas y desarrollo rápido.
- Fortify para acceso por sesión y registro; Wayfinder para las rutas tipadas.
- Node.js 24 y npm 11 solo en desarrollo o compilación del frontend.

## Instalación local

1. Clona el repositorio y entra en él. Habilita PHP con las extensiones de Laravel, incluyendo PDO MySQL, PDO SQLite, mbstring, XML, OpenSSL, curl, ZIP y fileinfo.
2. Crea una base vacía `questbody` en MySQL con un usuario dedicado y permisos sobre esa base (no uses root para la aplicación).
3. Ejecuta:

```bash
composer install
cp .env.example .env
php artisan key:generate
```

4. Edita `.env` con tu conexión MySQL; no subas el archivo a Git. El ejemplo configura español y UTF-8. PHP y la conexión MySQL trabajan en UTC.
5. Instala los recursos y migra:

```bash
php artisan migrate --seed
npm ci
npm run build
php artisan serve
```

Abre http://127.0.0.1:8000. Para trabajar con recarga automática ejecuta `npm run dev` en otra terminal, con el servidor Laravel en ejecución.

### SQLite (alternativa local)

En `.env` cambia `DB_CONNECTION=sqlite` y `DB_DATABASE` por la ruta absoluta a `database/database.sqlite`. Crea ese archivo vacío (p. ej. `touch database/database.sqlite`), luego migra. No reutilices datos de producción.

### Producción sin Node

Construye el frontend en local o en CI:

```bash
npm ci
npm run build
```

Publica `public/build` junto a la aplicación; en el servidor usa `composer install --no-dev --optimize-autoloader`, configura un `.env` privado con `APP_ENV=production`, `APP_DEBUG=false`, HTTPS, correo y credenciales reales, y ejecuta `php artisan migrate --force`. El document root es `public/`. No hace falta ejecutar Node en producción. No se activa SSR en esta fase.

## Primer recorrido y rutas

- `GET /` inicio de QuestBody.
- `/register`, `/login`, `POST /logout`: funcionalidades del starter kit.
- `GET /jugar` (alias compatible `/dashboard`): Inertia selecciona el paso pendiente. El alta del avatar se muestra como pendiente.
- `PUT /juego/perfil`: petición JSON autenticada, con cookie de sesión y CSRF. Recibe `alias`, `goal` (fuerza/resistencia/bienestar), `timezone` IANA y `unit` (kg/lb). Devuelve `profile`, `next_step`, `local_date` y `expires_at` en UTC. No acepta identificadores de propietario para seleccionar la cuenta. Devuelve 401 sin sesión o 422 para campos inválidos.

La zona se confirma en la interfaz y deja de ser editable cuando existe una misión. La fecha civil y la siguiente medianoche se calculan en el servidor, respetando los cambios de horario. Para el MVP no se exige verificar el correo antes de crear el perfil; se preservan las funciones de verificación y recuperación de Fortify. Configura un servicio de correo antes del despliegue.

## Persistencia

La migración `2026_12_31_000000_create_questbody_tables.php` contiene las 12 tablas del juego definidas en el plan. Las relaciones Eloquent son:

- Usuario → jugador (1:1), jugador → avatar (1:1), misiones, inventario y medallas (1:N).
- Plantilla → ejercicio (N:1); misión → plantilla, ejercicio y jugador (N:1).
- Misión → sesión y transacción XP (1:1); sesión → series ordenables por posición.
- Medalla → objeto; jugador → registros de medallas e inventario con unicidad por objeto.

Las metas positivas, fechas únicas por jugador, pago único y UUID/posición por sesión están protegidos por restricciones SQL. Los recursos no se exponen por identificadores hasta que existan sus políticas y operaciones. La comprobación de inventario al equipar y la finalización transaccional corresponden a los bloques posteriores B06 y B09–B13.

La reversión elimina las tablas en orden inverso de dependencia. `migrate:rollback` puede borrar datos; úsalo solamente en una base desechable. El seeder actualmente no crea cuentas ni datos ficticios. B05 incorporará los datos del ejercicio y premios.

## Pruebas

```bash
npm run build
npm run types:check
php artisan test
```

PHPUnit usa SQLite en memoria de forma predeterminada; el workflow de GitHub verifica además MySQL en una base exclusivamente de pruebas. Para ejecutarlo manualmente sobre MySQL, define las variables `DB_CONNECTION=mysql`, `DB_DATABASE=questbody_test` y las credenciales de una **base desechable**, ya que las pruebas reinician su esquema.

## Origen de la base

Starter kit oficial [laravel/react-starter-kit](https://github.com/laravel/react-starter-kit), árbol `84a528fc23936ad091a42c5b3a6b6edb43b1f9bb` (licencia MIT declarada en su composer.json), adaptado a QuestBody. Las imágenes y modelos de ejercicios todavía no se incluyen.

## Vista previa desde celular con GitHub Codespaces

Si no tienes computadora, abre el navegador del teléfono e inicia un Codespace para esta rama:

https://github.com/codespaces/new?repo=zalmoxis26%2FQuestBody&ref=feat%2Fphase-1-foundation

Toca **Create codespace**. El primer arranque instala PHP 8.4, Node 24 y dependencias, configura SQLite y compila React. Laravel sirve ambos en un solo origen por el puerto privado 8000, que GitHub abre en el navegador. Los pasos completos están en [.devcontainer/README.md](.devcontainer/README.md). El contenedor necesita Codespaces habilitado para tu cuenta; el uso está sujeto a la cuota de GitHub.
