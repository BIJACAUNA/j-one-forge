/**
 * Espelhos da API (mesmo arquivo em todas as ferramentas do J-One: copie sem mudar).
 *
 * A API roda em vários servidores (espelhos) com o mesmo banco. Cada um diz, em GET /api/v1/health/espelhos (público), quais
 * estão no ar e quais estão PRONTOS para receber chamadas (banco ok, versão mais nova, poucos erros, não retirado pelo
 * administrador). Este módulo:
 *
 * - começa pela lista fixa da ferramenta (o principal é https://apiruah.roxel.dev);
 * - pergunta os espelhos na carga, a cada 60 s e quando a aba volta a ficar visível;
 * - põe os prontos primeiro (o principal antes dos outros), depois os da lista fixa que não estão no registro (servidor com a
 *   API antiga, que não tem o endpoint) e por último os não prontos;
 * - usa o principal sempre que ele estiver pronto; um endereço que falhou há pouco vai para o fim por 2 minutos.
 *
 * Com endereço local (http://localhost...), não pergunta nada: a API de desenvolvimento fica sozinha.
 * O cliente HTTP decide quando trocar (leituras vão para o próximo; escritas nunca são reenviadas).
 */

export type Espelho = {
  nome: string;
  url: string;
  pronta: boolean;
  apta: boolean;
  motivo: string | null;
  versao: string | null;
  commit: string | null;
  segundosSemBatimento: number;
  estaInstancia: boolean;
};

const CAMINHO = "/api/v1/health/espelhos";
const INTERVALO_MS = 60_000;
const TEMPO_LIMITE_MS = 5_000;
/** Um endereço que falhou fica no fim da fila por este tempo. */
const CASTIGO_MS = 120_000;

const semBarra = (u: string) => u.trim().replace(/\/+$/, "");

let fixos: string[] = [];
let ordem: string[] = [];
let atual: string | null = null;
let conhecidos: Espelho[] = [];
let descobertoEm = 0;
let emAndamento: Promise<void> | null = null;
let iniciado = false;
const falhas = new Map<string, number>();
const ouvintes = new Set<(url: string) => void>();
/** Quem quer saber de qualquer mudança (lista consultada, troca, falha): o indicador do servidor na tela. */
const ouvintesGerais = new Set<() => void>();
const avisarGerais = () =>
  ouvintesGerais.forEach((f) => {
    try {
      f();
    } catch {
      /* ouvinte com erro não atrapalha os outros */
    }
  });

/** Avisa a cada mudança da lista, do endereço em uso ou de uma falha (devolve a função para parar de ouvir). */
export function aoMudarEspelhos(ouvinte: () => void): () => void {
  ouvintesGerais.add(ouvinte);
  return () => ouvintesGerais.delete(ouvinte);
}

/** Os endereços fixos da ferramenta (o primeiro é o principal). */
export function enderecosFixos(): string[] {
  return fixos;
}

function podeDescobrir(): boolean {
  return fixos.length > 0 && fixos.every((u) => u.startsWith("https://"));
}

/** Uma vez, na carga do cliente HTTP, com a lista fixa da ferramenta (a primeira é a principal). */
export function iniciarEspelhos(enderecos: string[]): void {
  fixos = [...new Set(enderecos.map(semBarra).filter(Boolean))];
  ordem = [...fixos];
  atual = ordem[0] ?? null;
  if (iniciado || typeof window === "undefined" || !podeDescobrir()) return;
  iniciado = true;
  void descobrirEspelhos();
  window.setInterval(() => {
    if (document.visibilityState === "visible") void descobrirEspelhos();
  }, INTERVALO_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - descobertoEm > 10_000) {
      void descobrirEspelhos();
    }
  });
}

/** O endereço em uso agora. */
export function enderecoAtual(): string {
  return atual ?? fixos[0] ?? "";
}

/** Os endereços na ordem de tentativa: o atual primeiro. */
export function enderecos(): string[] {
  const resto = ordem.filter((u) => u !== atual);
  return atual ? [atual, ...resto] : resto;
}

/** Os espelhos da última consulta (vazio antes dela, com a API local ou antes do registro existir). */
export function espelhosConhecidos(): Espelho[] {
  return conhecidos;
}

/** Situação do endereço no registro dos espelhos (null = não se sabe: fora do registro ou sem consulta ainda). */
export function situacaoNoRegistro(url: string): { pronta: boolean; motivo: string | null } | null {
  const e = conhecidos.find((x) => x.url === semBarra(url));
  return e ? { pronta: e.pronta, motivo: e.motivo } : null;
}

/** Avisa quando o endereço em uso muda (devolve a função para parar de ouvir). */
export function aoTrocarEndereco(ouvinte: (url: string) => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

/** Passa a usar este endereço (o cliente chama depois de uma chamada dar certo noutro servidor). */
export function usarEndereco(url: string): void {
  const u = semBarra(url);
  if (u === atual) return;
  atual = u;
  avisarGerais();
  ouvintes.forEach((f) => {
    try {
      f(u);
    } catch {
      /* ouvinte com erro não atrapalha os outros */
    }
  });
}

/** O endereço falhou (sem resposta ou 5xx): vai para o fim da fila por 2 min e a lista é consultada de novo. */
export function marcarFalha(url: string): void {
  falhas.set(semBarra(url), Date.now());
  avisarGerais();
  if (podeDescobrir() && Date.now() - descobertoEm > 5_000) void descobrirEspelhos();
}

/** O endereço falhou há menos de 2 minutos. */
export function falhouHaPouco(url: string): boolean {
  return castigado(semBarra(url));
}

function castigado(url: string): boolean {
  const em = falhas.get(url);
  return em !== undefined && Date.now() - em < CASTIGO_MS;
}

/** 404 de rota que não existe neste servidor (API antiga), não de um registro que não existe. */
export async function rotaInexistente(resp: Response): Promise<boolean> {
  if (resp.status !== 404) return false;
  try {
    const texto = await resp.clone().text();
    return (
      !texto.trim().startsWith("{") ||
      /recurso solicitado .* não foi encontrado no servidor/i.test(texto)
    );
  } catch {
    return false;
  }
}

async function buscar(url: string): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE_MS);
  try {
    return await fetch(url, { signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

/** Consulta a lista no primeiro servidor que responder. Várias chamadas juntas viram uma só. */
export function descobrirEspelhos(): Promise<void> {
  if (!podeDescobrir()) return Promise.resolve();
  if (emAndamento) return emAndamento;
  emAndamento = (async () => {
    const tentar = [...new Set([...enderecos(), ...fixos])];
    for (const base of tentar) {
      try {
        const resp = await buscar(`${base}${CAMINHO}`);
        if (!resp.ok) continue; // 404 = API antiga nesse servidor
        const corpo = (await resp.json()) as { espelhos?: unknown };
        if (!Array.isArray(corpo?.espelhos)) continue;
        aplicar(corpo.espelhos as Espelho[]);
        return;
      } catch {
        /* tenta o próximo */
      }
    }
  })().finally(() => {
    emAndamento = null;
    descobertoEm = Date.now();
  });
  return emAndamento;
}

function aplicar(lista: Espelho[]): void {
  const validos = lista
    .filter((e) => typeof e?.url === "string" && e.url.startsWith("https://"))
    .map((e) => ({ ...e, url: semBarra(e.url) }));
  conhecidos = validos;
  avisarGerais();
  if (validos.length === 0) {
    ordem = [...fixos]; // registro ainda vazio: só a lista fixa
    return;
  }
  const posicao = (u: string) => {
    const i = fixos.indexOf(u);
    return i < 0 ? fixos.length : i;
  };
  const porPreferencia = (a: string, b: string) =>
    Number(castigado(a)) - Number(castigado(b)) || posicao(a) - posicao(b);
  const registrados = new Set(validos.map((e) => e.url));
  const prontos = validos
    .filter((e) => e.pronta)
    .map((e) => e.url)
    .sort(porPreferencia);
  const foraDoRegistro = fixos.filter((u) => !registrados.has(u)).sort(porPreferencia);
  const naoProntos = validos
    .filter((e) => !e.pronta)
    .map((e) => e.url)
    .sort(porPreferencia);
  ordem = [...new Set([...prontos, ...foraDoRegistro, ...naoProntos])];
  // o melhor pronto (o principal, quando está pronto e não falhou há pouco)
  const melhor = prontos[0];
  if (melhor && melhor !== atual && !castigado(melhor)) usarEndereco(melhor);
}
