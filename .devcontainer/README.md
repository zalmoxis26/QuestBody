# Abrir QuestBody desde el celular

1. Inicia sesión en GitHub desde el navegador del teléfono y abre:
   https://github.com/codespaces/new?repo=zalmoxis26%2FQuestBody&ref=feat%2Fphase-1-foundation
2. Pulsa **Create codespace**. La primera preparación instala dependencias y puede tardar unos minutos. GitHub puede pedir que habilites Codespaces en la cuenta.
3. Cuando cargue el editor web, abre **Ports** y pulsa el enlace del puerto **8000**. El contenedor levanta Laravel y el navegador abre QuestBody.
4. Regístrate para crear tu propia cuenta y prueba el flujo del perfil. Los datos viven en SQLite dentro del Codespace; cerrar sesión no los borra. No compartas el enlace del puerto: es privado a tu cuenta.
5. Para regresar después, abre **github.com/codespaces** e inicia el mismo Codespace.

Si ya habías creado el Codespace y el puerto quedó vacío, los cambios recientes de arranque requieren recrear ese Codespace desde el enlace; no basta con recargar el navegador. El frontend React se compila con Vite y Laravel sirve los recursos compilados por el mismo puerto 8000. Así el navegador móvil no depende de conectarse a un servidor Vite separado.\n\nEl contenedor usa SQLite para evitar pedir una base MySQL aparte. Laravel y React sí se ejecutan en Codespaces; no es un mock ni una captura. El avatar y las misiones todavía no están implementados y aparecerán como próximos pasos.
