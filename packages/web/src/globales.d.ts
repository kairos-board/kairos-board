// Declaraciones globales de la app.
import "react";

declare module "react" {
  interface CSSProperties {
    /** Color del proyecto: siempre el valor de varColor() (B9). */
    "--pc"?: string;
    /** Gantt: posición y ancho en % de la ventana, siempre números de logica/gantt.ts (B9). */
    "--x"?: string;
    "--w"?: string;
  }
}
