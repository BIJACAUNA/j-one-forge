/**
 * Cores dos gráficos.
 *
 * SERIES: cores por série, usadas sempre NESTA ordem (série 1 = verde, 2 = ocre...).
 * A paleta passou no validador de daltonismo (protan/deutan/tritan), mas só na
 * ordem abaixo: não embaralhe. A cor segue a série, nunca a posição: se um filtro
 * tirar uma série, as outras mantêm a cor. Mais de 5 séries: agrupe o resto em "Outros".
 */
export const SERIES = ["#2F7A45", "#B8860B", "#3A6EA5", "#C0573B", "#7A5AB8"] as const;

/** Cinza para "Outros", meta e comparação (não é uma série de identidade). */
export const COR_NEUTRA = "#9AA39B";

export const COR = {
  grade: "#E2DBC8",
  texto: "#4A5A4D",
  rotulo: "#0B2010",
  /** Fundo do card: separa barras e fatias (2px). */
  superficie: "#FAF7EE",
};
