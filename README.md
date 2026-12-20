# Kairos Board

Tablero para desarrolladores con varios proyectos: avance, siguiente hito, siguiente tarea, fechas límite y un radar semanal de noticias por proyecto.

Cada proyecto describe su plan en un `ROADMAP.md` con casillas. El CLI `kairos` calcula el avance en tu máquina y envía al tablero solo un resumen en JSON (el *snapshot*). El servidor nunca lee tu código ni tu repositorio.

## Por qué "Kairos"

En griego hay dos palabras para el tiempo: *chronos*, el tiempo que corre, y *kairos*, el momento oportuno. Este tablero no mide horas; ayuda a ver en qué proyecto conviene trabajar ahora para llegar a cada fecha límite.

## Cómo funciona

1. Escribes tu plan en `ROADMAP.md`: hitos, tareas con casillas y, si quieres, fechas límite.
2. `kairos status` calcula el avance en local. El porcentaje sale solo de las casillas marcadas y sus pesos; nunca de una IA.
3. `kairos push` envía el snapshot al tablero. Antes puedes ver el JSON exacto con `kairos status --dry-run` o `kairos push --dry-run`.

El modelo es *push*: el tablero no se conecta a tu repositorio, solo recibe lo que tú envías.

## El tablero web

Abre [kairos-board.pages.dev](https://kairos-board.pages.dev). El tablero ordena tus proyectos por lo que conviene hacer primero: qué tarea sigue en cada uno, cuándo vence cada hito y cómo avanza en una línea de tiempo con fechas límite. Al abrir un proyecto ves su detalle, su historial y su configuración.

### Entrar con GitHub

Pulsa «Entrar con GitHub». Kairos solo recibe tu login público de GitHub; no pide acceso a tus repositorios ni a tu correo. Por ahora la beta es cerrada: solo entran las cuentas invitadas. Las sesiones duran 30 días. «Salir» borra del dispositivo los datos del tablero.

### Conectar un proyecto

1. En la carpeta del proyecto, corre `kairos init`.
2. En la web, crea el proyecto en «Primeros pasos». El tablero muestra su token una sola vez: cópialo.
3. Corre el comando `kairos link <project_id>` que muestra la web, desde la misma carpeta. Pega el token cuando lo pida; no se ve mientras lo pegas.
4. Envía el avance con `kairos push`. Antes, `kairos push --dry-run` muestra el JSON exacto que se enviaría.

Si pierdes el token, rótalo en la configuración del proyecto. El token anterior deja de funcionar.

### Instalarla como app

La web es una PWA: se instala sin tienda y se abre en su propia ventana.

- **iPhone:** abre el tablero en Safari, pulsa el botón Compartir y elige «Agregar a pantalla de inicio».
- **Android:** abre el tablero en Chrome, abre el menú (⋮) y elige «Instalar aplicación» o «Agregar a la pantalla principal», según la versión.

Sin red, la app muestra la última copia guardada en el dispositivo.

## Estado

En beta cerrada. Hoy funciona:

- El lector del formato de ROADMAP v1, con su especificación y 31 casos de conformidad.
- El CLI: `kairos init`, `status`, `link`, `push` y `hook`.
- El tablero web, en [kairos-board.pages.dev](https://kairos-board.pages.dev): tablero, detalle, línea de tiempo y app instalable.
- La API (Cloudflare Workers + D1), que recibe los envíos del CLI.

Todavía no hay:

- Acceso abierto: la entrada es solo por invitación.
- Paquete en npm: el CLI se instala desde este repositorio.
- Radar semanal de noticias.

## Probarlo desde el repositorio

Necesitas Node 22.19 o superior, pnpm 10 y git.

```sh
git clone https://github.com/kairos-board/kairos-board.git
cd kairos-board
pnpm install
pnpm build
```

Enlaza el CLI para tener el comando `kairos` en tu `PATH`:

```sh
cd packages/cli
npm link
kairos --version
```

Para quitarlo después: `npm uninstall -g kairos-board`.

En la carpeta de cualquier proyecto:

```sh
kairos init
kairos status
```

`kairos init` crea un `ROADMAP.md` de ejemplo (si no existe) y `kairos.json`, la configuración del proyecto, que no contiene secretos y se puede versionar. `kairos status` muestra algo así:

```
mi-proyecto: 0 % (alcance borrador)

ROADMAP.md: 0 %
  H0 — Primer hito: 0 % (0 de 3)
  H1 — Segundo hito: 0 % (0 de 1)
  Siguiente tarea: Primera tarea (H0 — Primer hito)
  Externas pendientes: Algo que depende de otra persona
```

Para ver el JSON exacto que se enviaría, sin enviar nada:

```sh
kairos status --dry-run
```

`kairos --help` lista todos los comandos y opciones.

### Vincular y enviar

`kairos link` vincula la carpeta con un proyecto del tablero y guarda su token fuera del repositorio. Los pasos completos están en [Conectar un proyecto](#conectar-un-proyecto):

```sh
kairos link <project_id>
```

El comando pide el token en un prompt que no lo muestra mientras lo pegas. No escribas el token en la línea de comandos ni en el historial de la shell.

En CI, guarda el token como un secreto del repositorio y pásalo en la variable `KAIROS_TOKEN`. Por ejemplo, en un paso de GitHub Actions, con el CLI ya instalado:

```yaml
- run: kairos push
  env:
    KAIROS_TOKEN: ${{ secrets.KAIROS_TOKEN }}
```

Para enviar el avance en cada commit, instala el hook de git. Nunca bloquea el commit:

```sh
kairos hook install
```

Se quita con `kairos hook uninstall`, y `KAIROS_SKIP_HOOK=1` lo salta en un commit concreto.

## Formato del ROADMAP

Un ejemplo corto:

```markdown
---
proyecto: Mi proyecto
alcance: definido
---

# ROADMAP — Mi proyecto

> **Meta (100 %):** qué significa terminar.

## H0 — Base [límite 2027-01-31]
- [x] Tarea hecha
- [ ] Tarea con más peso (peso 3)
- [ ] Respuesta del cliente [externo]

## H1 — Entrega [límite 2027-03-15 firme]
- [ ] Otra tarea
```

- Cada `## H<n>` es un hito; sus casillas `- [ ]` y `- [x]` son las tareas.
- `(peso N)` cambia cuánto cuenta una tarea; sin etiqueta, pesa 1.
- `[externo]` marca una tarea que depende de terceros: no se propone como siguiente tarea.
- `[límite AAAA-MM-DD]` fija la fecha límite de un hito; `firme` indica que no se puede mover.

En el ejemplo, H0 va al 20 %: 1 de peso hecho sobre 5 (1 + 3 + 1). El proyecto va al 17 %: 1 sobre 6, contando la tarea de H1.

La especificación completa, con todos los casos, está en [`spec/roadmap-v1.md`](spec/roadmap-v1.md). El formato del JSON que se envía está en [`spec/snapshot-v1.schema.json`](spec/snapshot-v1.schema.json), con ejemplos en [`spec/ejemplos/`](spec/ejemplos/). Si escribes un lector en otro lenguaje, compruébalo con los casos de [`spec/casos/`](spec/casos/).

## Contribuir

Requisitos: Node 22.19 o superior y pnpm 10 (la versión exacta está en `packageManager` de `package.json`).

```sh
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm validate:spec
```

Para un solo paquete:

```sh
pnpm --filter @kairos-board/roadmap test
pnpm --filter kairos-board test
pnpm --filter @kairos-board/api test
```

El monorepo tiene estos paquetes:

- `packages/roadmap`: el lector del formato (`@kairos-board/roadmap`).
- `packages/cli`: el CLI `kairos` (paquete `kairos-board`).
- `packages/api`: la API en Cloudflare Workers + D1.
- `spec/`: el contrato público.

Reglas:

- El repositorio es público: usa solo datos de ejemplo. Nunca subas tokens, `.env` ni datos reales.
- Si cambias el formato, actualiza `spec/` y sus casos de conformidad en el mismo cambio.

## Licencia

- `spec/`, `packages/roadmap` y `packages/cli`: [MIT](LICENSE).
- `packages/api` y `packages/web`: [AGPL-3.0](LICENSES/AGPL-3.0.txt). Si ofreces una versión modificada del servidor como servicio, debes publicar su código.
