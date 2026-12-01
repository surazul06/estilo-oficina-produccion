import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Rol } from "../domain/tipos";
import { api, ErrorApi } from "./api";

export interface Usuario { id: string; rol: Rol }
interface ContextoSesion {
  usuario: Usuario | null;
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
      if (e instanceof ErrorApi && e.status >= 400 && e.status < 500) throw new Error("Correo o contraseña incorrectos");
      throw e;
    }
    await leerSesion();
  }, [leerSesion]);

  const salir = useCallback(async () => {
    await api("/api/auth/sign-out", { method: "POST", body: "{}" }).catch(() => undefined);
    setUsuario(null);
  }, []);

  return <Contexto.Provider value={{ usuario, cargando, entrar, salir }}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const c = useContext(Contexto);
  if (!c) throw new Error("useSesion debe usarse dentro de SesionProvider");
  return c;
}
