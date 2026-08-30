# Cambios SubPenguin BC XToys

## Version 1.1.2-boost-button

Esta actualizacion agrega reconexion rapida y un modo temporal de intensidad maxima.

### Userscript

- Version subida a `1.1.2-boost-button`.
- El ultimo webhook conectado correctamente queda guardado fuera de `auto_connect`.
- `/subxtoys connect` sin ID reutiliza el ultimo webhook guardado.
- El estado y la lista de conexiones muestran el ultimo webhook guardado.
- Agregado boton flotante `100%`.
- Agregado `/subxtoys boost`, `/subxtoys boost status` y `/subxtoys boost stop`.
- `100%` manda los juguetes soportados al maximo por 30 segundos y despues restaura el estado actual.
- EDGE y 100% no se pueden activar al mismo tiempo.

### XToys

- `xtoys_script.subpenguin.json` ahora acepta niveles directos de `5` a `100` en `toyEvent`.
- Los niveles tradicionales `0` a `4` siguen usando la configuracion de intensidades.

## Version 1.1.1-edge-direct

Esta actualizacion simplifica EDGE para que funcione aunque el personaje no pueda hablar.

### Userscript

- Version subida a `1.1.1-edge-direct`.
- El boton flotante siempre muestra `EDGE` cuando esta inactivo.
- Al pulsar `EDGE`, el modo XToys-only inicia directo por 2 a 5 minutos.
- Eliminado el estado `ASK EDGE`.
- Eliminada la peticion EDGE por chat y el panel flotante de request.
- Eliminados los comandos `/subxtoys request status` y `/subxtoys request cancel`.
- EDGE sigue excluyendo `ItemNipples` e `ItemNipplesPiercings`.

## Version 1.1.0-edge-request

Esta actualizacion adapta la solicitud de `BC-XToys-FULL-Request-3Min-EdgeLock.txt` a nuestra version `SubPenguin`.

### Userscript

- Version subida a `1.1.0-edge-request`.
- Agregado `/subxtoys all`, tambien disponible como `sync`, `syncall` o `resync`.
- Agregado `/subxtoys autosync on|off` para reenviar todos los slots soportados cada 60 segundos.
- Agregado modo `EDGE` XToys-only:
  - Manda `level: 0` a los slots soportados.
  - Excluye `ItemNipples` e `ItemNipplesPiercings`.
  - Dura aleatoriamente entre 2 y 5 minutos.
  - Reenvia nivel 0 cada 30 segundos mientras esta activo.
  - Al terminar o cancelar, restaura el estado actual con sync completo.
- Agregado boton flotante `EDGE`.
- Agregado estado `ASK EDGE` en el boton cuando hubo una interaccion reciente contra el jugador.
- Agregada peticion EDGE de 3 minutos:
  - La ultima persona que interactuo con el jugador queda como posible controladora.
  - Al pulsar `ASK EDGE`, esa persona puede decidir por chat.
  - `edge` o `deny` inicia EDGE.
  - `edge 1` a `edge 15`, o `deny 1` a `deny 15`, inicia EDGE con duracion fija oculta.
  - `continue`, `continua`, `hold`, `sigue` o `seguir` extiende la peticion otros 3 minutos.
- Agregado panel flotante con nombre, miembro, ultima interaccion y temporizador.
- Agregado `/subxtoys request status` y `/subxtoys request cancel`.
- Agregado `/subxtoys edge status` y `/subxtoys edge stop`.

### Diferencias contra el archivo solicitado

- Comandos y textos adaptados a `SubPenguin` y `/subxtoys`.
- Claves de `localStorage` siguen separadas del script original.
- Envio websocket mantiene `JSON.stringify` para evitar JSON roto con nombres raros.
- IDs DOM usan prefijo `SubPenguinXToys...` para evitar choques con BC-XToys original.

### Validacion

- `SubPenguin-BC-XToys.user.js` pasa `node --check`.
- `SubPenguin-BC-XToysLoader.user.js` pasa `node --check`.
- `xtoys_script.subpenguin.json` y `configs/default.json` cargan como JSON valido.
