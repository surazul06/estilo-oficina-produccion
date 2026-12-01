import { useEffect, useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Boton, Campo, Mensaje, Tarjeta } from "../ui";
import { useSesion } from "../sesion";

export function Login() {
  const { usuario, entrar } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [verClave, setVerClave] = useState(false);

  const destino = usuario ? sessionStorage.getItem("destino") ?? "/proyectos" : null;
  useEffect(() => { if (usuario) sessionStorage.removeItem("destino"); }, [usuario]);
  if (destino) return <Navigate to={destino} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const campos = (e.currentTarget as HTMLFormElement).elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | null)?.value ?? "";
    setError(null);
    setEnviando(true);
    try {
      await entrar(leer("correo").trim(), leer("clave"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo entrar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-stone-50 px-4 dark:bg-stone-950">
      <Tarjeta className="w-full max-w-sm">
        <h1 className="mb-1 text-xl font-bold">Estilo Oficina</h1>
        <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">Entra con el correo con el que te invitaron.</p>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <Campo etiqueta="Correo" id="correo" name="correo" type="email" autoComplete="username" required />
          <Campo etiqueta="Contraseña" id="clave" name="clave" type={verClave ? "text" : "password"} autoComplete="current-password" required />
          <label className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
            <input type="checkbox" checked={verClave} onChange={(e) => setVerClave(e.target.checked)} /> Mostrar contraseña
          </label>
          {error && <Mensaje>{error}</Mensaje>}
          <Boton type="submit" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</Boton>
        </form>
      </Tarjeta>
    </div>
  );
}
