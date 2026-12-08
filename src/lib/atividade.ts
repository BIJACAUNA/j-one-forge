// Consultas periódicas só enquanto alguém usa a tela. Na sessão única, toda
// chamada autenticada conta como uso do login: sem esta pausa, uma aba
// esquecida aberta seguraria o login indefinidamente.
//
// Use no lugar de setInterval / refetchInterval em chamadas com token:
//   useEffect(() => repetirComUso(() => void conferir(), 5 * 60_000), []);

const EVENTOS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "focus"];

let ultimaInteracao = 0;
const ouvintes = new Set<() => void>();

if (typeof window !== "undefined") {
  const registrar = () => {
    ultimaInteracao = Date.now();
    ouvintes.forEach((f) => f());
  };
  for (const evento of EVENTOS) window.addEventListener(evento, registrar, { passive: true });
}

/** Chama `consultar` a cada `intervaloMs`, mas só se houve interação desde a
 * chamada anterior (ou se `contaComoUso()`); sem isso chama `emPausa`. Na
 * primeira interação depois de uma pausa, consulta na hora. Devolve a função
 * que para tudo. */
export function repetirComUso(
  consultar: () => void,
  intervaloMs: number,
  {
    contaComoUso = () => false,
    emPausa,
  }: { contaComoUso?: () => boolean; emPausa?: () => void } = {},
): () => void {
  let ultimaConsulta = Date.now();
  let pausado = false;
  const rodar = () => {
    ultimaConsulta = Date.now();
    pausado = false;
    consultar();
  };
  const timer = setInterval(() => {
    if (contaComoUso() || ultimaInteracao >= ultimaConsulta) return rodar();
    pausado = true;
    emPausa?.();
  }, intervaloMs);
  const aoInteragir = () => {
    if (pausado) rodar();
  };
  ouvintes.add(aoInteragir);
  return () => {
    clearInterval(timer);
    ouvintes.delete(aoInteragir);
  };
}
