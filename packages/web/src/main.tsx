// Punto de entrada: estilos y montaje de <App/> en #raiz. Sin scripts ni estilos inline (CSP de H1-5).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { registrarSW } from "./sw/registrar";
import "./estilos/escala.css";
import "./estilos/temas/cuaderno.css";
import "./estilos/componentes/base.css";
import "./estilos/componentes/tablero.css";
import "./estilos/componentes/tarjetas.css";
import "./estilos/componentes/dialogos.css";
import "./estilos/componentes/detalle.css";
import "./estilos/componentes/gantt.css";
import "./estilos/componentes/entrada.css";
import "./estilos/movimiento.css";

const raiz = document.getElementById("raiz");
if (raiz !== null) {
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

registrarSW();
