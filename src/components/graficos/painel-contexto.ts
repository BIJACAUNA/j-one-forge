import { createContext, useContext } from "react";

/** Diz ao gráfico se ele está no card ou no modal de expandir (para crescer). */
export const PainelCtx = createContext<{ expandido: boolean }>({ expandido: false });

export const usePainel = () => useContext(PainelCtx);
