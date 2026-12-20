// Cajón de configuración (W17, W7, W3; ux-tablero.md §12.6): «Cómo se lee», nombre del saludo, colores, gestión de
// proyectos y cuenta. Es un <dialog> modal anclado a la derecha. El nombre y los colores se aplican al cerrar.
import { useEffect, useId, useRef, useState } from "react";
import type { ClienteApi } from "../../api/cliente";
import type { Board } from "../../api/tipos";
import type { Accion } from "../../estado/tipos";
import { coloresAlAzar, resolverColores, type ColorIndice } from "../../logica/colores";
import { normalizarNombre, type Prefs } from "../../prefs/prefs";
import { CONFIG } from "../../textos";
import { Dialogo } from "../comunes/Dialogo";
import { Icono } from "../comunes/Iconos";
import { ComoSeLee } from "../gantt/ComoSeLee";
import { ColoresProyecto } from "./ColoresProyecto";
import { GestionProyectos } from "./GestionProyectos";

export type EstadoSalir = { k: "listo" } | { k: "saliendo" } | { k: "fallo"; sinRed: boolean } | { k: "borrado" };

/** Un carácter de control invalida el nombre del saludo (se rechaza, no se quita en silencio). */
const nombreInvalido = (raw: string) => /\p{Cc}/u.test(raw);

function aleatorio(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
  }
  return Math.random();
}

export function Configuracion(props: {
  board: Board;
  api: ClienteApi;
  despachar: (a: Accion) => void;
  prefs: Prefs;
  onGuardarPrefs: (p: Prefs) => void;
  estadoSalir: EstadoSalir;
  onSalir: () => void;
  onBorrarDispositivo: () => void;
  onCerrar: () => void;
  /** Desde el pie del detalle: abrir con la gestión de proyectos a la vista. */
  enProyectos?: boolean;
}) {
  const idTitulo = useId();
  const idCuenta = useId();
  const idComo = useId();
  const idCampo = useId();
  const idPista = useId();
  const idError = useId();
  const idGestion = useId();
  const campo = useRef<HTMLInputElement>(null);
  const s = props.estadoSalir;
  const login = props.board.user.login;

  const [nombre, setNombre] = useState(props.prefs.nombre ?? "");
  const [error, setError] = useState(false);
  const [elegidos, setElegidos] = useState<Record<string, ColorIndice>>({});
  const [estado, setEstado] = useState("");

  const ids = props.board.projects.map((p) => p.id);
  const colores = resolverColores(ids, { ...props.prefs.colores, ...elegidos });

  useEffect(() => {
    if (!props.enProyectos) return;
    const el = document.getElementById(idGestion);
    if (el !== null && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "start" });
    // Solo al abrir el cajón.
  }, []);

  /** Aplica nombre y colores y cierra. Con un nombre inválido no aplica nada: el cajón sigue abierto con el foco en el campo. */
  const cerrar = () => {
    if (nombreInvalido(nombre)) {
      setError(true);
      campo.current?.focus();
      return;
    }
    const n = normalizarNombre(nombre);
    const cambiaNombre = (n ?? undefined) !== props.prefs.nombre;
    const cambianColores = Object.keys(elegidos).length > 0;
    if (cambiaNombre || cambianColores) {
      const nuevas: Prefs = { ...props.prefs };
      if (n === null) delete nuevas.nombre;
      else nuevas.nombre = n;
      if (cambianColores) nuevas.colores = { ...props.prefs.colores, ...elegidos };
      props.onGuardarPrefs(nuevas);
    }
    props.onCerrar();
  };

  const predeterminado = () => {
    props.onGuardarPrefs({ v: 1, login, ...(props.prefs.tema !== undefined ? { tema: props.prefs.tema } : {}) });
    setNombre("");
    setError(false);
    setElegidos({});
    setEstado(CONFIG.predeterminadoListo);
  };

  return (
    <Dialogo className="drawer" tituloId={idTitulo} onCancelar={cerrar}>
      <div className="dhead">
        <h2 id={idTitulo}>{CONFIG.titulo}</h2>
        <button type="button" className="btn-2" onClick={cerrar}>
          {CONFIG.cerrar}
        </button>
      </div>
      <div className="dbody cfg">
        <p className="sub">{CONFIG.intro}</p>

        <fieldset>
          <legend>{CONFIG.comoSeLee}</legend>
          <ComoSeLee idLeyenda={idComo} />
        </fieldset>

        <fieldset>
          <legend>{CONFIG.saludo}</legend>
          <label className="field2" htmlFor={idCampo}>
            <span>{CONFIG.nombreSaludo}</span>
          </label>
          <input
            ref={campo}
            id={idCampo}
            className="inp"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder={login}
            value={nombre}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? `${idPista} ${idError}` : idPista}
            onChange={(e) => {
              setNombre(e.target.value);
              if (error && !nombreInvalido(e.target.value)) setError(false);
            }}
            onBlur={() => setError(nombreInvalido(nombre))}
          />
          {error ? (
            <p className="ferr" id={idError}>
              <Icono nombre="late" />
              <span>{CONFIG.nombreInvalido}</span>
            </p>
          ) : null}
          <p className="hint" id={idPista}>
            {`${CONFIG.nombrePorDefecto} `}
            <button
              type="button"
              className="linkbtn"
              onClick={() => {
                setNombre("");
                setError(false);
              }}
            >
              {CONFIG.usarLogin}
            </button>
          </p>
        </fieldset>

        <fieldset>
          <legend>{CONFIG.frase}</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={props.prefs.frase !== false}
              onChange={(e) => props.onGuardarPrefs({ ...props.prefs, frase: e.target.checked })}
            />{" "}
            <span>{CONFIG.fraseMostrar}</span>
          </label>
        </fieldset>

        <ColoresProyecto
          proyectos={props.board.projects}
          colores={colores}
          onElegir={(id, c) => setElegidos((x) => ({ ...x, [id]: c }))}
          onAzar={() => setElegidos(coloresAlAzar(ids, aleatorio))}
        />

        <div id={idGestion} className="cfg-gestion">
          <GestionProyectos proyectos={props.board.projects} api={props.api} despachar={props.despachar} />
        </div>

        <section className="cuenta" aria-labelledby={idCuenta}>
          <h3 id={idCuenta}>{CONFIG.cuenta}</h3>
          <p>{CONFIG.comoLogin(login)}</p>
          <button type="button" className="btn-2" disabled={s.k === "saliendo"} onClick={props.onSalir}>
            {s.k === "saliendo" ? CONFIG.saliendo : CONFIG.salir}
          </button>
          <p className="sub">{CONFIG.salirNota}</p>
          {s.k === "fallo" ? (
            <div className="notice err" role="alert">
              <Icono nombre="late" />
              <div>
                <p>{CONFIG.salirFallo}</p>
                {s.sinRed ? (
                  <button type="button" className="btn-2" onClick={props.onBorrarDispositivo}>
                    {CONFIG.borrarDispositivo}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="actions">
            <button type="button" className="btn" onClick={predeterminado}>
              {CONFIG.predeterminado}
            </button>
          </div>
          <p className="hint">{CONFIG.predeterminadoNota}</p>
          <p className="status-line" role="status">
            {estado}
          </p>
        </section>
      </div>
    </Dialogo>
  );
}
