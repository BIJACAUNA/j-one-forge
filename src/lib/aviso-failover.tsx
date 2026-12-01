// Situação da troca de servidor da API, sem aviso na tela: o cliente HTTP chama `avisarFailover` em cada etapa e o
// indicador do servidor (rodapé do menu lateral e menu do usuário, components/servidor-api.tsx) muda de cor.
// - "tentando": o servidor em uso falhou e o próximo endereço está sendo testado;
// - "usando":   o reserva respondeu; as próximas chamadas vão para ele;
// - "falhou":   nenhum respondeu (o erro da própria tela aparece). Some na próxima chamada que der certo.

export type EventoFailover = {
  fase: "tentando" | "usando" | "falhou";
  /** Endereço que falhou. */
  de: string;
  /** Endereço tentado / em uso agora. */
  para: string;
  /** Por que o anterior foi abandonado ("HTTP 503", "sem resposta"...). */
  motivo: string;
};

let ultimo: EventoFailover | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

/** Registra a etapa da troca (chamado pelo cliente da API). */
export function avisarFailover(evento: EventoFailover) {
  ultimo = evento;
  avisar();
}

/** Uma chamada deu certo: a situação "nenhum respondendo" acaba. */
export function apiRespondeu() {
  if (ultimo?.fase !== "falhou" && ultimo?.fase !== "tentando") return;
  ultimo = null;
  avisar();
}

/** A última etapa da troca (null = nada fora do normal). */
export function ultimoFailover(): EventoFailover | null {
  return ultimo;
}

export function aoMudarFailover(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}
