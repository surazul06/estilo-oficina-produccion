import { Link } from "react-router-dom";
import { fechaCorta } from "../formato";
import { Etiqueta, Mensaje } from "../ui";
import { useCarga } from "../useApi";

interface Movimiento {
  id: string; tipo: string; color: string | null; saldoAntes: number | null; saldoDespues: number; diferencia: number | null;
  usuario: string; pedidoId: string | null; creadoEn: string;
}

const TIPOS: Record<string, string> = {
  recepcion: "Recepción de compra", anulacion_recepcion: "Recepción anulada", ajuste_manual: "Ajuste de stock",
  carga_csv: "Carga desde CSV", carga_excel: "Carga desde Excel", conteo: "Conteo físico",
};
const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

/** Por qué el material tiene el saldo que tiene: cada cambio, de más nuevo a más antiguo, con quién lo hizo y de qué pedido vino. */
export function MovimientosStock({ materialId, unidad }: { materialId: string; unidad: string }) {
  const { datos, error, cargando } = useCarga<Movimiento[]>(`/api/materiales/${materialId}/movimientos`);
  if (cargando && !datos) return <p className="text-sm text-gray-600">Cargando historial…</p>;
  if (error) return <Mensaje>{error}</Mensaje>;
  if (!datos || datos.length === 0) return <p className="text-sm text-gray-600">Todavía no hay movimientos registrados. El saldo actual viene de antes del historial.</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-gray-800">Por qué tiene este saldo</p>
      <ul className="flex flex-col gap-1.5">
        {datos.map((m) => (
          <li key={m.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-gray-700">
            <span className="font-medium text-gray-900">{TIPOS[m.tipo] ?? m.tipo}</span>
            {m.color && <span>{`(${m.color})`}</span>}
            <span>
              {m.saldoAntes === null
                ? `Saldo registrado: ${numero(m.saldoDespues)} ${unidad}`
                : `${numero(m.saldoAntes)} → ${numero(m.saldoDespues)} ${unidad} (${m.diferencia! >= 0 ? "+" : ""}${numero(m.diferencia!)})`}
            </span>
            {m.saldoAntes === null && <Etiqueta>Sin saldo anterior</Etiqueta>}
            <span className="text-gray-500">{`${m.usuario} · ${fechaCorta(m.creadoEn)}`}</span>
            {m.pedidoId && <Link className="text-blue-700 hover:underline" to={`/pedidos/${m.pedidoId}`}>Ver pedido</Link>}
          </li>
        ))}
      </ul>
    </div>
  );
}
