import { createContext, useContext } from "react";
import type { Pendiente } from "../domain/pendientes";

/** Los pendientes del rol, pedidos una sola vez por el marco de la página: el número del menú, el Inicio y la lista usan los mismos. */
export interface CargaPendientes { datos?: Pendiente[]; error?: string; cargando: boolean }
export const ContextoPendientes = createContext<CargaPendientes>({ cargando: true });
export const usePendientes = () => useContext(ContextoPendientes);
