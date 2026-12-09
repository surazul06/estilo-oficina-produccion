import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { RolSesion } from "../domain/tipos";
import { api, ErrorApi } from "./api";

export interface Usuario { id: string; rol: RolSesion }
interface ContextoSesion {
  usuario: Usuario | null;
  /** true si hay un usuario con nombre y clave; false para quien abrió el enlace sin entrar (visor). */
  conSesion: boolean;
  cargando: boolean;
  entrar(correo: string, clave: string): Promise<void>;
  salir(): Promise<void>;
}

const Contexto = createContext<ContextoSesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  const leerSesion = useCallback(async () => {
    setUsuario(await api<Usuario>("/api/yo").catch(() => null));
  }, []);
  useEffect(() => { void leerSesion().finally(() => setCargando(false)); }, [leerSesion]);

  const entrar = useCallback(async (correo: string, clave: string) => {
    try {
      await api("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: correo, password: clave }) });
    } catch (e) {
      if (e instanceof ErrorApi) {
        if (e.status === 401 || e.status === 400 || e.status === 422) throw new Error("Correo o contraseña incorrectos");
        // 403 aquí es el servidor rechazando el origen del navegador: la clave no tiene la culpa.
        if (e.status === 403) throw new Error("El servidor no acepta el inicio de sesión desde esta dirección. Abre la página como http://localhost:5173");
      }
      throw e;
    }
    await leerSesion();
  }, [leerSesion]);

  const salir = useCallback(async () => {
    try {
      await api("/api/auth/sign-out", { method: "POST", body: "{}" });
    } catch {
      // Si el servidor no cerró la sesión, no se finge que se salió: la sesión sigue abierta en esta computadora.
      throw new Error("No se pudo cerrar la sesión. Revisa tu conexión e inténtalo de nuevo");
    }
    await leerSesion(); // con el acceso abierto, quien sale vuelve a ser visor; si no, queda sin sesión
  }, [leerSesion]);

  return <Contexto.Provider value={{ usuario, conSesion: usuario !== null && usuario.rol !== "visor", cargando, entrar, salir }}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const c = useContext(Contexto);
  if (!c) throw new Error("useSesion debe usarse dentro de SesionProvider");
  return c;
}
