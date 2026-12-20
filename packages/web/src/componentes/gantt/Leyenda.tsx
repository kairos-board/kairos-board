// Leyenda plegada al pie del Gantt (C38; proto D2, #legend). Es un <details> sin open: la lista del prototipo.
// «Cómo se lee» (la figura) queda solo en la configuración (decisión de E3).
import { ESTADO_FECHA, GANTT } from "../../textos";
import { Icono } from "../comunes/Iconos";

export function Leyenda() {
  return (
    <details className="legend-d">
      <summary>{GANTT.leyenda}</summary>
      <ul className="legend">
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-ms">
              <i />
            </span>
          </span>
          {GANTT.leyendaHito}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-flag">
              <span>{GANTT.leyendaBanderinMuestra}</span>
            </span>
          </span>
          {GANTT.leyendaBanderin}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-ms firm">
              <i />
            </span>
          </span>
          {GANTT.leyendaFirme}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-track">{GANTT.leyendaPistaMuestra}</span>
          </span>
          {GANTT.leyendaPista}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-pill">
              <span className="k">{GANTT.leyendaSiguienteMuestra[0]}</span>
              {GANTT.leyendaSiguienteMuestra[1]}
            </span>
          </span>
          {GANTT.leyendaSiguiente}
        </li>
        <li className="sep" aria-hidden="true" />
        <li>
          <Icono nombre="late" className="ic late-c" />
          {ESTADO_FECHA.overdue}
        </li>
        <li>
          <Icono nombre="risk" className="ic risk-c" />
          {GANTT.leyendaRiesgo}
        </li>
        <li>
          <Icono nombre="ok" className="ic ok-c" />
          {ESTADO_FECHA.on_time}
        </li>
        <li>
          <Icono nombre="met" className="ic met-c" />
          {ESTADO_FECHA.met}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <Icono nombre="soon" className="ic soon" />
          </span>
          {GANTT.leyendaEstimacion}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-debt" />
          </span>
          {GANTT.leyendaRetraso}
        </li>
        <li>
          <span className="smp" aria-hidden="true">
            <span className="s-now">{GANTT.hoy}</span>
          </span>
          {GANTT.hoy}
        </li>
        <li className="sep" aria-hidden="true" />
        <li>
          <span className="health ok" aria-hidden="true">
            <Icono nombre="ok" />
          </span>
          {GANTT.leyendaFresca}
        </li>
        <li>
          <span className="health ok" data-frescura="aging" aria-hidden="true">
            <Icono nombre="ok" />
          </span>
          {GANTT.leyendaAging}
        </li>
        <li>
          <span className="health ok" data-frescura="old" aria-hidden="true">
            <Icono nombre="ok" />
          </span>
          {GANTT.leyendaVieja}
        </li>
      </ul>
    </details>
  );
}
