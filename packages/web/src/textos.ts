// Todas las cadenas de la interfaz (DW20). Tono: nota para uno mismo, sin «!» ni frases de deuda (W23).
// Los textos del ROADMAP y del radar son datos no confiables: aquí solo se interpolan como texto plano.
import type { ApiError } from "./api/cliente";
import { enDias, fechaCorta, fechaLarga, haceDias, plural, unirLista } from "./logica/formato";
import type { Resumen } from "./logica/resumen";
import type { DatoViejo, Motivo } from "./logica/urgencia";

const NOTA_BORRADO =
  "Se borraron los datos guardados en este dispositivo. La sesión se cerrará del todo cuando vuelvas a pulsar «Salir» con conexión.";

// ---------- Entrada (ux-tablero.md §12.1; decisiones del orquestador, punto 1) ----------
export const ENTRADA = {
  titulo: "Kairos",
  lema: "En qué proyecto conviene trabajar ahora para llegar a cada fecha.",
  boton: "Entrar con GitHub",
  // Solo en desarrollo: en producción la cadena no llega al bundle.
  demo: import.meta.env.DEV ? "Entrar con la cuenta de demo (desarrollo)" : "",
  hechos: [
    "Kairos solo recibe tu login público de GitHub. No pide acceso a tus repositorios ni a tu correo.",
    "Tu código nunca sale de tu máquina: el CLI envía solo el resumen de tu ROADMAP.",
    "Beta cerrada: por ahora solo entran cuentas invitadas.",
  ],
  ejemplo: {
    tarea: "Escribir el capítulo de resultados",
    proyecto: "Proyecto de ejemplo",
    donde: " · pista Tesis · H2",
    pie: "Así se ve «Para hoy»: una tarea, su proyecto y su fecha.",
  },
  vencida: ["Tu sesión terminó.", "Vuelve a entrar para ver tu tablero. Las sesiones duran 30 días."],
  salio: ["Saliste de Kairos.", "Se borraron de este dispositivo los datos del tablero. Tus preferencias se quedan."],
  /** Tras «Borrar los datos de este dispositivo» sin red: la cookie puede seguir viva (B4). Un solo párrafo. */
  borrado: [NOTA_BORRADO] as const,
} as const;

export const BETA = {
  titulo: "Kairos está en beta cerrada",
  texto: "Entraste con GitHub, pero esa cuenta todavía no tiene acceso. No se guardó ningún dato de ella.",
  otraCuenta: "Si te invitaron con otra cuenta de GitHub, sal de github.com, entra con la cuenta invitada y vuelve a intentarlo aquí.",
  boton: "Volver a intentar con GitHub",
  pie: "Cuando se abra a más personas, esta misma dirección te dejará entrar.",
} as const;

/** Título y detalle de cada error de ?login_error=. */
export const LOGIN_ERRORES: Readonly<Record<string, readonly [string, string]>> = {
  github_denied: ["Cancelaste la entrada en GitHub.", "No pasa nada: cuando quieras, vuelve a pulsar «Entrar con GitHub»."],
  state_mismatch: ["La entrada caducó o se abrió en otra pestaña.", "Vuelve a pulsar «Entrar con GitHub» desde esta misma pestaña."],
  github_error: ["GitHub no respondió como esperábamos.", "Espera un momento y vuelve a intentarlo."],
  not_invited: [BETA.titulo + ".", BETA.texto],
};
const LOGIN_GENERICO = ["No se pudo completar la entrada.", "Vuelve a intentarlo. Si se repite, espera unos minutos."] as const;

/** Partes del aviso de error de login. Nunca devuelve ni contiene el valor crudo. */
export function loginErrorPartes(raw: string | null): readonly [string, string] | null {
  if (raw === null) return null;
  return Object.hasOwn(LOGIN_ERRORES, raw) ? LOGIN_ERRORES[raw]! : LOGIN_GENERICO;
}

export function loginErrorTexto(raw: string | null): string | null {
  const p = loginErrorPartes(raw);
  return p === null ? null : `${p[0]} ${p[1]}`;
}

// ---------- Cabecera, carga y errores ----------
export const APP = {
  marca: "Kairos",
  actualizar: "Actualizar",
  actualizando: "Actualizando…",
  actualizado: "Tablero actualizado.",
  configurar: "Configurar",
  cargando: "Cargando tus proyectos…",
  reintentar: "Reintentar",
  sinConexion: "Sin conexión",
  datosCargados: (cuando: string) => ` · datos cargados el ${cuando}`,
  noActualizo: "No se pudo actualizar.",
  cargadoHoy: (hora: string) => ` Lo que ves se cargó hoy a las ${hora}.`,
  cerrarAviso: "Cerrar el aviso",
  pie: "El porcentaje sale de las casillas de tu ROADMAP. Lo marcado como «estimación» nunca cambia el porcentaje ni el estado.",
  pieVacio: "El servidor solo recibe el resumen de tu ROADMAP, nunca tu código.",
} as const;

/** Texto de un error de la API (h1-web.md §3.1). 401 no tiene texto: la entrada lo explica. */
export function textoErrorApi(e: ApiError): string {
  switch (e?.kind) {
    case "network":
    case "timeout":
      return "No se pudo conectar con el servidor. Revisa tu conexión y vuelve a intentarlo.";
    case "bad_response":
      return "El servidor respondió algo inesperado. Vuelve a intentarlo.";
    case "abortado":
      return "";
    case "http":
      if (e.status === 401) return "";
      if (e.status === 403 && e.code === "bad_origin") return "La petición no salió del tablero. Recarga la página y vuelve a intentarlo.";
      if (e.status === 404) return "Ese proyecto ya no existe. El tablero se actualizó.";
      if (e.status === 429) {
        return e.retryAfterSeconds === null
          ? "Hay demasiadas peticiones seguidas. Vuelve a intentar en unos minutos."
          : `Hay demasiadas peticiones seguidas. Vuelve a intentar en ${Math.max(1, Math.ceil(e.retryAfterSeconds / 60))} min.`;
      }
      return "El servidor tuvo un problema. Vuelve a intentarlo en un momento.";
    default:
      return "El servidor tuvo un problema. Vuelve a intentarlo en un momento.";
  }
}

// ---------- Tablero ----------
export const TABLERO = {
  paraHoy: "Para hoy",
  siTeQueda: "Si te queda tiempo",
  tusProyectos: "Tus proyectos",
  tusProyectosSub: "En el orden en que conviene trabajarlos.",
  enPausa: "En pausa o terminados",
  primerosPasos: "Primeros pasos",
  vacio: "Todavía no hay proyectos. Conectar el primero toma unos 5 minutos.",
  sinEnvios: "Tu proyecto ya existe. Falta el primer envío.",
  sinEnviosVarios: "Tus proyectos ya existen. Falta el primer envío.",
  esperandoEnvio: "Cuando llegue el primer envío, aquí verás la tarea que conviene hacer primero.",
  todoEnPausa: "Todos tus proyectos están en pausa o terminados: no hay tareas pendientes con fecha.",
  esperando: "Esperando: ",
  mientrasTanto: "mientras tanto, ",
  esperandoTerceros: "esperando a terceros",
  sinTarea: "sin tarea pendiente",
  pista: (nombre: string) => `pista ${nombre}`,
  datosDe: (edad: number) => `datos de ${haceDias(edad)}`,
  espera: (que: string) => `; espera ${que}`,
} as const;

export const TARJETA = {
  sigue: "Sigue",
  alVolver: "Al volver",
  esperando: "Esperando:",
  mientrasTanto: "Mientras tanto",
  todoHecho: "todo hecho",
  proximaFecha: "Próxima fecha",
  peso: (hecho: string, total: string) => `${hecho} de ${total} de peso`,
  estimacion: "estimación",
  sinPct: "—",
  pie: (edad: number, commit: string | undefined, full: boolean) =>
    `Datos de ${haceDias(edad)}${commit ? ` · commit ${commit}` : ""} · ${full ? "con tareas" : "solo resumen"}`,
  esperandoEnvio: "Esperando el primer envío",
  despuesDeLink: ["En la carpeta del proyecto, después de ", ", corre:"] as const,
  creado: (fecha: string, hint: string) => `Creado el ${fecha} · token ${hint}…`,
  sinDatos: "Sin datos",
  venceEn: (dleft: number) => (dleft < 0 ? `venció ${haceDias(-dleft)}` : enDias(dleft)),
} as const;

export const SALUD: Readonly<Record<"late" | "risk" | "ok" | "none" | "done" | "paused", string>> = {
  late: "Atrasado",
  risk: "En riesgo",
  ok: "A tiempo",
  none: "Sin fechas",
  done: "Todo hecho",
  paused: "En pausa",
};

export const ESTADO_FECHA: Readonly<Record<"overdue" | "at_risk" | "on_time" | "met", string>> = {
  overdue: "Vencido",
  at_risk: "En riesgo",
  on_time: "A tiempo",
  met: "Cumplido",
};
export const SIN_FECHA = "Sin fecha";
export const FIRME = "firme";

/** «A tiempo, con datos de hace 9 días». */
export function etiquetaSalud(palabra: string, edad: number, fresca: boolean): string {
  return fresca ? palabra : `${palabra}, con datos de ${haceDias(edad)}`;
}

/** Dato viejo: la fecha ya pasó y el snapshot todavía no lo sabe. «H1 vencía el 5 de diciembre (datos del 1 de diciembre)». */
const vencia = (que: string, v: DatoViejo) => `${que} vencía el ${fechaLarga(v.fecha)} (datos del ${fechaLarga(v.datos)})`;

export function motivoTexto(m: Motivo, _multiPista: boolean): string {
  switch (m.k) {
    case "overdue":
      return `${m.hito} venció ${haceDias(m.dias)}`;
    case "at_risk":
      if (m.viejo !== undefined) return vencia(m.hito, m.viejo);
      return m.dleft < 0 ? `${m.hito} está en riesgo y venció ${haceDias(-m.dleft)}` : `${m.hito} está en riesgo y vence ${enDias(m.dleft)}`;
    case "upcoming": {
      const que = `${m.hito}${m.pista ? ` de ${m.pista}` : ""}${m.firme ? " (fecha firme)" : ""}`;
      if (m.viejo !== undefined) return vencia(que, m.viejo);
      return m.dleft < 0 ? `${que} vencía ${haceDias(-m.dleft)}` : `${que} vence ${enDias(m.dleft)}`;
    }
    case "sin_fechas":
      return "No tiene fechas límite pendientes";
    case "en_pausa":
      return "En pausa";
    case "terminado":
      return "Terminado";
  }
}

export function resumenTexto(r: Resumen): string {
  const partes: string[] = [];
  partes.push(`${r.activos} ${plural(r.activos, "proyecto activo", "proyectos activos")}${r.inactivos > 0 ? ` y ${r.inactivos} en pausa` : ""}.`);
  const v = r.vencidas.proyectos;
  const n = r.fechasVencidas;
  if (v.length > 0 && n > 0) {
    const arrastre =
      r.vencidas.arrastrados > 0
        ? `, que ${plural(n, "mueve", "mueven")} ${r.vencidas.arrastrados} ${plural(r.vencidas.arrastrados, "hito", "hitos")} detrás`
        : "";
    partes.push(n === 1 ? `Una fecha vencida, en ${v[0]}${arrastre}.` : `${n} fechas vencidas, en ${unirLista(v)}${arrastre}.`);
  } else if (r.activos > 0) {
    partes.push("Ninguna fecha vencida.");
  }
  if (r.proximaFirme !== null) partes.push(`La próxima fecha firme es el ${fechaLarga(r.proximaFirme.fecha)} (${r.proximaFirme.proyecto}).`);
  if (r.avanceSemana !== null && r.avanceSemana.length > 0) partes.push(`Esta semana hubo avance en ${unirLista(r.avanceSemana)}.`);
  return partes.join(" ");
}

// ---------- Línea de tiempo (E3, W19; proto/direccion-d2.html trackRow, showTip, togglePanel) ----------
type EstadoFecha = keyof typeof ESTADO_FECHA;
/** «venció» / «vencía» (cumplido, decisión de E3) / «vence». */
const verboFecha = (s: EstadoFecha) => (s === "overdue" ? "venció" : s === "met" ? "vencía" : "vence");
const estimacion = (dias: number) => `Estimación: faltan ${dias} ${plural(dias, "día", "días")} y lleva menos de la mitad.`;

export const GANTT = {
  titulo: "Línea de tiempo",
  ayuda: "Cursor sobre un hito: su avance. Clic: sus tareas.",
  comoSeLee: "¿Cómo se lee?",
  esquina: "Proyecto y pista",
  lista: (hoy: string) => `Proyectos en la línea de tiempo. Hoy es ${fechaLarga(hoy)}.`,
  hoy: "Hoy",
  pct: (p: number | null) => (p === null ? "—" : `${p} %`),
  nPistas: (n: number) => ` · ${n} pistas`,
  pista: "pista",
  /** «Tienda Ceiba · pista Pagos». */
  etiqueta: (proyecto: string, pista: string | null) => `${proyecto}${pista ? ` · pista ${pista}` : ""}`,
  desde: (fecha: string) => `desde ${fechaCorta(fecha)}`,
  desdeTitulo: (fuente: "primer_push" | "alta") => (fuente === "primer_push" ? "Día del primer push" : "Día del alta del proyecto"),
  sinFecha: (n: number) => `+${n} ${plural(n, "hito sin fecha", "hitos sin fecha")}`,
  sinFechas: "Sin fechas límite",
  retraso: (id: string, dias: number) => `${id}: ${dias} ${plural(dias, "día", "días")} de retraso`,
  estimacion,
  tareasPeso: (done: number, total: number, p: number | null) =>
    `${done} de ${total} tareas${p === null ? "" : ` · ${p} % del peso`}`,
  // «D de T tareas» siempre en plural, como el prototipo (trackRow, showTip) y las pruebas de E3.
  /** aria-label del bloque: «‹etiqueta›, ‹hito›: D de T tareas, P %. ‹Estado›, vence el ‹fecha›[, fecha firme]. Va del … al ….» */
  ariaHito: (o: {
    etiqueta: string;
    hito: string;
    done: number;
    total: number;
    percent: number | null;
    status: EstadoFecha;
    fecha: string;
    firme: boolean;
    desde: string;
    estimacion: number | null;
    siguiente: boolean;
  }) =>
    `${o.etiqueta}, ${o.hito}: ${o.done} de ${o.total} tareas${o.percent === null ? "" : `, ${o.percent} %`}. ` +
    `${ESTADO_FECHA[o.status]}, ${verboFecha(o.status)} el ${fechaLarga(o.fecha)}${o.firme ? ", fecha firme" : ""}. ` +
    `Va del ${fechaLarga(o.desde)} al ${fechaLarga(o.fecha)}.` +
    (o.estimacion === null ? "" : ` ${estimacion(o.estimacion)}`) +
    (o.siguiente ? " Es el siguiente hito." : ""),
  // Ficha
  estadoFicha: (status: EstadoFecha, fecha: string, firme: boolean) =>
    `${ESTADO_FECHA[status]}: ${verboFecha(status)} el ${fechaLarga(fecha)}${firme ? " (firme)" : ""}`,
  empiezaPrimero: (desde: string, fuente: "primer_push" | "alta") =>
    `Empieza el ${fechaCorta(desde)}, ${fuente === "primer_push" ? "día del primer push" : "día del alta del proyecto"}.`,
  empiezaTras: (desde: string) => `Empieza al terminar el hito anterior (${fechaCorta(desde)}).`,
  empiezaSemanaPrevia: "Vence el mismo día o antes que el hito anterior; se dibuja desde una semana antes.",
  fichaHecho: "Hecho",
  fichaClic: "Clic para ver las tareas",
  // Panel de tareas
  panel: (hito: string, proyecto: string) => `Tareas de ${hito}, ${proyecto}`,
  panelTitulo: (etiqueta: string, hito: string) => `${etiqueta} — ${hito}`,
  cerrar: "Cerrar",
  sinTareas: "Este hito no tiene tareas.",
  resumen: (proyecto: string, id: string, done: number, total: number) =>
    `${proyecto} manda solo el resumen, así que aquí no aparecen sus tareas: de ${id} se sabe que lleva ${done} de ${total}.`,
  resumenSiguiente: ["La siguiente es «", "»."] as const,
  resumenComo: ["Si quieres verlas aquí, pon ", " en ", " y vuelve a hacer ", "."] as const,
  // Píldora de siguiente tarea
  pildoraK: { siguiente: "siguiente", mientras: "mientras tanto", esperando: "esperando a terceros", pausa: "en pausa · al volver" } as const,
  pildoraAria: (o: { k: string; esperaTerceros: boolean; etiqueta: string; texto: string; destino: string | null }) =>
    `${o.esperaTerceros ? "Esperando a terceros. " : ""}${o.k.charAt(0).toLocaleUpperCase("es")}${o.k.slice(1)} en ${o.etiqueta}: ${o.texto}.` +
    (o.destino === null ? "" : ` Abre las tareas de ${o.destino}.`),
  pildoraTitulo: (etiqueta: string, k: string, texto: string, esperando: readonly string[]) =>
    `${etiqueta}: ${esperando.length > 0 ? `esperando a terceros (${esperando.join(", ")}); ` : ""}${k} — ${texto}`,
  // Leyenda (lista del prototipo; «Cómo se lee» queda solo en la configuración)
  leyenda: "Leyenda",
  leyendaHito: "Hito: relleno = hecho, rayado = lo que falta",
  leyendaBanderin: "Banderín: fecha límite del hito (el bloque termina ahí)",
  leyendaBanderinMuestra: "8 ene",
  leyendaFirme: "Fecha firme: borde doble y fecha subrayada doble",
  leyendaPista: "Pista: un ROADMAP del proyecto, con sus propios hitos",
  leyendaPistaMuestra: "pista Web",
  leyendaSiguiente: "Siguiente tarea de la pista, colgada de su hito",
  leyendaSiguienteMuestra: ["siguiente ›", "tarea"] as const,
  leyendaRiesgo: "En riesgo: lo arrastra un hito vencido",
  leyendaEstimacion: "Fecha firme cerca con poco hecho (estimación)",
  leyendaRetraso: "Días de retraso",
  leyendaFresca: "Datos de esta semana",
  leyendaAging: "Punteado: datos de 8 a 14 días",
  leyendaVieja: "Gris: más de 14 días",
} as const;

// ---------- Primeros pasos (ux-tablero.md §12.2) ----------
export const PASOS = {
  p1: "Prepara la carpeta",
  p1a: "En la carpeta de tu proyecto, corre:",
  p1b: ["Crea ", " si no existe, con una plantilla para tus hitos y tareas, y ", ". No envía nada."] as const,
  p2: "Crea el proyecto aquí",
  p2a: ["Te daremos su token una sola vez, con la instrucción ", " para guardarlo en tu máquina."] as const,
  p2hecho: "Hecho",
  p2creado: (nombre: string) => `Creaste «${nombre}». Si no lo enlazaste todavía, rota su token en Configurar y usa `,
  p3: "Envía el primer dato",
  p3a: "Desde la misma carpeta:",
  p3b: "¿Quieres ver antes exactamente qué se envía? ",
  nota: {
    recibe: "Qué recibe Kairos",
    recibeTexto: "El resumen de tu ROADMAP: avance, hitos, fechas y, si lo eliges, las tareas. Nunca tu código.",
    cli: "¿Aún no tienes el CLI?",
    cliTexto: ["Las instrucciones están en el ", "README del repositorio", "."] as const,
    cuanto: "Cuánto toma",
    cuantoTexto: "Unos 5 minutos por proyecto.",
  },
} as const;

// ---------- Línea de comando ----------
export const COMANDO = {
  copiar: "Copiar",
  copiado: "Copiado",
  copiarEtiqueta: (cmd: string) => `Copiar «${cmd}»`,
} as const;

// ---------- Gestión de proyectos (ux-tablero.md §12.3) ----------
export const GESTION = {
  titulo: "Proyectos",
  contador: (n: number) => `${n} de 20`,
  intro: ["Cada proyecto tiene un token para que ", " envíe sus datos. El token se muestra una sola vez, al crear o al rotar."] as const,
  campo: "Nombre del proyecto nuevo",
  campoPasos: "Nombre del proyecto",
  pista: ["Es el nombre que verás en el tablero. Te sugerimos el mismo de ", " en tu ROADMAP."] as const,
  crear: "Crear proyecto",
  creando: "Creando…",
  nombreVacio: "Escribe un nombre para el proyecto.",
  nombreInvalido: "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control.",
  renombrar: "Renombrar",
  rotar: "Rotar token",
  borrar: "Borrar",
  renombrarEtiqueta: (n: string) => `Renombrar «${n}»`,
  rotarEtiqueta: (n: string) => `Rotar el token de «${n}»`,
  borrarEtiqueta: (n: string) => `Borrar «${n}»`,
  nombreNuevoEtiqueta: (n: string) => `Nombre nuevo de «${n}»`,
  guardar: "Guardar",
  guardando: "Guardando…",
  cancelar: "Cancelar",
  meta: (hint: string, desde: string) => ` · token ${hint}… desde el ${desde}`,
  ultimoEnvio: (edad: number) => `Último envío ${haceDias(edad)}`,
  sinEnvios: "Sin envíos todavía",
  borrado: (n: string) => `Se borró «${n}».`,
  renombrado: (n: string) => `Ahora se llama «${n}».`,
  errorGenerico: "No se pudo guardar el nombre. Vuelve a intentarlo.",
} as const;

export const ROTAR = {
  titulo: (n: string) => `¿Rotar el token de «${n}»?`,
  texto1: (hint: string) => `Se crea un token nuevo y el actual (${hint}…) deja de funcionar en ese momento.`,
  texto2: ["Después tendrás que volver a usar ", " en cada máquina o secreto de CI que envíe este proyecto."] as const,
  texto3: "Los datos y el historial no cambian.",
  confirmar: "Rotar token",
  enCurso: "Rotar token…",
  reintentar: "Volver a intentar",
  sinRespuesta: [
    "No llegó la respuesta del servidor.",
    "Si el token alcanzó a rotarse, el anterior ya no funciona y el nuevo no se puede recuperar: vuelve a intentarlo para obtener otro.",
  ] as const,
} as const;

export const BORRAR = {
  titulo: (n: string) => `¿Borrar «${n}»?`,
  conDatos: "Se borran su último snapshot, su historial y su token.",
  sinDatos: "Se borra el proyecto y su token. Todavía no tenía datos.",
  texto2: "Tu ROADMAP y tu código no se tocan: viven en tu máquina. Esto no se puede deshacer.",
  texto3: "Si solo quieres dejar de verlo un tiempo, marca su ROADMAP con «estado: pausado» y queda en «En pausa».",
  confirmar: (n: string) => `Borrar «${n}»`,
  enCurso: "Borrando…",
  fallo: ["No se pudo borrar.", "No cambió nada. Revisa tu conexión y vuelve a intentarlo."] as const,
} as const;

// ---------- Token una sola vez (ux-tablero.md §12.4; decisiones 2 y 3) ----------
export const TOKEN = {
  tituloNuevo: (n: string) => `Proyecto creado: «${n}»`,
  tituloRotado: (n: string) => `Token nuevo de «${n}»`,
  tituloNuevoSolo: "Proyecto creado",
  tituloRotadoSolo: "Token nuevo",
  entrada: "Este es su token. Es lo que usa el CLI para enviar los datos de este proyecto, y solo sirve para eso.",
  copiar: "Copiar token",
  copiado: "Copiado. Pégalo cuando kairos link te lo pida; el portapapeles lo conserva hasta que copies otra cosa.",
  noCopio: "No se pudo copiar solo. El token quedó seleccionado: cópialo con ⌘C o Ctrl+C.",
  aviso: "Este token no se vuelve a mostrar. Si lo pierdes, rótalo.",
  avisoRotado: [" El token anterior ya no funciona. Vuelve a usar ", " en cada máquina o secreto de CI que lo use."] as const,
  enlazar: "Enlázalo en tu máquina",
  instruccion: ["En la carpeta del proyecto (donde está ", "), corre:"] as const,
  pistaPegar: "Te pedirá el token: pégalo y pulsa Enter. No se verá mientras lo pegas; es normal.",
  pistaCi: ["¿Lo usas en CI? Guárdalo como secreto con el nombre ", "."] as const,
  pistaPush: ["Después, ", " envía el primer dato."] as const,
  guardado: "Ya lo guardé",
  guarda: ["Todavía no copiaste el token.", "Si cierras ahora, para tener otro tendrás que rotarlo."] as const,
  volver: "Volver al token",
  cerrarSinCopiar: "Cerrar sin copiar",
} as const;

// ---------- Configuración (ux-tablero.md §12.6) ----------
export const CONFIG = {
  titulo: "Configuración",
  cerrar: "Cerrar",
  intro: "Tus proyectos viven en tu cuenta. El nombre del saludo y los colores se guardan solo en este dispositivo.",
  cuenta: "Cuenta",
  comoLogin: (login: string) => `Entraste con GitHub como ${login}.`,
  salir: "Salir",
  saliendo: "Saliendo…",
  salirNota: "Al salir se borran de este dispositivo los datos del tablero. Tu nombre del saludo y tus colores se quedan.",
  salirFallo: "No se pudo cerrar la sesión. Vuelve a intentarlo.",
  borrarDispositivo: "Borrar los datos de este dispositivo",
  borrarDispositivoNota: NOTA_BORRADO,
  // E2 (ux-tablero.md §12.6)
  comoSeLee: "Cómo se lee un proyecto en la línea de tiempo",
  saludo: "Saludo",
  nombreSaludo: "Nombre en el saludo",
  nombrePorDefecto: "Por defecto, tu login de GitHub.",
  usarLogin: "Usar el login de GitHub",
  nombreInvalido: "El nombre no puede llevar caracteres de control. Escríbelo de nuevo.",
  colores: "Colores de proyecto",
  coloresTexto:
    "Cada proyecto empieza con un color que sale de su id, así que es el mismo en todos tus dispositivos. Cámbialo aquí; puedes repetir colores.",
  alAzar: "Otra combinación al azar",
  predeterminado: "Volver a lo predeterminado",
  predeterminadoNota: "Devuelve el nombre del saludo y los colores a los de fábrica, y vuelve a mostrar las notas que descartaste.",
  predeterminadoListo: "Listo: nombre, colores y notas volvieron a lo predeterminado.",
  frase: "Frase del día",
  fraseMostrar: "Mostrar una frase sobre kairos debajo del saludo",
} as const;

// ---------- Frase del día (h1-web-frase.md) ----------
export const FRASES: readonly { texto: string; autor: string | null }[] = [
  { texto: "«Cuando somos, no solo colaboramos con el tiempo cronológico, sino que también tocamos el kairós y nos liberamos de las restricciones habituales del tiempo.»", autor: "Madeleine L'Engle" },
  { texto: "«El kairós no es mensurable. El kairós es ontológico. En el kairós somos, estamos plenamente en la esencia.»", autor: "Madeleine L'Engle" },
  { texto: "«Hay momentos en los que el kairós, el momento oportuno, se une al logos, la verdad eterna.»", autor: "Paul Tillich" },
  { texto: "«Quiero que mi frágil y dolido corazón reconozca los fugaces kairós, los momentos eternos a medida que pasan.»", autor: null },
  { texto: "«Todo tiene su tiempo, y todo lo que se quiere debajo del cielo tiene su hora.»", autor: "Eclesiastés 3:1" },
  { texto: "«La vida es breve; el arte, largo; la ocasión, fugaz.»", autor: "Hipócrates" },
  { texto: "«Conoce el momento oportuno.»", autor: "Pítaco de Mitilene" },
  { texto: "«Chronos se mide; kairos se reconoce.»", autor: null },
  { texto: "«No todo el tiempo pesa igual: hay horas que deciden semanas.»", autor: null },
  { texto: "«Kairos no es el tiempo que pasa, sino el momento que importa.»", autor: null },
];

// ---------- Nota de quietud (ux-tablero.md §11.5) ----------
export const QUIETUD = {
  ceja: "Una nota",
  etiqueta: "Nota",
  texto: (nombre: string, dias: number) => `${nombre} lleva ${dias} ${plural(dias, "día", "días")} sin moverse.`,
  entendido: "Entendido",
} as const;

// ---------- Detalle y no encontrado ----------
export const DETALLE = {
  volver: "← Tablero",
  volverOculto: " (o pulsa Esc)",
  procedencia: (fecha: string, commit: string | undefined, full: boolean) =>
    `Datos del ${fecha}${commit ? ` · commit ${commit}` : ""} · ${full ? "con tareas" : "solo resumen"}`,
  alias: (n: string) => `En el ROADMAP se llama «${n}».`,
  peso: (hecho: string, total: string, pistas: number) =>
    `${hecho} de ${total} de peso hecho · ${pistas} ${plural(pistas, "pista", "pistas")}`,
  resumen: (n: string) => `${n} manda solo el resumen, así que aquí no aparecen sus tareas: de cada hito se sabe cuántas lleva.`,
  resumenComo: ["Si quieres verlas, pon ", " en ", " y vuelve a hacer ", "."] as const,
  pista: (n: string) => `Pista ${n}`,
  hitos: "Hitos",
  estadoPista: { active: "Activa", paused: "En pausa", done: "Terminada" } as const,
  meta: "Meta: ",
  pesoPista: (hecho: string, total: string) => `${hecho} de ${total} de peso`,
  tareas: (hechas: number, total: number) => `${hechas} de ${total} ${plural(total, "tarea", "tareas")}`,
  siguienteHito: "siguiente hito",
  terceros: "De terceros, pendiente: ",
  deTerceros: "de terceros",
  pesoTarea: (p: string) => `peso ${p}`,
  hecha: "Hecha: ",
  pendiente: "Pendiente: ",
  avisos: "Avisos al leer el ROADMAP",
  sinAvisos: "Sin avisos al leer el ROADMAP.",
  gestionar: "Renombrar, rotar el token o borrar este proyecto",
  sinEnvio: "Este proyecto todavía no tiene datos.",
  borrador: " · alcance en borrador",
  sinMeta: "sin meta escrita.",
  siguiente: "siguiente ›",
  mientrasTanto: "mientras tanto ›",
  esperando: "Esperando: ",
  todoHechoPista: "Todo hecho en esta pista.",
  tareasAbiertas: (hechas: number, total: number) => `Tareas (${hechas} de ${total} hechas)`,
  tareasCerradas: (total: number) => `Ver sus ${total} ${plural(total, "tarea", "tareas")}`,
  pesoHito: (pct: string) => `${pct} del peso`,
  riesgoHito: (dleft: number) =>
    dleft <= 0 ? "vence hoy y lleva menos de la mitad" : dleft === 1 ? "falta 1 día y lleva menos de la mitad" : `faltan ${dleft} días y lleva menos de la mitad`,
  // Historial (W14, ux §12.5)
  historial: "Historial",
  historialSub: "Avance por día, según tus envíos",
  historialCargando: "Cargando el historial…",
  historialFallo: "El historial no cargó.",
  historialReintentar: "Reintentar",
  historialVacio: "Todavía no hay historial: se arma con un envío por día.",
  historialSinPct: "El historial no tiene porcentajes todavía.",
  diasConAvance: (n: number) => `${n} ${plural(n, "día", "días")} con avance (los puntos).`,
  hueco: (desde: string, hasta: string) => `El hueco del ${desde} al ${hasta}: el ROADMAP todavía no tenía casillas, así que no hay porcentaje.`,
  alcanceCrecio: "Si la línea baja sin que deshicieras nada, es que agregaste tareas: el total creció.",
  hoy: "Hoy",
  verDatos: "Ver los datos por día",
  columnas: ["Día", "Avance", "Peso hecho"] as const,
  sinCasillas: "sin casillas",
  pesoDia: (hecho: string, total: string) => `${hecho} de ${total}`,
  tituloPagina: (n: string) => `${n} · Kairos`,
} as const;

export const NO_ENCONTRADO = {
  proyecto: "Ese proyecto no existe o es de otra cuenta.",
  pagina: "Esta página no existe.",
  volver: "Volver al tablero",
} as const;
