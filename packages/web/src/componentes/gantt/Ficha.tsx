// Ficha del hover/foco de un bloque de hito (W19; proto D2, showTip). Es decorativa (aria-hidden): todo lo que
// dice ya está en el aria-label del botón. Se posiciona con position: fixed; left/top salen de posicionFicha()
// (solo números) y se escriben por CSSOM después de medirla, sin la prop style.
import { useLayoutEffect, useRef } from "react";
import type { Milestone } from "../../api/tipos";
import { pctCss, posicionFicha } from "../../logica/gantt";
import { GANTT } from "../../textos";

export interface DatosFicha {
  etiqueta: string;
  hito: Milestone;
  desde: string;
  primero: boolean;
  semanaPrevia: boolean;
  fuente: "primer_push" | "alta";
  /** Días que faltan si aplica el «en riesgo» anticipado (W18); null si no. */
  estimacion: number | null;
}

export function Ficha(props: { ancla: HTMLElement; datos: DatosFicha }) {
  const ref = useRef<HTMLDivElement>(null);
  const { datos } = props;
  const m = datos.hito;
  const d = m.deadline;

  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const r = props.ancla.getBoundingClientRect();
    const p = posicionFicha(r, { w: el.offsetWidth, h: el.offsetHeight }, { w: window.innerWidth, h: window.innerHeight });
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
  }, [props.ancla, datos]);

  return (
    <div className="tip" aria-hidden="true" ref={ref}>
      <b>{datos.etiqueta}</b>
      <span className="ln">{m.name}</span>
      <span className="tbar">
        <i style={{ width: pctCss(m.percent) }} />
      </span>
      <span className="ln">{GANTT.tareasPeso(m.done, m.total, m.percent)}</span>
      {d !== null ? <span className="ln">{GANTT.estadoFicha(d.status, d.date, d.firm)}</span> : null}
      <span className="ln">{datos.primero
          ? GANTT.empiezaPrimero(datos.desde, datos.fuente)
          : datos.semanaPrevia
            ? GANTT.empiezaSemanaPrevia
            : GANTT.empiezaTras(datos.desde)}</span>
      {datos.estimacion !== null ? <span className="ln">{GANTT.estimacion(datos.estimacion)}</span> : null}
      <span className="ln">{m.complete ? GANTT.fichaHecho : GANTT.fichaClic}</span>
    </div>
  );
}
