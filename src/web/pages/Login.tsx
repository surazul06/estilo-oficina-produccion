import { useEffect, useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Boton, Campo, Mensaje, Tarjeta } from "../ui";
import { useSesion } from "../sesion";

export function Login() {
  const { usuario, conSesion, entrar } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [verClave, setVerClave] = useState(false);

  const destino = conSesion ? sessionStorage.getItem("destino") ?? "/proyectos" : null;
  useEffect(() => { if (conSesion) sessionStorage.removeItem("destino"); }, [conSesion]);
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
    <div className="grid min-h-screen place-items-center bg-gray-50 px-4">
      <Tarjeta className="w-full max-w-sm">
        <div className="mb-3 flex items-center gap-2"><span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-md bg-blue-600 text-sm font-bold text-white">EO</span><h1 className="text-xl font-bold text-gray-900">Estilo Oficina</h1></div>
        <p className="mb-4 text-sm text-gray-600">Entra con el correo con el que te invitaron.</p>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <Campo etiqueta="Correo" id="correo" name="correo" type="email" autoComplete="username" required />
          <Campo etiqueta="Contraseña" id="clave" name="clave" type={verClave ? "text" : "password"} autoComplete="current-password" required />
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={verClave} onChange={(e) => setVerClave(e.target.checked)} /> Mostrar contraseña
          </label>
          {error && <Mensaje>{error}</Mensaje>}
          <Boton type="submit" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</Boton>
        </form>
      </Tarjeta>
    </div>
  );
}
