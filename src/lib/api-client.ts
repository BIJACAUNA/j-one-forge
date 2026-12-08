import { notifyUnauthorized } from "./auth";
import { APP_CONFIG } from "@/app.config";
import { apiRespondeu, avisarFailover } from "@/lib/aviso-failover";
import {
  enderecoAtual,
  enderecos,
  iniciarEspelhos,
  marcarFalha,
  situacaoNoRegistro,
  usarEndereco,
} from "@/lib/espelhos";

function readEnv(...keys: string[]): string | undefined {
  for (const k of keys) {
    const v =
      (typeof import.meta !== "undefined" && import.meta.env?.[k]) ||
      (typeof process !== "undefined" && process.env?.[k]);
    if (v) return String(v);
  }
  return undefined;
}

// Endereços da API, em ordem de preferência (mesma lógica do Portal J-One).
// Um erro não troca de servidor sozinho:
// 1. GET sem resposta (rede/DNS/TLS/CORS, ou nada no tempoLimiteMs pedido) ou com
//    5xx: repete UMA vez no mesmo servidor, depois de ESPERA_REPETIR_MS.
// 2. Falhou de novo: pergunta a saúde do servidor (GET /api/v1/health, sem
//    token). Só troca para o próximo endereço se a saúde não responder ou se
//    um banco que a Reposição usa (BANCOS_USADOS) estiver DOWN. Servidor
//    saudável: o erro volta para a tela, como erro normal, e o servidor fica.
// 3. Trocou: fica no novo enquanto ele estiver pronto; o principal
//    (apiruah.roxel.dev) volta a ser usado quando estiver pronto de novo.
// A ordem dos endereços vem de GET /api/v1/health/espelhos (lib/espelhos.ts):
// os prontos primeiro, o principal antes dos outros. Um espelho que o
// registro diz não estar pronto (versão antiga, retirado, erros) conta como
// fora do ar.
// POST/PUT/PATCH/DELETE nunca repetem (o servidor pode já ter gravado). Sem
// resposta, a saúde é conferida do mesmo jeito, para as próximas chamadas irem
// a um servidor de pé.
// Todos servem a MESMA API (mesmo banco e mesmo segredo JWT), então os tokens
// valem em qualquer um.
//
// Endereços vêm do .env:
//   VITE_API_URL         -> principal
//   VITE_API_BACKUP_URL  -> reserva (aceita vários, separados por vírgula)
// Com o .env preenchido, só esses endereços são usados. Sem nenhum dos dois,
// vale APP_CONFIG.apiUrls. Endereço repetido entra uma vez só.
const listaDoEnv = (chave: string) =>
  (readEnv(chave) ?? "")
    .split(",")
    .map((u) => u.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export const API_URLS: string[] = (() => {
  const doEnv = [...listaDoEnv("VITE_API_URL"), ...listaDoEnv("VITE_API_BACKUP_URL")];
  return [...new Set(doEnv.length > 0 ? doEnv : APP_CONFIG.apiUrls)];
})();

iniciarEspelhos(API_URLS);

/** Endereço da API em uso agora (muda se o principal cair). */
export function apiBaseAtual(): string {
  return enderecoAtual();
}

/** Endereço principal da API (o primeiro da lista). */
export const API_BASE = API_URLS[0]!;

export const APP_ID = Number(
  readEnv("VITE_APP_ID", "VITE_APPID", "APPID") || APP_CONFIG.defaultAppId,
);

/** Qualquer 5xx: erro do servidor (ou do proxy na frente dele). */
const hostComFalha = (status: number) => status >= 500;
/** Espera antes de repetir um GET que falhou no mesmo servidor. */
const ESPERA_REPETIR_MS = 1_000;
/** Tempo máximo da verificação de saúde. */
const TEMPO_SAUDE_MS = 5_000;
/** Uma verificação de saúde vale por este tempo (várias telas falhando juntas perguntam uma vez só). */
const VALIDADE_SAUDE_MS = 15_000;
/**
 * Bancos de /api/v1/health que a ferramenta usa: primary e dw (MariaDB). Um banco que não está aqui (ou que a saúde não traz)
 * não decide a troca. A API já não traz o postgres (26/11/2026); servidores ainda sem essa mudança o trazem e ele é ignorado.
 */
const BANCOS_USADOS = ["primary", "dw"];

type Saude = { ok: boolean; motivo: string };
const saudes = new Map<string, { em: number; saude: Promise<Saude> }>();

async function lerSaude(base: string): Promise<Saude> {
  const registro = situacaoNoRegistro(base);
  if (registro && !registro.pronta)
    return { ok: false, motivo: registro.motivo ?? "fora do rodízio" };
  let resp: Response;
  try {
    resp = await fetchComTempoLimite(`${base}/api/v1/health`, {}, TEMPO_SAUDE_MS);
  } catch {
    return { ok: false, motivo: "saúde sem resposta" };
  }
  let checks: Record<string, string> | undefined;
  try {
    checks = ((await resp.json()) as { checks?: Record<string, string> }).checks;
  } catch {
    checks = undefined;
  }
  if (!checks)
    return resp.ok ? { ok: true, motivo: "" } : { ok: false, motivo: `saúde HTTP ${resp.status}` };
  const fora = BANCOS_USADOS.filter((b) => b in checks && checks[b] !== "UP");
  return fora.length
    ? { ok: false, motivo: `banco ${fora.join(", ")} fora do ar` }
    : { ok: true, motivo: "" };
}

/** O servidor está de pé para a Reposição? Resposta guardada por VALIDADE_SAUDE_MS. */
function saudeDe(base: string): Promise<Saude> {
  const agora = Date.now();
  const guardada = saudes.get(base);
  if (guardada && agora - guardada.em < VALIDADE_SAUDE_MS) return guardada.saude;
  const saude = lerSaude(base);
  saudes.set(base, { em: agora, saude });
  return saude;
}

function esperar(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Cancelado", "AbortError"));
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", cancelar);
      resolve();
    }, ms);
    const cancelar = () => {
      clearTimeout(t);
      reject(new DOMException("Cancelado", "AbortError"));
    };
    signal?.addEventListener("abort", cancelar, { once: true });
  });
}

/** Sem resposta de nenhum endereço da API (rede/DNS/CORS ou tempo esgotado). */
export class ApiIndisponivelError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "ApiIndisponivelError";
  }
}

async function fetchComTempoLimite(
  url: string,
  init: RequestInit,
  tempoLimiteMs?: number,
): Promise<Response> {
  const ctrl = new AbortController();
  // Sem limite por padrão: consultas pesadas podem levar minutos sem o servidor estar fora do ar.
  const timer = tempoLimiteMs ? setTimeout(() => ctrl.abort(), tempoLimiteMs) : undefined;
  // Respeita o signal de quem chamou (ex.: cancelamento do React Query).
  const externo = init.signal;
  const repassar = () => ctrl.abort();
  if (externo) {
    if (externo.aborted) ctrl.abort();
    else externo.addEventListener("abort", repassar, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if (externo?.aborted) throw err;
    if (ctrl.signal.aborted) {
      throw new ApiIndisponivelError(`Sem resposta em ${(tempoLimiteMs ?? 0) / 1000} s: ${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externo?.removeEventListener("abort", repassar);
  }
}

/** Motivo curto da falha de um endereço, para o aviso de failover. */
function motivoDaFalha(err: unknown, tempoLimiteMs?: number): string {
  if (err instanceof ApiIndisponivelError) return tempoLimiteMs ? `sem resposta em ${tempoLimiteMs / 1000} s` : "sem resposta";
  return "sem resposta";
}

type Tentativa = { resp: Response } | { erro: unknown; motivo: string };

/** Uma chamada num servidor; GET que falha (sem resposta ou 5xx) repete uma vez, ali mesmo. */
async function tentarNoServidor(
  base: string,
  caminho: string,
  init: RequestInit,
  tempoLimiteMs: number | undefined,
  repetivel: boolean,
): Promise<Tentativa> {
  const vezes = repetivel ? 2 : 1;
  let ultima: Tentativa | null = null;
  for (let vez = 0; vez < vezes; vez++) {
    if (vez > 0) await esperar(ESPERA_REPETIR_MS, init.signal);
    try {
      const resp = await fetchComTempoLimite(`${base}${caminho}`, init, tempoLimiteMs);
      if (!repetivel || !hostComFalha(resp.status)) return { resp };
      console.warn(`[api] ${base} respondeu ${resp.status} (tentativa ${vez + 1} de ${vezes}).`);
      ultima = { resp };
    } catch (err) {
      // Cancelado por quem chamou: não é falha do servidor.
      if (init.signal?.aborted) throw err;
      console.warn(`[api] ${base} não respondeu (tentativa ${vez + 1} de ${vezes}):`, err);
      ultima = { erro: err, motivo: motivoDaFalha(err, tempoLimiteMs) };
    }
  }
  return ultima!;
}

/** Próximo endereço de pé, na ordem dos espelhos, sem os já tentados (sem nenhum, null). */
async function proximoSaudavel(tentados: Set<string>): Promise<string | null> {
  for (const base of enderecos()) {
    if (tentados.has(base)) continue;
    if ((await saudeDe(base)).ok) return base;
  }
  return null;
}

/** fetch na API: repete no mesmo servidor e só troca de endereço se a saúde dele disser que está fora do ar.
 * Cada troca muda a cor do indicador do servidor (rodapé do menu lateral e menu do usuário). */
async function fetchComFallback(
  caminho: string,
  init: RequestInit,
  tempoLimiteMs?: number,
): Promise<Response> {
  const repetivel = (init.method ?? "GET").toUpperCase() === "GET";
  let base = enderecoAtual();
  const tentados = new Set<string>();
  let falhou: { url: string; motivo: string } | null = null;
  let ultima: Tentativa | null = null;
  for (let trocas = 0; trocas < Math.max(1, enderecos().length); trocas++) {
    tentados.add(base);
    if (falhou)
      avisarFailover({ fase: "tentando", de: falhou.url, para: base, motivo: falhou.motivo });
    const r = await tentarNoServidor(base, caminho, init, tempoLimiteMs, repetivel).catch((err) => {
      if (falhou)
        avisarFailover({ fase: "falhou", de: falhou.url, para: base, motivo: falhou.motivo });
      throw err;
    });
    const deuCerto = "resp" in r && !(repetivel && hostComFalha(r.resp.status));
    if (deuCerto) {
      apiRespondeu();
      if (falhou) {
        // trocou de servidor nesta chamada: as próximas vão para este
        if (base !== enderecoAtual())
          console.warn(`[api] ${falhou.url} fora do ar; usando ${base}`);
        usarEndereco(base);
        avisarFailover({ fase: "usando", de: falhou.url, para: base, motivo: falhou.motivo });
      }
      return r.resp;
    }
    ultima = r;
    // Escrita sem resposta: não manda de novo, mas a próxima chamada já vai para um servidor de pé.
    if (!repetivel) {
      const saude = await saudeDe(base);
      if (!saude.ok) {
        marcarFalha(base);
        const outro = await proximoSaudavel(tentados);
        if (outro && base === enderecoAtual()) {
          usarEndereco(outro);
          avisarFailover({ fase: "usando", de: base, para: outro, motivo: saude.motivo });
        }
      }
      break;
    }
    const saude = await saudeDe(base);
    // Servidor de pé: o erro é da chamada, não do servidor. Volta para a tela.
    if (saude.ok) break;
    console.warn(`[api] ${base} fora do ar (${saude.motivo}).`);
    marcarFalha(base);
    const outro = await proximoSaudavel(tentados);
    if (!outro) break;
    falhou = { url: base, motivo: saude.motivo };
    base = outro;
  }
  if (falhou)
    avisarFailover({ fase: "falhou", de: falhou.url, para: falhou.url, motivo: falhou.motivo });
  if (ultima && "resp" in ultima) return ultima.resp;
  throw new ApiIndisponivelError(
    "Não foi possível conectar à API. Verifique sua conexão e tente novamente.",
  );
}

export class ApiError extends Error {
  status: number;
  /** Endereço chamado (vai no "Copiar" do toast de erro, para o suporte). */
  url: string | null;
  /** Campo `codigo` do corpo de erro da API (ex.: SESSAO_EM_USO). */
  codigo: string | null;
  constructor(
    message: string,
    status: number,
    url: string | null = null,
    codigo: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.url = url;
    this.codigo = codigo;
  }
}

const MENSAGEM_SESSAO_EM_USO =
  "Este login já está em uso em outro dispositivo. Saia no outro dispositivo ou peça a um Master para liberar a sessão.";

/** `message` do 401 de uma sessão encerrada por outro dispositivo ou por um Master. */
async function mensagemDaSessaoEncerrada(response: Response): Promise<string | undefined> {
  try {
    const { codigo, message } = await response.clone().json();
    if (codigo === "TOKEN_REVOGADO" || codigo === "REFRESH_INVALIDO") return message || undefined;
  } catch {
    /* corpo que não é JSON: vale o aviso padrão */
  }
  return undefined;
}

/** tempoLimiteMs: só para consultas pesadas (ex.: a lista inteira), que devem ser cortadas depois de um tempo (por padrão, sem limite). */
export async function apiFetch(path: string, options: RequestInit = {}, tempoLimiteMs?: number) {
  // URL absoluta: chamada direta, sem fallback.
  const response = path.startsWith("http")
    ? await fetchComTempoLimite(path, options, tempoLimiteMs)
    : await fetchComFallback(path, options, tempoLimiteMs);

  const isAuthRoute =
    path.includes("/api/v1/auth/login") ||
    path.includes("/api/v1/auth/sso") ||
    path.includes("/api/v1/auth/exchange-token");

  if (response.status === 401 && !isAuthRoute) {
    notifyUnauthorized(await mensagemDaSessaoEncerrada(response));
  }

  return response;
}

async function parseApiError(response: Response): Promise<ApiError> {
  const erro = await erroDaResposta(response);
  erro.url = response.url || null;
  return erro;
}

async function erroDaResposta(response: Response): Promise<ApiError> {
  let text = "";
  try {
    text = await response.text();
  } catch {
    text = "";
  }

  let message = "";
  try {
    const parsed = JSON.parse(text);
    if (parsed.codigo === "SESSAO_EM_USO") {
      return new ApiError(MENSAGEM_SESSAO_EM_USO, response.status, null, parsed.codigo);
    }
    if (parsed.mensagem) message = String(parsed.mensagem);
    else if (parsed.message) message = String(parsed.message);
    else if (parsed.error && typeof parsed.error === "string") message = String(parsed.error);
    else if (parsed.detail) message = String(parsed.detail);
  } catch {
    message = text.trim();
  }
  // an HTML error page (Tomcat, proxy) is not a message for the user: drop it and use the status text below
  if (/^\s*<(!doctype|html|\?xml)/i.test(message) || /<\/?(html|body|head)\b/i.test(message)) {
    message = "";
  }

  if (response.status === 401) {
    if (!message || /^(bad credentials|unauthorized|status 401)$/i.test(message.trim())) {
      return new ApiError(
        "Usuário ou senha incorretos. Por favor, verifique suas credenciais.",
        401,
      );
    }
    return new ApiError(message, 401);
  }

  if (response.status === 403) {
    if (message.includes("Invalid CORS request") || text.includes("Invalid CORS request")) {
      return new ApiError(
        "Erro de CORS/Permissão (403): O backend rejeitou a requisição desta origem. Verifique as origens permitidas (allowedOrigins) no Spring Boot.",
        403,
      );
    }
    return new ApiError(
      message || "Acesso negado: você não possui permissão para acessar este recurso (403).",
      403,
    );
  }

  if (response.status === 404) {
    return new ApiError(message || `Recurso não encontrado no servidor (404).`, 404);
  }

  if (response.status >= 500) {
    return new ApiError(
      message || `Erro interno no servidor (${response.status}). Tente novamente mais tarde.`,
      response.status,
    );
  }

  return new ApiError(message || `Erro na requisição (${response.status})`, response.status);
}

export async function apiGet<T>(
  path: string,
  token: string,
  opcoes: { tempoLimiteMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await apiFetch(
    path,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(opcoes.signal && { signal: opcoes.signal }),
    },
    opcoes.tempoLimiteMs,
  );

  if (!response.ok) {
    throw await parseApiError(response);
  }

  return response.json();
}

export async function apiPost<T = void>(path: string, body: any, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await apiFetch(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw await parseApiError(response);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : (undefined as T);
}

export async function apiPut<T = void>(path: string, body: any, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await apiFetch(path, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw await parseApiError(response);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : (undefined as T);
}

export async function apiDelete<T = void>(path: string, token: string): Promise<T> {
  const response = await apiFetch(path, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw await parseApiError(response);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : (undefined as T);
}
