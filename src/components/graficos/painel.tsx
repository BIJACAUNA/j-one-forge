import { useRef, useState, type ReactNode } from "react";
import { Download, Loader2, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toastErro } from "@/lib/erro-toast";
import { baixarImagem } from "@/lib/imagem";
import { cn } from "@/lib/utils";
import { PainelCtx } from "./painel-contexto";

const botaoIcone =
  "grid h-8 w-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-default disabled:opacity-50";

/**
 * Card de gráfico (ou tabela) com os botões Expandir e Baixar imagem (PNG).
 *
 *   <Painel titulo="Faturamento por mês" sub="R$ mil">
 *     <GraficoLinhas ... />
 *   </Painel>
 *
 * No modal de expandir o gráfico fica maior (usePainel().expandido).
 * O PNG sai com fundo transparente e inclui título e subtítulo.
 */
export function Painel({
  titulo,
  sub,
  acoes,
  children,
  className,
}: {
  titulo: string;
  sub?: string | undefined;
  /** Controles próprios do card (ex.: alternar mês/ano), antes dos botões. */
  acoes?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}) {
  const [aberto, setAberto] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const area = useRef<HTMLDivElement>(null);

  const baixar = async () => {
    if (!area.current) return;
    setBaixando(true);
    try {
      await baixarImagem(area.current, titulo);
    } catch (e) {
      toastErro("Não foi possível gerar a imagem.", e);
    } finally {
      setBaixando(false);
    }
  };

  return (
    <section className={cn("flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4", className)}>
      {/* O PNG sai do card ou, com o modal aberto, da versão ampliada. */}
      <div ref={aberto ? undefined : area} className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">{titulo}</h2>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1" data-sem-imagem>
            {acoes}
            <button
              type="button"
              className={botaoIcone}
              onClick={baixar}
              disabled={baixando}
              title="Baixar imagem"
              aria-label="Baixar imagem"
            >
              {baixando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              className={botaoIcone}
              onClick={() => setAberto(true)}
              title="Expandir"
              aria-label="Expandir"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
        <PainelCtx.Provider value={{ expandido: false }}>{children}</PainelCtx.Provider>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-[96vw] flex-col gap-4 overflow-hidden sm:max-w-[96vw]">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <DialogTitle className="text-lg">{titulo}</DialogTitle>
            <DialogDescription className="sr-only">Visualização ampliada</DialogDescription>
            <div className="flex items-center gap-2">
              {acoes}
              <Button variant="outline" size="sm" onClick={baixar} disabled={baixando}>
                {baixando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {baixando ? "Gerando..." : "Baixar imagem"}
              </Button>
            </div>
          </div>
          <div className="min-h-0 overflow-auto">
            <div ref={aberto ? area : undefined} className="flex min-w-0 flex-col gap-3 p-2">
              <div>
                <h2 className="text-base font-semibold">{titulo}</h2>
                {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
              </div>
              <PainelCtx.Provider value={{ expandido: true }}>{children}</PainelCtx.Provider>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Grade de painéis: 2 colunas em telas largas, 1 no celular. */
export function GradePaineis({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] gap-4">
      {children}
    </div>
  );
}
