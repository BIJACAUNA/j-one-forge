import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Area,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COR, COR_NEUTRA, SERIES } from "./cores";
import { usePainel } from "./painel-contexto";

/**
 * Modelos de gráfico (Recharts) no padrão J-One. Vão dentro de um <Painel>,
 * que dá os botões Expandir e Baixar imagem.
 *
 *   const series = [{ chave: "real", nome: "Realizado" }, { chave: "meta", nome: "Meta", tracejada: true }];
 *   <GraficoLinhas dados={meses} categoria="mes" series={series} formato={brlMil} />
 *
 * Cores: a série i usa SERIES[i] (ordem validada para daltonismo), a menos que
 * `cor` seja informada. Com 2+ séries aparece a legenda; com 1, o título do
 * painel já diz o que é.
 */

export interface Serie {
  chave: string;
  nome: string;
  cor?: string;
  /** Linha tracejada e cinza (meta, ano anterior). */
  tracejada?: boolean;
  /** Área clara sob a linha. */
  area?: boolean;
}

type Ponto = Record<string, string | number | null>;
type Formato = (v: number) => string;

const ALTURA_EXPANDIDO = 460;
const eixo = { fontSize: 11, fill: COR.texto };

const corDa = (s: Serie, i: number) =>
  s.cor ?? (s.tracejada ? COR_NEUTRA : (SERIES[i % SERIES.length] ?? COR_NEUTRA));

function useAltura(altura: number) {
  const { expandido } = usePainel();
  return { expandido, h: expandido ? Math.max(altura, ALTURA_EXPANDIDO) : altura };
}

/** Legenda em HTML (texto na cor do texto; a cor fica só no marcador). */
export function Legenda({
  itens,
}: {
  itens: { nome: string; cor: string; tracejada?: boolean | undefined }[];
}) {
  if (itens.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {itens.map((it) => (
        <li key={it.nome} className="flex items-center gap-1.5">
          {it.tracejada ? (
            <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: it.cor }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.cor }} />
          )}
          {it.nome}
        </li>
      ))}
    </ul>
  );
}

type ItemDica = {
  dataKey?: unknown;
  name?: unknown;
  value?: unknown;
  color?: string | undefined;
  payload?: unknown;
};

/** Caixa do tooltip, igual em todos os gráficos. */
function Dica({
  active,
  payload,
  label,
  formato,
}: {
  active?: boolean | undefined;
  payload?: readonly ItemDica[] | undefined;
  label?: unknown;
  formato: Formato;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      {label != null && <p className="mb-1 font-semibold">{String(label)}</p>}
      <ul className="space-y-0.5">
        {payload.map((p) => (
          <li key={String(p.dataKey ?? p.name)} className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: (p.payload as { cor?: string })?.cor ?? p.color }}
            />
            <span className="text-muted-foreground">{String(p.name ?? "")}</span>
            <span className="ml-auto pl-3 font-semibold tabular-nums">
              {p.value == null ? "—" : formato(Number(p.value))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Moldura({ legenda, children }: { legenda: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {legenda}
      {children}
    </div>
  );
}

/**
 * Barras verticais (agrupadas quando há várias séries).
 * `rotulos`: valor em cima de cada barra — use com poucas barras (até ~12).
 */
export function GraficoBarras({
  dados,
  categoria,
  series,
  formato,
  formatoEixo,
  altura = 260,
  rotulos = false,
}: {
  dados: Ponto[];
  categoria: string;
  series: Serie[];
  formato: Formato;
  formatoEixo?: Formato;
  altura?: number;
  rotulos?: boolean;
}) {
  const { h } = useAltura(altura);
  const itens = series.map((s, i) => ({ nome: s.nome, cor: corDa(s, i) }));
  return (
    <Moldura legenda={<Legenda itens={itens} />}>
      <ResponsiveContainer width="100%" height={h}>
        <BarChart
          data={dados}
          margin={{ top: rotulos ? 18 : 8, right: 8, left: 0, bottom: 0 }}
          barGap={2}
        >
          <CartesianGrid vertical={false} stroke={COR.grade} />
          <XAxis dataKey={categoria} tick={eixo} tickLine={false} axisLine={false} />
          <YAxis
            tick={eixo}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={formatoEixo ?? formato}
          />
          <Tooltip
            cursor={{ fill: COR.grade, fillOpacity: 0.4 }}
            content={(p) => <Dica {...p} formato={formato} />}
          />
          {series.map((s, i) => (
            <Bar
              key={s.chave}
              dataKey={s.chave}
              name={s.nome}
              fill={corDa(s, i)}
              radius={[4, 4, 0, 0]}
              maxBarSize={44}
              isAnimationActive={false}
            >
              {rotulos && (
                <LabelList
                  dataKey={s.chave}
                  position="top"
                  formatter={(v: unknown) => (v == null ? "" : (formatoEixo ?? formato)(Number(v)))}
                  style={{ fontSize: 10.5, fontWeight: 600, fill: COR.rotulo }}
                />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Moldura>
  );
}

/**
 * Ranking em barras horizontais, do maior para o menor (uma série).
 * Bom para nomes longos (lojas, vendedores, categorias). Valor no fim de cada barra.
 */
export function GraficoRanking({
  dados,
  categoria,
  valor,
  formato,
  cor = SERIES[0],
  limite = 10,
}: {
  dados: Ponto[];
  categoria: string;
  valor: string;
  formato: Formato;
  cor?: string;
  /** Mostra só os N primeiros. */
  limite?: number;
}) {
  const { expandido } = usePainel();
  const ordenados = [...dados]
    .sort((a, b) => Number(b[valor] ?? 0) - Number(a[valor] ?? 0))
    .slice(0, expandido ? undefined : limite);
  const h = Math.max(160, ordenados.length * 30 + 16);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart
        data={ordenados}
        layout="vertical"
        margin={{ top: 0, right: 64, left: 0, bottom: 0 }}
      >
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey={categoria}
          tick={eixo}
          tickLine={false}
          axisLine={false}
          width={120}
        />
        <Tooltip
          cursor={{ fill: COR.grade, fillOpacity: 0.4 }}
          content={(p) => <Dica {...p} formato={formato} />}
        />
        <Bar
          dataKey={valor}
          name="Valor"
          fill={cor}
          radius={[0, 4, 4, 0]}
          barSize={18}
          isAnimationActive={false}
        >
          <LabelList
            dataKey={valor}
            position="right"
            formatter={(v: unknown) => (v == null ? "" : formato(Number(v)))}
            style={{ fontSize: 11, fontWeight: 600, fill: COR.rotulo }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Linhas ao longo do tempo (área opcional; meta/ano anterior tracejados em cinza). */
export function GraficoLinhas({
  dados,
  categoria,
  series,
  formato,
  formatoEixo,
  altura = 260,
}: {
  dados: Ponto[];
  categoria: string;
  series: Serie[];
  formato: Formato;
  formatoEixo?: Formato;
  altura?: number;
}) {
  const { h } = useAltura(altura);
  const itens = series.map((s, i) => ({ nome: s.nome, cor: corDa(s, i), tracejada: s.tracejada }));
  return (
    <Moldura legenda={<Legenda itens={itens} />}>
      <ResponsiveContainer width="100%" height={h}>
        <ComposedChart data={dados} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={COR.grade} />
          <XAxis dataKey={categoria} tick={eixo} tickLine={false} axisLine={false} />
          <YAxis
            tick={eixo}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={formatoEixo ?? formato}
          />
          <Tooltip
            cursor={{ stroke: COR.texto, strokeDasharray: "3 3" }}
            content={(p) => <Dica {...p} formato={formato} />}
          />
          {series.map((s, i) =>
            s.area ? (
              <Area
                key={`${s.chave}-area`}
                dataKey={s.chave}
                stroke="none"
                fill={corDa(s, i)}
                fillOpacity={0.12}
                legendType="none"
                tooltipType="none"
                isAnimationActive={false}
              />
            ) : null,
          )}
          {series.map((s, i) => (
            <Line
              key={s.chave}
              dataKey={s.chave}
              name={s.nome}
              stroke={corDa(s, i)}
              strokeWidth={2}
              {...(s.tracejada ? { strokeDasharray: "5 4" } : {})}
              dot={
                s.tracejada
                  ? false
                  : { r: 3, fill: corDa(s, i), stroke: COR.superficie, strokeWidth: 2 }
              }
              activeDot={{ r: 5, stroke: COR.superficie, strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </Moldura>
  );
}

/**
 * Rosca (parte de um todo). Use com até 5 fatias; o resto vira "Outros".
 * O total fica no centro e a legenda traz valor e %.
 */
export function GraficoRosca({
  dados,
  formato,
  rotuloTotal = "Total",
  altura = 220,
}: {
  dados: { nome: string; valor: number; cor?: string }[];
  formato: Formato;
  rotuloTotal?: string;
  altura?: number;
}) {
  const { h } = useAltura(altura);
  const total = dados.reduce((s, d) => s + d.valor, 0);
  const fatias = dados.map((d, i) => ({
    ...d,
    cor: d.cor ?? (d.nome === "Outros" ? COR_NEUTRA : (SERIES[i % SERIES.length] ?? COR_NEUTRA)),
  }));
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative min-w-[180px] flex-1">
        <ResponsiveContainer width="100%" height={h}>
          <PieChart>
            <Tooltip content={(p) => <Dica {...p} label={undefined} formato={formato} />} />
            <Pie
              data={fatias}
              dataKey="valor"
              nameKey="nome"
              innerRadius="62%"
              outerRadius="92%"
              stroke={COR.superficie}
              strokeWidth={2}
              isAnimationActive={false}
            >
              {fatias.map((f) => (
                <Cell key={f.nome} fill={f.cor} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[11px] text-muted-foreground">{rotuloTotal}</p>
            <p className="text-lg font-bold tabular-nums">{formato(total)}</p>
          </div>
        </div>
      </div>
      <ul className="min-w-40 space-y-1.5 text-xs">
        {fatias.map((f) => (
          <li key={f.nome} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: f.cor }} />
            <span className="text-muted-foreground">{f.nome}</span>
            <span className="ml-auto pl-3 font-semibold tabular-nums">{formato(f.valor)}</span>
            <span className="w-10 text-right tabular-nums text-muted-foreground">
              {total ? `${Math.round((f.valor / total) * 100)}%` : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
