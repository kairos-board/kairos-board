// Pantalla del tablero (E1, E3): encabezado, línea de tiempo, «Para hoy», tarjetas activas y «En pausa o terminados».
import { useId, useMemo, useState } from "react";
import type { ClienteApi } from "../../api/cliente";
import type { Board, Proyecto } from "../../api/tipos";
import type { Accion, EstadoHistoria } from "../../estado/tipos";
import { resolverColores, type ColorIndice } from "../../logica/colores";
import { candidatoQuietud, notaVisible } from "../../logica/quietud";
import { resumir } from "../../logica/resumen";
import { saludo } from "../../logica/saludo";
import { planificar } from "../../logica/urgencia";
import type { Prefs } from "../../prefs/prefs";
import { APP, resumenTexto, TABLERO } from "../../textos";
import { TokenUnaVez } from "../config/TokenUnaVez";
import { Gantt } from "../gantt/Gantt";
import { Encabezado } from "./Encabezado";
import { NotaQuietud } from "./NotaQuietud";
import { ParaHoy } from "./ParaHoy";
import { PrimerosPasos } from "./PrimerosPasos";
import { Tarjeta, TarjetaSinEnvio } from "./Tarjeta";

export function Tablero(props: {
  board: Board;
  historias: Record<string, EstadoHistoria>;
  prefs: Prefs;
  hoy: string;
  hora: number;
  api: ClienteApi;
  despachar: (a: Accion) => void;
  onGuardarPrefs: (p: Prefs) => void;
  /** «¿Cómo se lee?» del Gantt: abre la configuración, que empieza con la figura. */
  onComoSeLee?: () => void;
}) {
  const idProyectos = useId();
  const idPausa = useId();
  // (W4) Token del primer proyecto creado desde «Primeros pasos»: vive aquí, fuera del condicional, porque al
  // crearse el proyecto el tablero deja de estar vacío y «Primeros pasos» se desmonta.
  const [token, setToken] = useState<{ token: string; project: Proyecto; server: string } | null>(null);
  const { board, hoy } = props;
  const plan = useMemo(() => planificar(board.projects, hoy), [board, hoy]);
  const colores = useMemo<Record<string, ColorIndice>>(
    () => resolverColores(board.projects.map((p) => p.id), props.prefs.colores),
    [board, props.prefs.colores],
  );
  const texto = board.projects.length === 0 || plan.activos.length + plan.inactivos.length === 0 ? "" : resumenTexto(resumir(plan, props.historias, hoy));
  const color = (id: string) => colores[id] ?? 1;
  // (W15) Una sola nota, para el más quieto que no sea el de «Para hoy»; «Entendido» guarda su clave.
  const quieto = candidatoQuietud(plan.activos, props.historias, hoy, plan.activos[0]?.proyecto.id ?? null);
  const vistas = props.prefs.notasVistas ?? [];
  const entendido = (clave: string) => {
    props.onGuardarPrefs({ ...props.prefs, notasVistas: [...vistas.filter((k) => k !== clave), clave].slice(-20) });
    document.querySelector<HTMLElement>("main h1")?.focus();
  };
  const nota =
    quieto !== null && notaVisible(quieto, vistas) ? (
      <NotaQuietud candidato={quieto} color={color(quieto.fila.proyecto.id)} onEntendido={() => entendido(quieto.clave)} />
    ) : null;

  return (
    <main id="principal">
      <Encabezado hoy={hoy} saludo={saludo(props.hora, props.prefs.nombre ?? null, board.user.login)} resumen={texto} nota={nota} frase={props.prefs.frase !== false} />
      {board.projects.length === 0 ? (
        <PrimerosPasos api={props.api} despachar={props.despachar} onCreado={(project, t, server) => setToken({ token: t, project, server })} />
      ) : (
        <>
          {plan.activos.length + plan.inactivos.length > 0 ? (
            <Gantt plan={plan} historias={props.historias} colores={colores} hoy={hoy} onComoSeLee={props.onComoSeLee} />
          ) : null}
          <ParaHoy plan={plan} colores={colores} />
          {plan.activos.length + plan.sinEnvio.length > 0 ? (
            <section className="wrap" aria-labelledby={idProyectos}>
              <div className="sec-h">
                <h2 id={idProyectos}>{TABLERO.tusProyectos}</h2>
                <span className="sub">{TABLERO.tusProyectosSub}</span>
              </div>
              <div className="cards">
                {plan.activos.map((f) => (
                  <Tarjeta key={f.proyecto.id} fila={f} color={color(f.proyecto.id)} hoy={hoy} />
                ))}
                {plan.sinEnvio.map((p) => (
                  <TarjetaSinEnvio key={p.id} proyecto={p} color={color(p.id)} />
                ))}
              </div>
            </section>
          ) : null}
          {plan.inactivos.length > 0 ? (
            <section className="wrap" aria-labelledby={idPausa}>
              <div className="sec-h">
                <h2 id={idPausa}>{TABLERO.enPausa}</h2>
              </div>
              <div className="cards">
                {plan.inactivos.map((f) => (
                  <Tarjeta key={f.proyecto.id} fila={f} color={color(f.proyecto.id)} hoy={hoy} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
      {token !== null ? (
        <TokenUnaVez
          token={token.token}
          projectId={token.project.id}
          server={token.server}
          tipo="nuevo"
          nombre={token.project.name}
          onCerrar={() => setToken(null)}
        />
      ) : null}
      <footer className="wrap foot">
        <p className="sub">{board.projects.length === 0 ? APP.pieVacio : APP.pie}</p>
      </footer>
    </main>
  );
}
