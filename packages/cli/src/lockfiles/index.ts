export type { Dependency, Ecosystem, LockRead } from "./comun.js";
export { mergeDeps, normalizePypiName } from "./comun.js";
export { collectDependencies } from "./leer.js";
export { AVISO_TAMANO, lineaDependencias, NO_ENCONTRADO, RADAR_APAGADO } from "./linea.js";
export { readPackageLock } from "./package-lock.js";
export { readPnpmLock } from "./pnpm.js";
export { readPoetry } from "./poetry.js";
export { readRequirements } from "./requirements.js";
