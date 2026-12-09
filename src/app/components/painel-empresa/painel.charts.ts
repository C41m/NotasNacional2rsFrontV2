import type { ChartData, ChartOptions, ScriptableContext } from 'chart.js';
import { NotasSerieItem } from '../../models/nota.model';
import { formatMesAno } from '../../shared/format';

/** Resolve tokens CSS para valores que o Canvas aceita. */
function cor(token: string, fallback: string): string {
  const el = document.createElement('span');
  el.style.display = 'none';
  el.style.color = `var(${token}, ${fallback})`;
  document.body.appendChild(el);
  const resolvida = getComputedStyle(el).color;
  el.remove();
  return resolvida || fallback;
}

function base(): { texto: string; grid: string; superficie: string; primaria: string; secundaria: string; terciaria: string; neutra: string } {
  return {
    texto: cor('--app-text-muted', '#64748b'),
    grid: cor('--app-border', '#e2e8f0'),
    superficie: cor('--app-surface', '#ffffff'),
    primaria: cor('--p-primary-color', '#0d9488'),
    secundaria: cor('--p-blue-500', '#0ea5e9'),
    terciaria: cor('--p-amber-500', '#f59e0b'),
    neutra: cor('--app-text-dim', '#64748b')
  };
}

/** Converte a cor resolvida (rgb/hex) em uma versão translúcida. */
function comAlfa(valor: string, alfa: number): string {
  if (valor.startsWith('rgb(')) {
    return valor.replace('rgb(', 'rgba(').replace(')', `, ${alfa})`);
  }
  if (valor.startsWith('#')) {
    const a = Math.round(alfa * 255).toString(16).padStart(2, '0');
    return valor.length === 7 ? valor + a : valor;
  }
  return valor;
}

/** Janela de 12 meses terminando na competência escolhida (ou na mais recente). */
function ultimos(series: NotasSerieItem[] | null, ate?: string | null): NotasSerieItem[] {
  const todos = [...(series ?? [])].filter(s => !!s.competencia);
  const indice = ate ? todos.findIndex(s => s.competencia === ate) : todos.length - 1;
  const fim = indice >= 0 ? indice + 1 : todos.length;
  return todos.slice(Math.max(0, fim - 12), fim);
}

/** Um gráfico por medida: escalas diferentes nunca dividem o mesmo eixo. */
export function opcoesMini(): ChartOptions {
  const c = base();
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: c.superficie,
        borderColor: c.grid,
        borderWidth: 1,
        titleColor: c.texto,
        bodyColor: c.texto,
        padding: 8
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: c.texto, maxRotation: 0, autoSkip: true, maxTicksLimit: 6, font: { size: 10 } },
        border: { display: false }
      },
      y: {
        grid: { color: c.grid, drawTicks: false },
        ticks: { color: c.texto, maxTicksLimit: 4, font: { size: 10 } },
        border: { display: false },
        beginAtZero: true
      }
    }
  };
}

/** Sparkline dentro do card: sem eixos, sem legenda, sem tooltip. */
export function opcoesSpark(): ChartOptions {
  const reduzirMovimento =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reduzirMovimento ? false : { duration: 850, easing: 'easeOutQuart' },
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
    layout: { padding: { left: 4, right: 4 } },
    scales: { x: { display: false }, y: { display: false, min: -0.05, max: 1.05 } },
    elements: { point: { radius: 0 } }
  };
}

type CampoNotas = 'notas_prestadas' | 'notas_tomadas';
type CampoValor = 'valor_servico' | 'valor_iss';

export function buildNotasChart(
  series: NotasSerieItem[] | null,
  campo: CampoNotas,
  rotulo: string,
  ate?: string | null
): ChartData<'bar'> {
  const c = base();
  const itens = ultimos(series, ate);
  return {
    labels: itens.map(s => formatMesAno(s.competencia ?? '')),
    datasets: [
      {
        label: rotulo,
        data: itens.map(s => s[campo]),
        backgroundColor: campo === 'notas_prestadas' ? c.primaria : c.secundaria,
        borderRadius: 3,
        maxBarThickness: 18
      }
    ]
  };
}

export function buildValorChart(
  series: NotasSerieItem[] | null,
  campo: CampoValor,
  rotulo: string,
  ate?: string | null
): ChartData<'line'> {
  const c = base();
  const itens = ultimos(series, ate);
  return {
    labels: itens.map(s => formatMesAno(s.competencia ?? '')),
    datasets: [
      {
        label: rotulo,
        data: itens.map(s => s[campo]),
        borderColor: campo === 'valor_servico' ? c.primaria : c.secundaria,
        backgroundColor: campo === 'valor_servico' ? c.primaria : c.secundaria,
        tension: 0.3,
        pointRadius: 3
      }
    ]
  };
}

/** ISS ÷ serviços por competência — a alíquota efetiva conta mais que o valor absoluto. */
export function buildIssEfetivoChart(
  series: NotasSerieItem[] | null,
  ate?: string | null
): ChartData<'line'> {
  const c = base();
  const itens = ultimos(series, ate);
  return {
    labels: itens.map(s => formatMesAno(s.competencia ?? '')),
    datasets: [
      {
        label: 'ISS efetivo (%)',
        data: itens.map(s => (s.valor_servico > 0 ? (s.valor_iss / s.valor_servico) * 100 : 0)),
        borderColor: c.secundaria,
        backgroundColor: c.secundaria,
        tension: 0.3,
        pointRadius: 3
      }
    ]
  };
}

/** Linha compacta para o card de KPI. */
export function buildSpark(
  series: NotasSerieItem[] | null,
  campo: 'total_notas' | CampoNotas | CampoValor,
  corLinha: 'primaria' | 'secundaria' | 'terciaria' | 'neutra',
  ate?: string | null
): ChartData<'line'> {
  const c = base();
  const itens = ultimos(series, ate);
  const linha = c[corLinha];
  // Normaliza a forma da série: cada sparkline usa a altura inteira do canvas,
  // sem depender da escala absoluta da medida (os valores ficam no card).
  const valores = itens.map(s => Number(s[campo]) || 0);
  const minimo = Math.min(...valores);
  const maximo = Math.max(...valores);
  const faixa = maximo - minimo;
  const pontos = faixa > 0 ? valores.map(v => (v - minimo) / faixa) : valores.map(() => 0.5);
  return {
    labels: itens.map(s => formatMesAno(s.competencia ?? '')),
    datasets: [
      {
        data: pontos,
        borderColor: comAlfa(linha, 0.55),
        // Área some no rodapé: lê como textura de fundo, não como dado principal.
        backgroundColor: (contexto: ScriptableContext<'line'>) => {
          const { ctx, chartArea } = contexto.chart;
          if (!chartArea) return comAlfa(linha, 0.08);
          const gradiente = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradiente.addColorStop(0, comAlfa(linha, 0.14));
          gradiente.addColorStop(1, comAlfa(linha, 0));
          return gradiente;
        },
        borderWidth: 1.5,
        tension: 0.35,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 0
      }
    ]
  };
}
