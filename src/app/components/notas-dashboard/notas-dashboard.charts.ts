// src/app/components/notas-dashboard/notas-dashboard.charts.ts
// Construção dos gráficos do dashboard (Chart.js via PrimeNG <p-chart>).
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { NotasDashboardResumo, NotasEmpresaRanking, NotasSerieItem } from '../../models/nota.model';
import { formatCompact, formatMesAno } from '../../shared/format';

/* Paleta alinhada ao tema 2RS (dark OLED + acento teal). */
const COR_PRESTADAS = '#2dd4bf';
const COR_TOMADAS = '#38bdf8';
const COR_OUTRAS = '#737373';
const GRID = 'rgba(255, 255, 255, 0.06)';
const TICK = '#a3a3a3';
const TEXTO = '#e4e4e7';
const FUNDO_TOOLTIP = '#18181b';
const BORDA_TOOLTIP = '#27272a';

const moeda = (v: number) =>
  `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const tooltipBase = {
  backgroundColor: FUNDO_TOOLTIP,
  borderColor: BORDA_TOOLTIP,
  borderWidth: 1,
  titleColor: TEXTO,
  bodyColor: '#d4d4d8',
  padding: 12,
  cornerRadius: 4,
  displayColors: true,
  boxPadding: 6,
  usePointStyle: true,
};

function legendInferior() {
  return {
    position: 'bottom' as const,
    labels: {
      color: '#d4d4d8',
      usePointStyle: true,
      boxWidth: 8,
      boxHeight: 8,
      padding: 16,
      font: { family: "'JetBrains Mono', monospace", size: 11 },
    },
  };
}

function escalasBase() {
  return {
    x: {
      grid: { color: GRID, drawTicks: false },
      ticks: { color: TICK, font: { family: "'JetBrains Mono', monospace", size: 11 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
      border: { display: false },
    },
    y: {
      grid: { color: GRID, drawTicks: false },
      ticks: { color: TICK, font: { family: "'JetBrains Mono', monospace", size: 11 } },
      border: { display: false },
      beginAtZero: true,
    },
  };
}

function comLabels(series: NotasSerieItem[]): string[] {
  return series.map(s => formatMesAno(s.competencia ?? ''));
}

/** Plugin local: desenha o total no centro da rosca. */
export const splitPlugins: Plugin<'doughnut'>[] = [
  {
    id: 'centerText',
    afterDatasetsDraw(chart) {
      const meta = chart.getDatasetMeta(0);
      const arc = meta?.data?.[0] as unknown as { x?: number; y?: number } | undefined;
      const dataTotal = ((chart.data.datasets[0]?.data ?? []) as number[]).reduce((a, b) => a + b, 0);
      if (!arc || arc.x === undefined || arc.y === undefined || dataTotal === 0) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4f4f5';
      ctx.font = "600 17px 'JetBrains Mono', monospace";
      ctx.fillText(formatCompact(dataTotal), arc.x, arc.y - 4);
      ctx.fillStyle = '#a3a3a3';
      ctx.font = "500 10px 'JetBrains Mono', monospace";
      ctx.fillText('notas', arc.x, arc.y + 12);
      ctx.restore();
    },
  },
];

export function buildEmissoesChart(series: NotasSerieItem[]): ChartData<'bar'> {
  const chronological = [...series].slice(-12);
  return {
    labels: comLabels(chronological),
    datasets: [
      {
        label: 'Prestadas',
        data: chronological.map(s => s.notas_prestadas),
        backgroundColor: COR_PRESTADAS,
        borderRadius: 3,
        maxBarThickness: 22,
      },
      {
        label: 'Tomadas',
        data: chronological.map(s => s.notas_tomadas),
        backgroundColor: COR_TOMADAS,
        borderRadius: 3,
        maxBarThickness: 22,
      },
    ],
  };
}

export function buildValoresChart(series: NotasSerieItem[]): ChartData<'line'> {
  const chronological = [...series].slice(-12);
  return {
    labels: comLabels(chronological),
    datasets: [
      {
        label: 'Prestados',
        data: chronological.map(s => s.valor_prestado),
        borderColor: COR_PRESTADAS,
        backgroundColor: 'rgba(45, 212, 191, 0.12)',
        fill: true,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: COR_PRESTADAS,
      },
      {
        label: 'Tomados',
        data: chronological.map(s => s.valor_tomado),
        borderColor: COR_TOMADAS,
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: COR_TOMADAS,
      },
    ],
  };
}

export function buildSplitChart(resumo: NotasDashboardResumo | null): ChartData<'doughnut'> {
  const prestadas = resumo?.notas_prestadas ?? 0;
  const tomadas = resumo?.notas_tomadas ?? 0;
  const outras = resumo?.notas_outras ?? 0;
  return {
    labels: ['Prestadas', 'Tomadas', 'Outras'],
    datasets: [
      {
        data: [prestadas, tomadas, outras],
        backgroundColor: [COR_PRESTADAS, COR_TOMADAS, COR_OUTRAS],
        borderColor: '#171717',
        borderWidth: 2,
        hoverOffset: 8,
      },
    ],
  };
}

export function buildTopEmpresasChart(empresas: NotasEmpresaRanking[]): ChartData<'bar'> {
  const top = [...empresas].slice(0, 8).reverse();
  return {
    labels: top.map(e => {
      const nome = (e.nome ?? '—').trim();
      return nome.length > 34 ? nome.slice(0, 33) + '…' : nome;
    }),
    datasets: [
      {
        label: 'Prestados',
        data: top.map(e => e.valor_prestado),
        backgroundColor: COR_PRESTADAS,
        borderRadius: 3,
        maxBarThickness: 18,
      },
      {
        label: 'Tomados',
        data: top.map(e => e.valor_tomado),
        backgroundColor: COR_TOMADAS,
        borderRadius: 3,
        maxBarThickness: 18,
      },
    ],
  };
}

const escalasYcompactas = {
  ...escalasBase(),
  y: {
    ...escalasBase().y,
    ticks: {
      ...escalasBase().y.ticks,
      callback: (v: string | number) => formatCompact(Number(v)),
    },
  },
};

export function emissoesOptions(): ChartOptions<'bar'> {
  return {
    maintainAspectRatio: false,
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: legendInferior(),
      tooltip: {
        ...tooltipBase,
        callbacks: {
          title: items => items[0]?.label ?? '',
          label: item => ` ${item.dataset.label}: ${Number(item.parsed.y).toLocaleString('pt-BR')}`,
        },
      },
    },
    scales: escalasBase(),
  };
}

export function valoresOptions(): ChartOptions<'line'> {
  return {
    maintainAspectRatio: false,
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: legendInferior(),
      tooltip: {
        ...tooltipBase,
        callbacks: {
          label: item => ` ${moeda(Number(item.parsed.y))}`,
        },
      },
    },
    scales: escalasYcompactas,
  };
}

export function splitOptions(): ChartOptions<'doughnut'> {
  return {
    maintainAspectRatio: false,
    responsive: true,
    cutout: '62%',
    plugins: {
      legend: legendInferior(),
      tooltip: {
        ...tooltipBase,
        callbacks: {
          label: item => {
            const total = (item.dataset.data as number[]).reduce((a, b) => a + b, 0);
            const pct = total > 0 ? ((Number(item.parsed) / total) * 100).toFixed(1) : '0.0';
            return ` ${item.label}: ${Number(item.parsed).toLocaleString('pt-BR')} (${pct}%)`;
          },
        },
      },
    },
  };
}

export function topEmpresasOptions(): ChartOptions<'bar'> {
  return {
    maintainAspectRatio: false,
    responsive: true,
    indexAxis: 'y',
    plugins: {
      legend: legendInferior(),
      tooltip: {
        ...tooltipBase,
        callbacks: {
          title: items => items[0]?.label ?? '',
          label: item => ` ${item.dataset.label}: ${moeda(Number(item.parsed.x))}`,
        },
      },
    },
    scales: {
      x: {
        stacked: true,
        grid: { color: GRID, drawTicks: false },
        ticks: {
          color: TICK,
          font: { family: "'JetBrains Mono', monospace", size: 11 },
          callback: (v: string | number) => formatCompact(Number(v)),
        },
        border: { display: false },
        beginAtZero: true,
      },
      y: {
        stacked: true,
        grid: { display: false, drawTicks: false },
        ticks: {
          color: '#d4d4d8',
          font: { family: "'JetBrains Mono', monospace", size: 10 },
          autoSkip: false,
        },
        border: { display: false },
      },
    },
  };
}
