// Baixa um trecho da tela (gráfico ou tabela) como PNG com fundo transparente, sem dependências:
// copia o elemento com os estilos calculados, desenha via SVG <foreignObject> num canvas e salva.

/** Copia os estilos calculados de `de` para `para`, elemento a elemento (as árvores são iguais). */
function copiarEstilos(de: Element, para: Element) {
  const cs = getComputedStyle(de);
  const st = (para as HTMLElement | SVGElement).style;
  if (st) {
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i]!;
      st.setProperty(p, cs.getPropertyValue(p), cs.getPropertyPriority(p));
    }
    // Sem rolagem, altura máxima nem cabeçalho fixo: a imagem mostra o conteúdo inteiro.
    if (cs.position === "sticky") st.setProperty("position", "static");
    // Caixa com rolagem ou altura máxima cresce até caber o conteúdo.
    // (SVG fica de fora: o navegador já põe overflow hidden em todo <svg>.)
    if (
      de instanceof HTMLElement &&
      (cs.overflowX !== "visible" || cs.overflowY !== "visible" || cs.maxHeight !== "none")
    ) {
      st.setProperty("overflow", "visible");
      st.setProperty("max-height", "none");
      st.setProperty("height", "auto");
      st.setProperty("block-size", "auto");
      st.setProperty("width", "auto");
      st.setProperty("inline-size", "auto");
    }
    st.setProperty("transition", "none");
    st.setProperty("animation", "none");
    contorno(de, st, cs);
  }
  const a = de.children,
    b = para.children;
  for (let i = 0; i < a.length && i < b.length; i++) copiarEstilos(a[i]!, b[i]!);
}

const HALO = "rgba(255,255,255,0.95)";
const temTextoProprio = (el: Element) =>
  Array.from(el.childNodes).some(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "",
  );

/**
 * Contorno branco em textos, linhas, pontos e barras: o PNG é transparente, e sem o contorno o texto
 * escuro some quando o visualizador de imagens mostra o fundo preto. Em slide ou documento claro
 * o contorno não aparece.
 */
/** Cor clara (texto branco em célula verde, por exemplo) não precisa de contorno. */
function clara(cor: string) {
  const m = cor.match(/[\d.]+/g);
  if (!m || m.length < 3) return false;
  const [r, g, b] = m.map(Number) as [number, number, number];
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

function contorno(de: Element, st: CSSStyleDeclaration, cs: CSSStyleDeclaration) {
  const tag = de.tagName.toLowerCase();
  if (tag === "text" || tag === "tspan") {
    if (clara(cs.fill)) return;
    st.setProperty("paint-order", "stroke");
    st.setProperty("stroke", HALO);
    st.setProperty("stroke-width", "3px");
    st.setProperty("stroke-linejoin", "round");
    return;
  }
  if (de instanceof SVGElement) {
    const c = de.classList;
    if (
      c.contains("recharts-line-curve") ||
      c.contains("recharts-dot") ||
      c.contains("recharts-rectangle")
    ) {
      st.setProperty("filter", `drop-shadow(0 0 1px ${HALO}) drop-shadow(0 0 1px ${HALO})`);
    }
    return;
  }
  if (temTextoProprio(de) && !clara(cs.color)) {
    st.setProperty("-webkit-text-stroke", `3px ${HALO}`);
    st.setProperty("paint-order", "stroke fill");
    st.setProperty("text-shadow", `0 0 1px ${HALO}`);
  }
}

export async function baixarImagem(el: HTMLElement, nome: string, escala = 2): Promise<void> {
  const clone = el.cloneNode(true) as HTMLElement;
  copiarEstilos(el, clone);
  clone.querySelectorAll("[data-sem-imagem]").forEach((n) => n.remove());
  clone.style.setProperty("background", "transparent");
  clone.style.setProperty("margin", "0");
  // Folga em volta para nada encostar na borda da imagem.
  clone.style.setProperty("padding", "16px");
  clone.style.setProperty("box-sizing", "content-box");
  clone.style.setProperty("width", `${el.clientWidth}px`);
  clone.style.setProperty("overflow", "visible");
  clone.style.setProperty("height", "auto");

  // Mede o clone já sem rolagem (tabelas longas ficam inteiras).
  const caixa = document.createElement("div");
  caixa.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none;";
  caixa.appendChild(clone);
  document.body.appendChild(caixa);
  const w = Math.ceil(Math.max(clone.scrollWidth, clone.offsetWidth)) + 2;
  const h = Math.ceil(Math.max(clone.scrollHeight, clone.offsetHeight)) + 2;
  clone.style.setProperty("width", `${w}px`);
  clone.style.setProperty("box-sizing", "border-box");
  caixa.remove();

  const xml = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();

  const canvas = document.createElement("canvas");
  canvas.width = w * escala;
  canvas.height = h * escala;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Este navegador não permite gerar a imagem.");
  ctx.scale(escala, escala);
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("Não foi possível gerar a imagem.");

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nome.replace(/[\\/:*?"<>|]+/g, "-").trim() || "grafico"}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
