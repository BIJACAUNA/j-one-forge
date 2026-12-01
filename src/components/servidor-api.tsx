import { useSyncExternalStore } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { aoMudarFailover, ultimoFailover } from "@/lib/aviso-failover";
import {
  aoMudarEspelhos,
  enderecoAtual,
  enderecosFixos,
  espelhosConhecidos,
  falhouHaPouco,
} from "@/lib/espelhos";
import { cn } from "@/lib/utils";

/** principal = o primeiro da lista; reserva = outro; tentando = trocando agora; sem = nenhum respondeu; local = API de desenvolvimento. */
type Situacao = "principal" | "reserva" | "tentando" | "sem" | "local";
type EstadoEspelho = "ok" | "falhou" | "fora" | "desconhecido";
type ItemEspelho = {
  nome: string;
  host: string;
  emUso: boolean;
  estado: EstadoEspelho;
  motivo: string | null;
  versao: string | null;
};

const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

let versao = 0;
function inscrever(f: () => void) {
  const avisar = () => {
    versao++;
    f();
  };
  const a = aoMudarEspelhos(avisar);
  const b = aoMudarFailover(avisar);
  return () => {
    a();
    b();
  };
}

/** O servidor da API em uso e os espelhos conhecidos; muda sozinho a cada consulta, troca ou falha. */
function useServidorApi() {
  useSyncExternalStore(
    inscrever,
    () => versao,
    () => versao,
  );
  const atual = enderecoAtual();
  const fixos = enderecosFixos();
  const registro = espelhosConhecidos();
  const local = !atual.startsWith("https://");
  const doRegistro = new Set(registro.map((e) => e.url));
  const lista: ItemEspelho[] = [
    ...registro.map((e) => ({
      nome: e.nome,
      host: host(e.url),
      emUso: e.url === atual,
      estado: (falhouHaPouco(e.url) ? "falhou" : e.pronta ? "ok" : "fora") as EstadoEspelho,
      motivo: e.motivo,
      versao: e.versao,
    })),
    // endereços da ferramenta fora do registro (API antiga, ou a API local)
    ...fixos
      .filter((u) => !doRegistro.has(u))
      .map((u) => ({
        nome: local ? "local" : host(u).split(".")[0]!,
        host: host(u),
        emUso: u === atual,
        estado: (falhouHaPouco(u) ? "falhou" : "desconhecido") as EstadoEspelho,
        motivo: null,
        versao: null,
      })),
  ];
  const fase = ultimoFailover()?.fase;
  const situacao: Situacao =
    fase === "falhou"
      ? "sem"
      : fase === "tentando"
        ? "tentando"
        : local
          ? "local"
          : atual === fixos[0]
            ? "principal"
            : "reserva";
  const emUso = lista.find((i) => i.emUso);
  return { situacao, lista, nome: emUso?.nome ?? host(atual) };
}

const COR_SITUACAO: Record<Situacao, string> = {
  principal: "bg-emerald-500",
  reserva: "bg-amber-500",
  tentando: "bg-amber-500 animate-pulse",
  sem: "bg-red-500",
  local: "bg-sky-500",
};
const TEXTO_SITUACAO: Record<Situacao, string> = {
  principal: "Servidor principal",
  reserva: "Usando o servidor reserva",
  tentando: "O servidor parou de responder: trocando de servidor…",
  sem: "Nenhum servidor da API respondendo",
  local: "API local (desenvolvimento)",
};
const COR_ESTADO: Record<EstadoEspelho, string> = {
  ok: "bg-emerald-500",
  falhou: "bg-red-500",
  fora: "bg-muted-foreground/40",
  desconhecido: "bg-muted-foreground/40",
};
const textoEstado = (i: ItemEspelho) =>
  i.estado === "ok"
    ? "No ar"
    : i.estado === "falhou"
      ? "Sem resposta"
      : i.estado === "fora"
        ? (i.motivo ?? "Fora da lista de uso")
        : "Sem informação";

/** Os espelhos, um por linha: ponto, nome, endereço e "em uso". */
function ListaEspelhos({ lista }: { lista: ItemEspelho[] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {lista.map((i) => (
        <li
          key={i.host}
          title={`${i.host}${i.versao ? ` · versão ${i.versao}` : ""} · ${textoEstado(i)}`}
          className={cn("flex items-center gap-2 rounded-md px-2 py-1.5", i.emUso && "bg-muted")}
        >
          <span className={cn("h-2 w-2 shrink-0 rounded-full", COR_ESTADO[i.estado])} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium">{i.nome}</span>
            <span className="block truncate font-mono text-[10px] text-muted-foreground">
              {i.host}
            </span>
          </span>
          <span
            className={cn(
              "shrink-0 text-[10px]",
              i.emUso
                ? "font-semibold uppercase tracking-wide text-primary"
                : "text-muted-foreground",
            )}
          >
            {i.emUso ? "em uso" : i.estado === "ok" ? "" : textoEstado(i).split(":")[0]}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Rodapé do menu lateral: ponto colorido + nome do servidor em uso; um clique abre a lista dos espelhos. */
export function ServidorRodape({
  compact,
  className,
}: {
  compact?: boolean;
  /** Colours of the trigger on a light background (default: the dark side menu). */
  className?: string;
}) {
  const { situacao, lista, nome } = useServidorApi();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`${TEXTO_SITUACAO[situacao]}: ${nome}`}
          aria-label={`${TEXTO_SITUACAO[situacao]}: ${nome}`}
          className={cn(
            "flex max-w-full shrink cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 font-mono text-[11px] transition-colors",
            className ??
              "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          )}
        >
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", COR_SITUACAO[situacao])} />
          {!compact && <span className="truncate">{nome}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-64 p-2">
        <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Servidor da API
        </p>
        <ListaEspelhos lista={lista} />
        <p className="mt-1.5 border-t px-2 pt-1.5 text-[11px] text-muted-foreground">
          {TEXTO_SITUACAO[situacao]}. A troca é automática quando o servidor em uso para de
          responder.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Dentro do menu do usuário: a mesma lista, com o título e a situação. */
export function ServidorNoMenu() {
  const { situacao, lista } = useServidorApi();
  return (
    <div className="px-1 py-1">
      <p className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className={cn("h-1.5 w-1.5 rounded-full", COR_SITUACAO[situacao])} />
        Servidor da API
      </p>
      <ListaEspelhos lista={lista} />
    </div>
  );
}
