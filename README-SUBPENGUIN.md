# SubPenguin BC XToys Integration

Version propia inspirada en `ItsNorin/Bondage-Club-XToys-Integration`.

Conecta eventos de Bondage Club con un webhook de XToys para que los cambios de juguetes, vibracion, inflado, shocks y actividades de sala puedan controlar una salida generica en XToys.

## Archivos

- `SubPenguin-BC-XToys.user.js`: userscript para Tampermonkey.
- `SubPenguin-BC-XToysLoader.user.js`: loader opcional para usar si publicas este proyecto en GitHub Pages.
- `xtoys_script.subpenguin.json`: script base para importar/cargar en XToys.
- `configs/default.json`: configuracion inicial recomendada para copiar al control JSON dentro de XToys.
- `README-CAMBIOS.md`: resumen de cambios de la version SubPenguin.

## Instalacion rapida

1. Instala Tampermonkey.
2. Abre `SubPenguin-BC-XToys.user.js` e instalalo como userscript.
3. En XToys, carga/importa `xtoys_script.subpenguin.json`.
4. Inicia el script de XToys y copia el Private Webhook ID.
5. Entra a una sala online en Bondage Club.
6. Ejecuta:

```text
/subxtoys connect WEBHOOK_ID
```

Tambien acepta una URL completa `wss://...` o `ws://...`.

El ultimo webhook conectado correctamente queda guardado. Despues puedes usar `/subxtoys connect` sin ID para reconectar a ese webhook.

## Comandos

```text
/subxtoys
/subxtoys help
/subxtoys status
/subxtoys list
/subxtoys connect WEBHOOK_ID
/subxtoys connect
/subxtoys disconnect
/subxtoys disconnect WEBHOOK_ID
/subxtoys pause
/subxtoys resume
/subxtoys auto_connect
/subxtoys auto_reconnect
/subxtoys punish_shock_level 0|1|2
/subxtoys all
/subxtoys autosync on|off
/subxtoys edge
/subxtoys edge status
/subxtoys edge stop
/subxtoys boost
/subxtoys boost status
/subxtoys boost stop
```

## EDGE y sync

`/subxtoys all` reenvia el estado actual de los slots soportados a XToys.

`/subxtoys autosync on` repite ese envio cada 60 segundos. Si EDGE o 100% esta activo, el sync completo se bloquea temporalmente para no romper el bloqueo.

El boton flotante `EDGE` inicia directo un modo XToys-only que manda nivel 0 durante 2 a 5 minutos y luego restaura el estado actual. Los grupos `ItemNipples` e `ItemNipplesPiercings` quedan excluidos.

EDGE no usa solicitud por chat ni depende de la ultima persona que interactuo contigo, asi que tambien funciona cuando no puedes hablar.

El boton flotante `100%` manda los juguetes soportados al maximo durante 30 segundos. Al terminar, sincroniza de nuevo el estado actual de Bondage Club hacia XToys. Tambien puedes usar `/subxtoys boost`, `/subxtoys boost status` y `/subxtoys boost stop`.

Para usar el boton `100%`, carga/importa la version actualizada de `xtoys_script.subpenguin.json` en XToys.

## Publicar con loader

El loader apunta a una URL editable dentro de `SubPenguin-BC-XToysLoader.user.js`.
Cuando tengas el repo publicado con GitHub Pages, cambia `SCRIPT_URL` por la URL raw/publica del userscript.

## Notas

Esta version usa claves propias de `localStorage`, asi que puede convivir con el userscript original sin compartir conexiones guardadas.
