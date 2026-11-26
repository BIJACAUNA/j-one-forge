import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { APP_CONFIG } from "@/app.config";
import { PageHeader } from "@/components/page-header";
import { CardsSkeleton } from "@/components/loading-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { GradePaineis, Painel } from "@/components/graficos/painel";
import {
  GraficoBarras,
  GraficoLinhas,
  GraficoRanking,
  GraficoRosca,
} from "@/components/graficos/graficos";
import { Kpi } from "@/components/graficos/kpi";
import { COR_NEUTRA } from "@/components/graficos/cores";
import { downloadCsv, formatNumberBr } from "@/utils/export-csv";

export const Route = createFileRoute("/exemplo-dashboard")({
  head: () => ({ meta: [{ title: `Exemplo de Dashboard | ${APP_CONFIG.name}` }] }),
  component: ExemploDashboardPage,
});

type Mes = { mes: string; real: number; meta: number; anoAnterior: number };
type Dados = {
  meses: Mes[];
  lojas: { loja: string; atual: number; anterior: number }[];
  categorias: { nome: string; valor: number }[];
  vendedores: { nome: string; valor: number }[];
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// Mock — troque por: const { token } = useAuth(); apiGet<Dados>("/api/v1/...", token!)
async function fetchDashboard(): Promise<Dados> {
  await new Promise((r) => setTimeout(r, 1000)); // simula a latência da API
  const meses = MESES.map((mes, i) => {
    const base = 820 + i * 22 + Math.round(Math.sin(i / 1.6) * 90);
    return { mes, real: base, meta: 850 + i * 20, anoAnterior: Math.round(base * 0.9) };
  });
  return {
    meses,
    lojas: [
      { loja: "Centro", atual: 3420, anterior: 3180 },
      { loja: "Shop. Norte", atual: 2890, anterior: 3010 },
      { loja: "Shop. Sul", atual: 2610, anterior: 2240 },
      { loja: "Aeroporto", atual: 1530, anterior: 1390 },
    ],
    categorias: [
      { nome: "Móveis", valor: 4680 },
      { nome: "Eletro", valor: 2950 },
      { nome: "Colchões", valor: 1720 },
      { nome: "Decoração", valor: 690 },
      { nome: "Outros", valor: 410 },
    ],
    vendedores: [
      "Ana Souza",
      "Bruno Lima",
      "Carla Dias",
      "Diego Rocha",
      "Elisa Prado",
      "Fábio Nunes",
      "Gabi Torres",
      "Hugo Melo",
      "Iara Costa",
      "João Pires",
      "Karen Luz",
      "Léo Matos",
    ].map((nome, i) => ({ nome, valor: 980 - i * 58 + ((i * 37) % 70) })),
  };
}

/** Valores em R$ mil. */
const mil = (v: number) => `R$ ${v.toLocaleString("pt-BR")} mil`;
const milCurto = (v: number) =>
  v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : `${v}`;

function ExemploDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["exemplo-dashboard"],
    queryFn: fetchDashboard,
    meta: { erro: "Falha ao carregar o dashboard." },
  });

  const meses = data?.meses ?? [];
  const total = meses.reduce((s, m) => s + m.real, 0);
  const totalMeta = meses.reduce((s, m) => s + m.meta, 0);
  const totalAnterior = meses.reduce((s, m) => s + m.anoAnterior, 0);
  const ultimo = meses.at(-1);
  const penultimo = meses.at(-2);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
      <PageHeader
        title="Exemplo de Dashboard"
        subtitle="Indicadores, gráficos com Expandir e Baixar imagem"
        // ⤓ da faixa verde: os números mês a mês em CSV.
        onExport={() =>
          downloadCsv(
            ["Mês", "Realizado (R$ mil)", "Meta (R$ mil)", "Ano anterior (R$ mil)"],
            meses.map((m) => [
              m.mes,
              formatNumberBr(m.real, 0),
              formatNumberBr(m.meta, 0),
              formatNumberBr(m.anoAnterior, 0),
            ]),
            "dashboard-mensal",
          )
        }
        exportDisabled={meses.length === 0}
      />
      <main className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
        {isLoading || !data || !ultimo || !penultimo ? (
          <>
            <CardsSkeleton />
            <GradePaineis>
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="space-y-3 rounded-xl border bg-card p-4" aria-hidden>
                  <Skeleton className="h-3.5 w-1/3" />
                  <Skeleton className="h-56 w-full" />
                </div>
              ))}
            </GradePaineis>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                rotulo="Faturamento no ano"
                valor={`R$ ${milCurto(total)}`}
                variacao={total / totalAnterior - 1}
                detalhe="vs. ano anterior"
              />
              <Kpi
                rotulo="Atingimento da meta"
                valor={`${Math.round((total / totalMeta) * 100)}%`}
                variacao={total / totalMeta - 1}
                detalhe={`meta R$ ${milCurto(totalMeta)}`}
              />
              <Kpi
                rotulo="Último mês"
                valor={mil(ultimo.real)}
                variacao={ultimo.real / penultimo.real - 1}
                detalhe={`vs. ${penultimo.mes}`}
              />
              <Kpi
                rotulo="Devoluções"
                valor="1,8%"
                variacao={-0.12}
                detalhe="das vendas"
                menorMelhor
              />
            </div>

            <GradePaineis>
              <Painel titulo="Faturamento mensal" sub="Realizado x meta, em R$ mil">
                <GraficoLinhas
                  dados={meses}
                  categoria="mes"
                  formato={mil}
                  formatoEixo={(v) => v.toLocaleString("pt-BR")}
                  series={[
                    { chave: "real", nome: "Realizado", area: true },
                    { chave: "meta", nome: "Meta", tracejada: true },
                  ]}
                />
              </Painel>

              <Painel titulo="Vendas por loja" sub="Ano atual x anterior, em R$ mil">
                <GraficoBarras
                  dados={data.lojas}
                  categoria="loja"
                  formato={mil}
                  formatoEixo={milCurto}
                  rotulos
                  series={[
                    { chave: "atual", nome: "Ano atual" },
                    { chave: "anterior", nome: "Ano anterior", cor: COR_NEUTRA },
                  ]}
                />
              </Painel>

              <Painel titulo="Mix por categoria" sub="Participação no faturamento do ano">
                <GraficoRosca dados={data.categorias} formato={milCurto} />
              </Painel>

              <Painel titulo="Top vendedores" sub="Expanda para ver todos">
                <GraficoRanking
                  dados={data.vendedores}
                  categoria="nome"
                  valor="valor"
                  formato={(v) => `R$ ${v} mil`}
                  limite={6}
                />
              </Painel>
            </GradePaineis>
          </>
        )}
      </main>
    </div>
  );
}
