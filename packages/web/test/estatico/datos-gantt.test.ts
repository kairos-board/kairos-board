// Comprueba los datos de ejemplo de E3 (test/datos/gantt-ejemplo.ts): que cumplen spec/snapshot-v1.schema.json
// y que el lector da lo que calculé a mano en la cabecera de ese archivo. Si esto falla, las pruebas del Gantt
// usan datos distintos de los que creen usar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { snapBitacora, snapFaro, snapHuertoLimite, snapRiego } from "../datos/gantt-ejemplo";
import { WEB } from "./fuente";

const schema = JSON.parse(readFileSync(join(WEB, "..", "..", "spec", "snapshot-v1.schema.json"), "utf8"));
const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validar = ajv.compile(schema);

describe("datos de ejemplo de E3 generados con @kairos-board/roadmap", () => {
  it.each([
    ["Riego Fino", snapRiego],
    ["Bitácora Local", snapBitacora],
    ["Huerto Urbano (día límite)", snapHuertoLimite],
    ["Revista Faro (solo externas)", snapFaro],
  ])("%s cumple kairos.snapshot/v1", (_n, s) => {
    const ok = validar(s);
    expect(validar.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it("Riego Fino: H1 vencido (50 %), H2 en riesgo por la cascada (0 %); siguiente «Calibrar el sensor de humedad»", () => {
    const [t] = snapRiego.tracks;
    expect(t!.name).toBeNull();
    expect(t!.milestones.map((m) => [m.name, m.percent, m.done, m.total, m.deadline?.status])).toEqual([
      ["H1 — Sensores", 50, 1, 2, "overdue"],
      ["H2 — Panel", 0, 0, 1, "at_risk"],
    ]);
    expect(t!.next).toMatchObject({ milestone: "H1 — Sensores", task: "Calibrar el sensor de humedad" });
  });

  it("Bitácora Local: pista en pausa; H1 firme el 28 dic con 0 %", () => {
    const [t] = snapBitacora.tracks;
    expect(t!.status).toBe("paused");
    expect(t!.milestones[0]).toMatchObject({ name: "H1 — Exportar", percent: 0, done: 0, total: 2, deadline: { date: "2026-12-28", firm: true, status: "on_time" } });
    expect(t!.next.task).toBe("Exportar a CSV");
  });

  it("Huerto Urbano: el día límite exacto (hoy del snapshot = 15 dic) cuenta como a tiempo", () => {
    expect(snapHuertoLimite.tracks[0]!.milestones[0]!.deadline).toEqual({ date: "2026-12-15", firm: false, status: "on_time" });
  });

  it("Revista Faro: solo quedan externas → sin tarea, esperando a las dos, sin «mientras tanto»", () => {
    expect(snapFaro.tracks[0]!.next).toEqual({
      milestone: "H0 — Publicación",
      task: null,
      waiting_on: ["Respuesta del comité", "Visto bueno de la editora"],
      meanwhile: null,
    });
  });
});
