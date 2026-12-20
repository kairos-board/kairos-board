// Sección «Línea de tiempo» del tablero (W19, E3; proto D2, renderTimeline, y h1-web.md §6.3). Una franja por
// proyecto con snapshot, en el orden C13 y con los inactivos al final. ←/→ saltan entre bloques; clic o Enter
// abren el panel de tareas; Esc lo cierra y devuelve el foco a quien lo abrió.
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { EstadoHistoria } from "../../estado/tipos";
import { varColor, type ColorIndice } from "../../logica/colores";
import { MESES_CORTOS } from "../../logica/formato";
import { partes } from "../../logica/fechas";
import { inicioProyecto, marcasMes, scrollInicial, ventana, X_HOY } from "../../logica/gantt";
import type { Fila, Plan } from "../../logica/urgencia";
import { GANTT } from "../../textos";
import { InsigniaSalud } from "../comunes/InsigniaSalud";
import { Monograma } from "../comunes/Monograma";
import { Ficha, type DatosFicha } from "./Ficha";
import { FilaPista } from "./FilaPista";
import { Leyenda } from "./Leyenda";
import { PanelTareas } from "./PanelTareas";

interface Abierto {
  id: string;
  ti: number;
  mi: number;
}

function Franja(props: {
  fila: Fila;
  color: ColorIndice;
  historia: EstadoHistoria | undefined;
  hoy: string;
  v: ReturnType<typeof ventana>;
  abierto: Abierto | null;
  onAbrir: (a: Abierto, origen: HTMLElement) => void;
  onCerrar: () => void;
  onFicha: (ancla: HTMLElement | null, datos?: DatosFicha) => void;
}) {
  const f = props.fila;
  const p = f.proyecto;
  const s = p.snapshot;
  const multi = s.tracks.length > 1;
  const inicio = inicioProyecto(props.historia?.estado === "lista" ? props.historia.days : null, p.created_at);
  const abierto = props.abierto?.id === p.id ? props.abierto : null;
  const pistaAbierta = abierto === null ? undefined : s.tracks[abierto.ti];
  const hitoAbierto = abierto === null ? undefined : pistaAbierta?.milestones[abierto.mi];

  return (
    <div className={f.inactivo ? "lane paused" : "lane"} role="listitem" style={{ "--pc": varColor(props.color, f.inactivo) }}>
      {s.tracks.map((t, ti) => {
        const trk =
          multi && t.name ? (
            <span className="trk">
              <span className="k">{GANTT.pista}</span>
              {` ${t.name} · ${GANTT.pct(t.percent)}`}
            </span>
          ) : null;
        return (
          <Fragment key={ti}>
            {ti === 0 ? (
              <div className="lname">
                <div className="head">
                  <Monograma nombre={p.name} />
                  <span className="who">
                    <b>{p.name}</b>
                    <small>
                      {GANTT.pct(s.project.percent)}
                      {multi ? <span className="np">{GANTT.nPistas(s.tracks.length)}</span> : null}
                    </small>
                  </span>
                  <InsigniaSalud salud={f.salud} edad={f.edad} frescura={f.frescura} />
                </div>
                {trk}
              </div>
            ) : (
              <div className="lname sub">{trk}</div>
            )}
            <FilaPista
              nombre={p.name}
              track={t}
              ti={ti}
              multi={multi}
              inicio={inicio}
              hoy={props.hoy}
              v={props.v}
              inactivo={f.inactivo}
              abierto={abierto !== null && abierto.ti === ti ? abierto.mi : null}
              onAbrir={(mi, origen) => props.onAbrir({ id: p.id, ti, mi }, origen)}
              onFicha={props.onFicha}
            />
          </Fragment>
        );
      })}
      {pistaAbierta !== undefined && hitoAbierto !== undefined ? (
        <PanelTareas
          proyecto={p.name}
          etiqueta={GANTT.etiqueta(p.name, pistaAbierta.name)}
          track={pistaAbierta}
          hito={hitoAbierto}
          full={s.detail === "full"}
          onCerrar={props.onCerrar}
        />
      ) : null}
    </div>
  );
}

export function Gantt(props: {
  plan: Plan;
  historias: Record<string, EstadoHistoria>;
  colores: Record<string, ColorIndice>;
  hoy: string;
  onComoSeLee?: (() => void) | undefined;
}) {
  const idTitulo = useId();
  const tlRef = useRef<HTMLDivElement>(null);
  const interiorRef = useRef<HTMLDivElement>(null);
  const origenRef = useRef<HTMLElement | null>(null);
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [ficha, setFicha] = useState<{ ancla: HTMLElement; datos: DatosFicha } | null>(null);

  const v = ventana(props.hoy);
  const filas = [...props.plan.activos, ...props.plan.inactivos];
  const marcas = marcasMes(v);
  const mesInicial = MESES_CORTOS[partes(v.inicio)[1] - 1] ?? "";

  // (W19) En móvil, hoy queda a la vista al cargar.
  useLayoutEffect(() => {
    const tl = tlRef.current;
    const interior = interiorRef.current;
    if (tl === null || interior === null) return;
    const etiquetas = interior.querySelector<HTMLElement>(".lname")?.offsetWidth ?? 0;
    const s = scrollInicial(etiquetas, interior.offsetWidth, tl.clientWidth);
    if (s > 0) tl.scrollLeft = s;
  }, []);

  // La ficha es fixed: al desplazar (la página o el diagrama) se oculta, como en el prototipo.
  useEffect(() => {
    if (ficha === null) return;
    const ocultar = () => setFicha(null);
    window.addEventListener("scroll", ocultar, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", ocultar, { capture: true });
  }, [ficha]);

  const onFicha = (ancla: HTMLElement | null, datos?: DatosFicha) => setFicha(ancla !== null && datos !== undefined ? { ancla, datos } : null);

  const abrir = (a: Abierto, origen: HTMLElement) => {
    const mismo = abierto !== null && abierto.id === a.id && abierto.ti === a.ti && abierto.mi === a.mi;
    setFicha(null);
    if (mismo) {
      setAbierto(null);
      origenRef.current = null;
      return;
    }
    origenRef.current = origen;
    setAbierto(a);
  };

  const cerrar = () => {
    setAbierto(null);
    const origen = origenRef.current;
    origenRef.current = null;
    origen?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      setFicha(null);
      if (abierto !== null) {
        e.preventDefault();
        cerrar();
      }
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const objetivo = e.target as HTMLElement;
    if (!objetivo.matches("button.ms")) return;
    const todos = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button.ms")];
    const i = todos.indexOf(objetivo as HTMLButtonElement);
    const j = e.key === "ArrowRight" ? Math.min(todos.length - 1, i + 1) : Math.max(0, i - 1);
    e.preventDefault();
    todos[j]?.focus();
  };

  return (
    <section className="wrap gantt" aria-labelledby={idTitulo}>
      <div className="sec-h">
        <h2 id={idTitulo}>{GANTT.titulo}</h2>
        <div className="tools">
          <p className="sub">{GANTT.ayuda}</p>
          {props.onComoSeLee !== undefined ? (
            <button className="linkbtn" type="button" onClick={props.onComoSeLee}>
              {GANTT.comoSeLee}
            </button>
          ) : null}
        </div>
      </div>
      <div className="tlbox" onKeyDown={onKeyDown}>
        <div className="tl" ref={tlRef}>
          <div className="tl-in" ref={interiorRef}>
            <div className="tl-head" aria-hidden="true">
              <div className="corner">{GANTT.esquina}</div>
              <div className="axis">
                <span className="m first">{mesInicial}</span>
                {marcas.map((m) => (
                  <span key={m.iso} className="m" style={{ "--x": `${m.x}%` }}>
                    {m.etiqueta}
                  </span>
                ))}
              </div>
            </div>
            <div className="tl-body" role="list" aria-label={GANTT.lista(props.hoy)}>
              {filas.map((f) => (
                <Franja
                  key={f.proyecto.id}
                  fila={f}
                  color={props.colores[f.proyecto.id] ?? 1}
                  historia={props.historias[f.proyecto.id]}
                  hoy={props.hoy}
                  v={v}
                  abierto={abierto}
                  onAbrir={abrir}
                  onCerrar={cerrar}
                  onFicha={onFicha}
                />
              ))}
            </div>
            <div className="tl-foot" aria-hidden="true">
              <div className="corner" />
              <div />
            </div>
            <div className="grid" aria-hidden="true">
              {marcas.map((m) => (
                <span key={m.iso} className="gl" style={{ "--x": `${m.x}%` }} />
              ))}
            </div>
            <div className="overlay" aria-hidden="true">
              <span className="nowline" style={{ "--x": `${X_HOY}%` }} />
              <span className="nowlab" style={{ "--x": `${X_HOY}%` }}>
                {GANTT.hoy}
              </span>
            </div>
          </div>
        </div>
        <div className="tlfoot">
          <Leyenda />
        </div>
      </div>
      {ficha !== null ? <Ficha ancla={ficha.ancla} datos={ficha.datos} /> : null}
    </section>
  );
}
