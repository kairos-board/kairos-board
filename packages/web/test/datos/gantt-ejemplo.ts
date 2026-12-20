// Tablero de ejemplo para el Gantt de E3 (W19), generado con el lector real (test/datos/lector.ts).
// Todo es ficticio. El «hoy» de los snapshots es 2026-12-15; el del navegador, 2026-12-16 (15:00 local).
//
// Cálculos a mano (spec/roadmap-v1.md §3–§5, h1-web.md §5.10, ux-tablero.md §11.4):
//
// Riego Fino (1 pista sin nombre). Historial desde el 4 nov; alta el 2 nov.
//   H1 — Sensores [2026-12-05]: 1 de 2 → 50 %; hoy (15) > 5 → overdue. Retraso hasta el 16 dic = 11 días.
//   H2 — Panel    [2026-12-20]: 0 de 1 → 0 %; el anterior está vencido → at_risk (cascada §5).
//   Siguiente: H1 — Sensores, «Calibrar el sensor de humedad».
//
// Tienda Ceiba (2 pistas, detail full; snapTienda de lector.ts). Historial desde el 1 nov; alta el 20 oct.
//   Web   H0 — Catálogo [2026-11-30] 100 % met; H1 — Carrito [2027-01-20] 1 de 4, 20 %, on_time. Pista 43 %.
//   Pagos H0 — Pasarela [2026-12-30 firme] 1 de 3, 33 %, on_time. Faltan 14 días y < 50 % → «en riesgo»
//   anticipado (W18): reloj en el banderín. Proyecto 40 %.
//
// Tesis Sismo (1 pista, detail summary; snapTesis). Historial vacío → inicio = alta (10 nov, 09:00 local).
//   H2 — Capítulo 3 [2027-02-15] 1 de 2, 50 %, on_time. H3 — Capítulo 4 sin fecha → «+1 hito sin fecha».
//   Siguiente tarea null; esperando «Visto bueno de la asesora»; mientras tanto «Redactar la metodología» (H3).
//
// Bitácora Local (estado: pausado → inactivo). Historial vacío; alta el 5 nov.
//   H1 — Exportar [2026-12-28 firme] 0 de 2, 0 %, on_time. Cumpliría la regla del riesgo anticipado
//   (12 días, 0 %), pero un proyecto inactivo no la muestra (§5.10: riesgo = esRiesgoAnticipado y no inactivo).
//
// Huerto Urbano: sin snapshot → no entra al Gantt (h1-web.md §6.3).
//
// Orden C13 esperado en el Gantt (como en el prototipo, plan()): Riego (grupo 0), Tienda (grupo 2, 14 días),
// Tesis (grupo 2, 61 días) y, al final, Bitácora (en pausa). El board del servidor viene en otro orden.
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, dia, idDe, proyecto, vistoHace } from "./fabricas";
import { snapshotDeRoadmaps, snapTesis, snapTienda } from "./lector";

export const ROADMAP_RIEGO = `---
proyecto: Riego Fino
---

# ROADMAP — Riego Fino

## H1 — Sensores [límite 2026-12-05]
- [x] Comprar los sensores
- [ ] Calibrar el sensor de humedad

## H2 — Panel [límite 2026-12-20]
- [ ] Diseñar el panel
`;

export const ROADMAP_BITACORA = `---
proyecto: Bitácora Local
estado: pausado
---

# ROADMAP — Bitácora Local

## H1 — Exportar [límite 2026-12-28 firme]
- [ ] Exportar a CSV
- [ ] Importar notas viejas
`;

export const ROADMAP_HUERTO_LIMITE = `---
proyecto: Huerto Urbano
---

# ROADMAP — Huerto Urbano

## H0 — Semillero [límite 2026-12-15]
- [x] Comprar semillas
- [ ] Preparar macetas
- [ ] Regar a diario
`;

export const ROADMAP_FARO = `---
proyecto: Revista Faro
---

# ROADMAP — Revista Faro

## H0 — Publicación [límite 2027-03-01]
- [x] Enviar el artículo
- [ ] Respuesta del comité [externo]
- [ ] Visto bueno de la editora [externo]
`;

export const IDG = {
  riego: idDe("riegog"),
  tienda: idDe("tiendag"),
  tesis: idDe("tesisg"),
  bitacora: idDe("bitacorag"),
  huerto: idDe("huertog"),
  faro: idDe("farog"),
};

export const snapRiego = snapshotDeRoadmaps("Riego Fino", [{ file: "ROADMAP.md", texto: ROADMAP_RIEGO }]);
export const snapBitacora = snapshotDeRoadmaps("Bitácora Local", [{ file: "ROADMAP.md", texto: ROADMAP_BITACORA }]);
export const snapHuertoLimite = snapshotDeRoadmaps("Huerto Urbano", [{ file: "ROADMAP.md", texto: ROADMAP_HUERTO_LIMITE }]);
export const snapFaro = snapshotDeRoadmaps("Revista Faro", [{ file: "ROADMAP.md", texto: ROADMAP_FARO }]);

export const riegoG = proyecto({ id: IDG.riego, name: "Riego Fino", snapshot: snapRiego, last_seen_at: vistoHace(1), created_at: "2026-11-02T15:00:00.000Z" });
export const tiendaG = proyecto({ id: IDG.tienda, name: "Tienda Ceiba", snapshot: snapTienda, last_seen_at: vistoHace(1), created_at: "2026-10-20T15:00:00.000Z" });
export const tesisG = proyecto({ id: IDG.tesis, name: "Tesis Sismo", snapshot: snapTesis, last_seen_at: vistoHace(1), created_at: "2026-11-10T15:00:00.000Z" });
export const bitacoraG = proyecto({ id: IDG.bitacora, name: "Bitácora Local", snapshot: snapBitacora, last_seen_at: vistoHace(1), created_at: "2026-11-05T15:00:00.000Z" });
export const huertoSinEnvio = proyecto({ id: IDG.huerto, name: "Huerto Urbano", snapshot: null, created_at: "2026-11-06T15:00:00.000Z" });

export const HISTORIAS_G: Record<string, HistoryDay[]> = {
  [IDG.riego]: [dia("2026-11-04", 0, null, 3), dia("2026-12-01", 1, null, 3)],
  [IDG.tienda]: [dia("2026-11-01", 2), dia("2026-12-10", 4)],
  [IDG.tesis]: [],
  [IDG.bitacora]: [],
};

/** Board en el orden del servidor (no el de urgencia). */
export function tableroGantt(login = "ana-dev") {
  return board([tesisG, huertoSinEnvio, bitacoraG, tiendaG, riegoG], login);
}

/** Orden esperado de las franjas del Gantt. */
export const ORDEN_GANTT = ["Riego Fino", "Tienda Ceiba", "Tesis Sismo", "Bitácora Local"];
