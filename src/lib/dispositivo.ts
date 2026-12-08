// Identificador deste navegador, enviado no login (sessão única por login).
// A chave `jone_dispositivo` é comum ao Portal e às ferramentas do mesmo
// endereço: assim a API reconhece que é o mesmo computador.

const CHAVE = "jone_dispositivo";

function novoId(): string {
  // randomUUID só existe em https/localhost; getRandomValues existe sempre.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** undefined quando o navegador não deixa guardar: um id novo a cada carga
 * faria o próprio usuário ser barrado, então o login segue sem o campo. */
export function dispositivoId(): string | undefined {
  try {
    let id = localStorage.getItem(CHAVE);
    if (!id) {
      id = novoId();
      localStorage.setItem(CHAVE, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

/** Grava o dispositivoId que o SSO / a troca de token devolvem; sem ele, não mexe. */
export function guardarDispositivoId(id: string | null | undefined): void {
  if (!id) return;
  try {
    localStorage.setItem(CHAVE, id);
  } catch {
    /* navegador não deixa guardar */
  }
}
