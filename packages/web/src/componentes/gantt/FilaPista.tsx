// Fila de una pista en el Gantt (W19; proto D2, trackRow) con la geometría de h1-web.md §5.10. Todas las
// posiciones son números de logica/gantt.ts que llegan al CSS como --x / --w (B9); ningún texto del snapshot
// toca un style. El relleno de cada bloque es milestone.percent del snapshot (pctCss).
import { Fragment } from "react";
import type { Milestone, Track } from "../../api/tipos";
import { diasEntre } from "../../logica/fechas";
import { fechaCorta } from "../../logica/formato";
import { geometriaPista, pctCss, X_HOY, type Ventana } from "../../logica/gantt";
import { hitoPorNombre } from "../../logica/siguiente";
import { GANTT } from "../../textos";
import { Icono, type NombreIcono } from "../comunes/Iconos";
import { Monograma } from "../comunes/Monograma";
import type { DatosFicha } from "./Ficha";

const ESTADO: Record<"overdue" | "at_risk" | "on_time" | "met", { icono: NombreIcono; clase: string }> = {
  overdue: { icono: "late", clase: "ic late-c" },
  at_risk: { icono: "risk", clase: "ic risk-c" },
  on_time: { icono: "ok", clase: "ic ok-c" },
  met: { icono: "met", clase: "ic met-c" },
};

/** Hito al que lleva la píldora: el primero sin completar con ese nombre (o, si no hay, el primero con ese nombre). */
function hitoDestino(t: Track, nombre: string | null): Milestone | null {
  if (nombre === null) return null;
  return hitoPorNombre(t, nombre) ?? t.milestones.find((m) => m.name === nombre) ?? null;
}

export function FilaPista(props: {
  nombre: string;
  track: Track;
  ti: number;
  multi: boolean;
  inicio: { dia: string; fuente: "primer_push" | "alta" };
  hoy: string;
  v: Ventana;
  inactivo: boolean;
  /** Índice (en track.milestones) del hito con el panel abierto en esta pista, o null. */
  abierto: number | null;
  onAbrir: (mi: number, origen: HTMLElement) => void;
  onFicha: (ancla: HTMLElement | null, datos?: DatosFicha) => void;
}) {
  const t = props.track;
  const geo = geometriaPista(t, props.inicio.dia, props.hoy, props.v, props.inactivo);
  const etiqueta = GANTT.etiqueta(props.nombre, t.name);
  const sinFechaNombres = t.milestones.filter((m) => m.deadline === null).map((m) => m.name).join(", ");

  const p = geo.pildora;
  const destino = hitoDestino(t, p?.hitoDestino ?? null);
  const destinoIdx = destino === null ? -1 : t.milestones.indexOf(destino);

  return (
    <div className={props.ti > 0 ? "trow t2" : "trow"}>
      {geo.poste !== null ? <span className={geo.poste.cortado ? "post clip" : "post"} style={{ "--x": `${geo.poste.x}%` }} aria-hidden="true" /> : null}
      {geo.bloques.map((b) => {
        const m = b.hito;
        const d = m.deadline!;
        const fin = b.izq + b.ancho;
        const estimacion = b.riesgo ? diasEntre(props.hoy, d.date) : null;
        const est = ESTADO[d.status];
        const datos: DatosFicha = { etiqueta, hito: m, desde: b.desde, primero: b.esPrimero, semanaPrevia: b.semanaPrevia, fuente: props.inicio.fuente, estimacion };
        const clases = `ms${d.firm ? " firm" : ""}${b.cortadoInicio ? " clip" : ""}${b.angosto ? " narrow" : ""}${b.medio ? " mid" : ""}`;
        const dlClases = `dl${d.firm ? " firm" : ""}${d.status === "overdue" ? " overdue" : ""}`;
        const aria = GANTT.ariaHito({
          etiqueta,
          hito: m.name,
          done: m.done,
          total: m.total,
          percent: m.percent,
          status: d.status,
          fecha: d.date,
          firme: d.firm,
          desde: b.desde,
          estimacion,
          siguiente: b.esSiguiente,
        });
        return (
          <Fragment key={b.milestoneIndex}>
            {b.banderinInicio ? (
              <span className="sl" style={{ "--x": `${b.izq}%` }} aria-hidden="true" title={GANTT.desdeTitulo(props.inicio.fuente)}>
                {GANTT.desde(b.desde)}
              </span>
            ) : null}
            {b.banderinFin ? (
              <span className={dlClases} style={{ "--x": `${fin}%` }} aria-hidden="true">
                {b.riesgo ? <Icono nombre="soon" className="ic soon" /> : null}
                <span className="d">{fechaCorta(d.date)}</span>
              </span>
            ) : null}
            <button
              type="button"
              className={clases}
              style={{ "--x": `${b.izq}%`, "--w": `${b.ancho}%` }}
              aria-expanded={props.abierto === b.milestoneIndex}
              aria-label={aria}
              onMouseEnter={(e) => props.onFicha(e.currentTarget, datos)}
              onMouseLeave={() => props.onFicha(null)}
              onFocus={(e) => props.onFicha(e.currentTarget, datos)}
              onBlur={() => props.onFicha(null)}
              onClick={(e) => {
                props.onFicha(null);
                props.onAbrir(b.milestoneIndex, e.currentTarget);
              }}
            >
              <span className="fill" style={{ width: pctCss(m.percent) }} />
              <span className="tag">
                <Icono nombre={est.icono} className={est.clase} />
                <span className="t">
                  {props.multi && t.name ? <span className="tgtrk">{`${t.name} · `}</span> : null}
                  {m.id}
                </span>
              </span>
            </button>
            {b.retraso !== null ? (
              <span
                className="debt"
                style={{ "--x": `${b.retraso.izq}%`, "--w": `${b.retraso.ancho}%` }}
                title={GANTT.retraso(m.id, diasEntre(b.hasta, props.hoy))}
                aria-hidden="true"
              />
            ) : null}
          </Fragment>
        );
      })}
      {geo.sinFecha !== null && geo.sinFecha.x === null ? (
        <span className="nodate low" title={sinFechaNombres}>
          {GANTT.sinFecha(geo.sinFecha.n)}
        </span>
      ) : null}
      {geo.sinFecha !== null && geo.sinFecha.x !== null ? (
        <span className="nodate" style={{ "--x": `${geo.sinFecha.x}%` }} title={sinFechaNombres}>
          {GANTT.sinFecha(geo.sinFecha.n)}
        </span>
      ) : null}
      {geo.sinFechas ? (
        <span className="nodate" style={{ "--x": `${X_HOY}%` }}>
          {GANTT.sinFechas}
        </span>
      ) : null}
      {geo.remate !== null ? (
        <span className="cap" style={{ "--x": `${geo.remate.x}%` }} aria-hidden="true">
          <Monograma nombre={props.nombre} />
        </span>
      ) : null}
      {p !== null
        ? (() => {
            const comun = {
              className: `pill${p.aDerecha ? " right" : ""}${p.conTallo ? "" : " mw"}`,
              style: { "--x": `${p.x}%` },
              title: GANTT.pildoraTitulo(etiqueta, GANTT.pildoraK[p.k], p.texto, p.k === "mientras" ? t.next.waiting_on : []),
              "aria-label": GANTT.pildoraAria({
                k: GANTT.pildoraK[p.k],
                esperaTerceros: p.k === "mientras" && t.next.waiting_on.length > 0,
                etiqueta,
                texto: p.texto,
                destino: destino?.id ?? p.hitoDestino,
              }),
            };
            const contenido = (
              <>
                <Monograma nombre={props.nombre} />
                <span className="k">{GANTT.pildoraK[p.k]}</span>
                <span className="tx">{p.texto}</span>
              </>
            );
            // Sin hito al que abrir (p. ej. en pausa sin tarea pendiente): no es un botón, solo informa.
            return destinoIdx >= 0 ? (
              <button type="button" {...comun} onClick={(e) => props.onAbrir(destinoIdx, e.currentTarget)}>
                {contenido}
              </button>
            ) : (
              <span role="note" {...comun}>
                {contenido}
              </span>
            );
          })()
        : null}
    </div>
  );
}
