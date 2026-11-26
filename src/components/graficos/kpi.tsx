import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Indicador do topo do dashboard: rótulo, número grande e variação.
 * A variação tem seta + sinal + texto (não depende só da cor).
 *
 *   <Kpi rotulo="Faturamento" valor="R$ 1,2 mi" variacao={0.084} detalhe="vs. mês anterior" />
 */
export function Kpi({
  rotulo,
  valor,
  variacao,
  detalhe,
  /** true quando cair é bom (despesa, prazo, devolução). */
  menorMelhor = false,
}: {
  rotulo: string;
  valor: string;
  /** Fração: 0.084 = +8,4%. */
  variacao?: number | undefined;
  detalhe?: string | undefined;
  menorMelhor?: boolean;
}) {
  const sinal = variacao == null || Math.abs(variacao) < 0.0005 ? 0 : Math.sign(variacao);
  const bom = menorMelhor ? sinal < 0 : sinal > 0;
  const Icone = sinal > 0 ? ArrowUpRight : sinal < 0 ? ArrowDownRight : Minus;
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card p-4">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {rotulo}
      </span>
      <span className="text-2xl font-bold tabular-nums tracking-tight">{valor}</span>
      {(variacao != null || detalhe) && (
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {variacao != null && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded px-1 font-semibold tabular-nums",
                sinal === 0
                  ? "bg-muted text-muted-foreground"
                  : bom
                    ? "bg-success/12 text-success"
                    : "bg-destructive/10 text-destructive",
              )}
            >
              <Icone className="h-3.5 w-3.5" />
              {(variacao * 100).toLocaleString("pt-BR", {
                maximumFractionDigits: 1,
                signDisplay: "exceptZero",
              })}
              %
            </span>
          )}
          {detalhe}
        </span>
      )}
    </div>
  );
}
