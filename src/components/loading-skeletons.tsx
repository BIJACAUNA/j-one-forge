import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Modelos de carregamento com shimmer (efeito `animate-shimmer` do Skeleton).
 * Use enquanto a consulta carrega pela primeira vez, no lugar de um spinner:
 *
 *   {query.isLoading ? <TableSkeletonRows columns={4} /> : rows.map(...)}
 */

/** Linhas de tabela em shimmer, para ir dentro do <tbody>. */
export function TableSkeletonRows({
  columns,
  rows = 8,
  alignRight = [],
  centered = false,
}: {
  columns: number;
  rows?: number;
  /** Índices das colunas numéricas (alinhadas à direita). */
  alignRight?: number[];
  /** Centraliza as barras (tabelas com texto centralizado). */
  centered?: boolean;
}) {
  // Larguras variadas para parecer conteúdo real, sempre as mesmas por célula.
  const widths = ["w-10", "w-3/4", "w-1/2", "w-2/3", "w-1/3", "w-5/6"];
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden>
          {Array.from({ length: columns }, (_, c) => (
            <td key={c} className="border-b px-3 py-2.5">
              <Skeleton
                className={cn(
                  "h-3",
                  widths[(r + c * 3) % widths.length],
                  alignRight.includes(c) && "ml-auto",
                  centered && "mx-auto",
                )}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Grade de cards em shimmer (dashboards, indicadores). */
export function CardsSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-4", className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-border/70 bg-card p-4">
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-2.5 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/**
 * Carregamento do app (sessão, Portal): só um indicador no centro, como no finfisc.
 * O menu lateral é fixo (não depende de dados), então não ganha shimmer: shimmer só onde a tela
 * espera dados de verdade (cards, tabelas, gráficos).
 */
export function AppShellSkeleton({ message }: { message?: string | undefined }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      {message && <p className="animate-pulse text-sm text-muted-foreground">{message}</p>}
      <span className="sr-only">{message ?? "Carregando..."}</span>
    </div>
  );
}
