import { APP_ID, apiPost } from "./api-client";
import { dispositivoId, guardarDispositivoId } from "./dispositivo";

export { APP_ID };

export const loginClient = async (data: { username: string; password: string }) => {
  const json = await apiPost<{ token?: string; message?: string }>("/api/v1/auth/login", {
    ...data,
    dispositivoId: dispositivoId(),
  });
  if (!json.token) throw new Error("Resposta de login sem token");
  return { token: json.token };
};

export interface PortalAuthPayload {
  portalToken?: string;
  userId?: number;
  appId?: number;
  ticket?: string;
  ssoTicket?: string;
}

export interface ExchangeTokenResponse {
  internalToken: string;
  /** Só vem quando a sessão é única (ver src/lib/dispositivo.ts). */
  dispositivoId?: string | null;
  user: {
    id: number;
    name: string;
    role: string;
    permissions: string[];
  };
}

/** POST /api/v1/auth/sso — autentica o ticket de uso único emitido pelo Portal J-One. */
export async function authenticateSsoTicket(
  ticket: string,
  appId: number = APP_ID,
): Promise<ExchangeTokenResponse> {
  const sessao = await apiPost<ExchangeTokenResponse>("/api/v1/auth/sso", { ticket, appId });
  guardarDispositivoId(sessao.dispositivoId);
  return sessao;
}

/** POST /api/v1/auth/exchange-token — troca o token do Portal pelo JWT interno da API. */
export async function exchangePortalToken(
  payload: PortalAuthPayload,
): Promise<ExchangeTokenResponse> {
  const body = { appId: payload.appId ?? APP_ID, ...payload };
  const sessao = await apiPost<ExchangeTokenResponse>("/api/v1/auth/exchange-token", body);
  guardarDispositivoId(sessao.dispositivoId);
  return sessao;
}
