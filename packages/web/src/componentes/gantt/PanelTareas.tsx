// Panel de tareas de un hito (W19; proto D2, togglePanel). Con detail "full" lista las tareas como texto (nunca
// casillas marcables); con "summary" explica que solo llega el resumen y cómo pasar a "detail": "full".
import type { Milestone, Track } from "../../api/tipos";
import { formatoPeso } from "../../logica/formato";
import { hitoDeSiguiente, TAREA_SIN_TEXTO } from "../../logica/siguiente";
import { DETALLE, GANTT } from "../../textos";
import { ChipEstado } from "../comunes/ChipEstado";

export function PanelTareas(props: {
  proyecto: string;
  etiqueta: string;
  track: Track;
  hito: Milestone;
  full: boolean;
  onCerrar: () => void;
}) {
  const m = props.hito;
  const tareas = m.tasks ?? [];
  const esSiguiente = hitoDeSiguiente(props.track) === m;
  const tareaSiguiente = props.track.next.task;

  let cuerpo;
  if (props.full) {
    cuerpo =
      tareas.length > 0 ? (
        <ul className="tasks">
          {tareas.map((k, i) => {
            const texto = k.text || TAREA_SIN_TEXTO;
            return (
              <li key={i} className={k.done ? "done" : k.external ? "ext" : undefined}>
                <span aria-hidden="true">{k.done ? "☑ " : "☐ "}</span>
                <span className="vh">{k.done ? DETALLE.hecha : DETALLE.pendiente}</span>
                {k.done ? <s>{texto}</s> : <span>{texto}</span>}
                {k.weight !== 1 ? <em>{` ${DETALLE.pesoTarea(formatoPeso(k.weight))}`}</em> : null}
                {k.external ? <em>{` ${DETALLE.deTerceros}`}</em> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>{GANTT.sinTareas}</p>
      );
  } else {
    const [a, b, c, d] = GANTT.resumenComo;
    cuerpo = (
      <div>
        <p>
          {GANTT.resumen(props.proyecto, m.id, m.done, m.total)}
          {esSiguiente && tareaSiguiente !== null ? (
            <>
              {" "}
              {GANTT.resumenSiguiente[0]}
              <b>{tareaSiguiente || TAREA_SIN_TEXTO}</b>
              {GANTT.resumenSiguiente[1]}
            </>
          ) : null}
        </p>
        <p className="meta">
          {a}
          <code>"detail": "full"</code>
          {b}
          <code>kairos.json</code>
          {c}
          <code>kairos push</code>
          {d}
        </p>
      </div>
    );
  }

  return (
    <div className="gpanel" role="region" aria-label={GANTT.panel(m.name, props.proyecto)}>
      <header>
        <h3>{GANTT.panelTitulo(props.etiqueta, m.name)}</h3>
        <ChipEstado milestone={m} />
        <span className="meta">{GANTT.tareasPeso(m.done, m.total, m.percent)}</span>
        <button className="btn close" type="button" onClick={props.onCerrar}>
          {GANTT.cerrar}
        </button>
      </header>
      {cuerpo}
    </div>
  );
}
