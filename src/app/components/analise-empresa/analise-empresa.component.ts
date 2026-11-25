// src/app/components/analise-empresa/analise-empresa.component.ts
import { Component, OnInit, computed, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { DecimalPipe, DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { ChartModule } from 'primeng/chart';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { Company } from '../../models/company.model';
import { NotasAnaliseEmpresa, NotasAnaliseMatrizItem, NotasAnaliseAtividade, NotasSerieItem } from '../../models/nota.model';
import { formatCnpj, formatCompact } from '../../shared/format';

@Component({
  selector: 'app-analise-empresa',
  standalone: true,
  imports: [
    FormsModule,
    DecimalPipe,
    DatePipe,
    RouterLink,
    ButtonModule,
    SelectModule,
    DatePickerModule,
    TagModule,
    SkeletonModule,
    TooltipModule,
    ChartModule
  ],
  templateUrl: './analise-empresa.component.html'
})
export class AnaliseEmpresaComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly empresasOptions = signal<Company[]>([]);
  readonly empresaId = signal<number | null>(null);
  readonly role = signal<string | null>(null);
  readonly competenciaInicial = signal<Date | null>(this.janelaPadraoInicial());
  readonly competenciaFinal = signal<Date | null>(this.janelaPadraoFinal());

  readonly data = signal<NotasAnaliseEmpresa | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly ultimaAtualizacao = signal<Date | null>(null);
  /** true quando o usuário mexeu nos filtros mas ainda não clicou Aplicar. */
  readonly pendingApply = signal(false);

  readonly roleOptions = [
    { label: 'Todas', value: null },
    { label: 'Prestadas', value: 'prestado' },
    { label: 'Tomadas', value: 'tomado' }
  ];

  /** Janela padrão: uma única competência — o mês anterior ao corrente (ex.: estamos em nov/2026 → 10/2026). */
  private janelaPadraoFinal(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() - 1, 1);
  }
  private janelaPadraoInicial(): Date {
    return this.janelaPadraoFinal();
  }


  readonly initialLoading = computed(() => !this.data() && (this.loading() || this.empresaId() !== null));

  readonly formatCnpj = formatCnpj;
  readonly clienteTab = signal<'valor' | 'quantidade'>('valor');
  private classeAbc(acum: number | null | undefined): string {
    if (acum === null || acum === undefined || !Number.isFinite(acum)) return '—';
    return acum <= 80 ? 'A' : acum <= 95 ? 'B' : 'C';
  }
  readonly clientesVisiveis = computed(() => {
    const d = this.data();
    if (!d) return [];
    const porValor = this.clienteTab() === 'valor';
    const base = porValor ? d.clientes : (d.clientes_por_notas ?? []);
    return base.map(c => ({ ...c, classe: this.classeAbc(porValor ? c.pct_acum : (c.pct_notas_acum ?? null)) }));
  });
  /** Janela do card de Evolução, independente dos filtros da página (não refaz a carga da tela). */
  readonly chartPreset = signal<'atual' | 'doze'>('doze');
  /** Série própria do gráfico (últimos 12 meses ancorados na competência final). */
  readonly chartSerie = signal<NotasSerieItem[]>([]);
  private chartSerieFonte(): NotasSerieItem[] {
    // O toggle do gráfico não deve rebaixar/recarregar a tela: usamos a série própria
    // (12 meses completos); se por erro de carga a própria vier vazia, cai para
    // a série da página (janela atual) apenas para não ficar em branco.
    const own = this.chartSerie();
    return own.length ? own : (this.data()?.serie ?? []);
  }
  readonly chartSerieVisivel = computed(() => {
    const fonte = this.chartSerieFonte();
    const fim = this.competenciaFinal();
    if (!fim) return fonte;
    const vazio = (competencia: string): NotasSerieItem => ({
      competencia, total_notas: 0, notas_prestadas: 0, notas_tomadas: 0,
      valor_servico: 0, valor_iss: 0, valor_prestado: 0, valor_tomado: 0
    });
    const fimStr = this.mesParaYYYYMM(fim);
    if (this.chartPreset() === 'atual') {
      return fimStr ? [fonte.find(s => s.competencia === fimStr) ?? vazio(fimStr)] : fonte;
    }
    if (!fimStr) return fonte;
    const encontradas = new Map(fonte.filter(s => s.competencia).map(s => [s.competencia as string, s]));
    const serie: NotasSerieItem[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(fim.getFullYear(), fim.getMonth() - i, 1);
      const comp = this.mesParaYYYYMM(d) ?? '';
      if (comp) serie.push(encontradas.get(comp) ?? vazio(comp));
    }
    return serie;
  });
  /** Busca a série dos últimos 12 meses só para o gráfico (sem tocar na página). */
  private loadChartSerie(): void {
    const empresa = this.empresaId();
    if (!empresa) { this.chartSerie.set([]); return; }
    const fim = this.competenciaFinal() ?? this.janelaPadraoFinal();
    const ini = new Date(fim.getFullYear(), fim.getMonth() - 12, 1);
    this.api.getAnaliseEmpresa({
      empresa_id: empresa,
      role: this.role(),
      competencia_inicio: this.mesParaYYYYMM(ini),
      competencia_fim: this.mesParaYYYYMM(fim)
    }).subscribe({
      next: res => this.chartSerie.set(res?.serie ?? []),
      error: () => { /* mantém o fallback para a série da página */ }
    });
  }

  readonly clientesAcumColuna = computed(() =>
    this.clienteTab() === 'valor' ? '% acum R$' : '% acum notas'
  );
  readonly matrizVisivel = computed(() => {
    const d = this.data();
    if (!d) return { titulo: '', rows: [] as NotasAnaliseMatrizItem[] };
    if (this.role() === null) {
      const rows = [...(d.matriz_prestadas ?? []), ...(d.matriz_tomadas ?? [])]
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 15);
      return { titulo: 'Todos os tipos · Top 15 pares por valor', rows };
    }
    return this.role() === 'tomado'
      ? { titulo: 'Tomadas (fornecedores) · Top 10 pares por valor', rows: d.matriz_tomadas ?? [] }
      : { titulo: 'Prestadas (clientes) · Top 10 pares por valor', rows: d.matriz_prestadas ?? [] };
  });
  readonly matrizTitulo = computed(() =>
    this.role() === 'tomado' ? 'Fornecedor × Atividade' : 'Cliente × Atividade'
  );
  readonly ticketBreakdown = computed(() => {
    const d = this.data();
    if (!d) return '';
    const tp = d.notas_prestadas ? d.valor_prestado / d.notas_prestadas : 0;
    const tt = d.notas_tomadas ? d.valor_tomado / d.notas_tomadas : 0;
    const fmt = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return `Prestadas ${fmt(tp)} · Tomadas ${fmt(tt)}`;
  });

  /** Mix agrupado por tipo (Prestadas/Tomadas): top 5 por R$ + "Outras" com subtotais. */
  readonly mixAgrupado = computed(() => {
    const d = this.data();
    const build = (role: 'prestado' | 'tomado') => {
      const vazio = { count: 0, value: 0, notas: 0, top: [] as NotasAnaliseAtividade[], restLen: 0, restNotas: 0, restValor: 0, restPct: 0 };
      if (!d) return vazio;
      const rows = (d.mix ?? [])
        .filter(m => m.papel === role)
        .slice()
        .sort((a, b) => (role === 'prestado' ? b.valor_prestado - a.valor_prestado : b.valor_tomado - a.valor_tomado));
      const value = rows.reduce((acc, r) => acc + (role === 'prestado' ? r.valor_prestado : r.valor_tomado), 0);
      const notas = rows.reduce((acc, r) => acc + (role === 'prestado' ? r.notas_prestadas : r.notas_tomadas), 0);
      const top = rows.slice(0, 5);
      const rest = rows.slice(5);
      const restValor = rest.reduce((acc, r) => acc + (role === 'prestado' ? r.valor_prestado : r.valor_tomado), 0);
      const restNotas = rest.reduce((acc, r) => acc + (role === 'prestado' ? r.notas_prestadas : r.notas_tomadas), 0);
      return { count: rows.length, value, notas, top, restLen: rest.length, restNotas, restValor, restPct: value > 0 ? (restValor / value) * 100 : 0 };
    };
    return { prestadas: build('prestado'), tomadas: build('tomado') };
  });

  /** Formata número já em pontos percentuais (4.7 → "4,7%") com vírgula pt-BR. */
  fmtPctPontos(v: number | null | undefined, digits = 1): string {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    return `${v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
  }

  readonly variacaoPrestado = computed(() => this.variacaoFinita(this.data()?.var_prestado_anterior));
  readonly variacaoTomado = computed(() => this.variacaoFinita(this.data()?.var_tomado_anterior));
  private variacaoFinita(v: number | null | undefined): number | null {
    return v != null && Number.isFinite(v) ? v : null;
  }
  /** Formata razão de variação (0.125 → "+12,5%") com vírgula pt-BR. */
  fmtVariacao(v: number | null | undefined): string {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    return `${v >= 0 ? '+' : ''}${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  variacaoIconClass(v: number | null | undefined): string {
    if (v === null || v === undefined || !Number.isFinite(v)) return 'pi pi-minus text-muted';
    return v >= 0 ? 'pi pi-arrow-up text-success' : 'pi pi-arrow-down text-danger';
  }
  variacaoClass(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return 'text-muted';
    return value >= 0 ? 'text-success' : 'text-danger';
  }

  /** Evolução (barras agrupadas): R$ prestado × R$ tomado por competência. */
  readonly evolucaoChart = computed<ChartData<'bar'>>(() => {
    const serie = this.chartSerieVisivel();
    return {
      labels: serie.map(s => {
        const [ano, mes] = (s.competencia ?? '').split('-');
        return ano && mes ? `${mes}/${ano}` : (s.competencia ?? '');
      }),
      datasets: [
        {
          label: 'Prestados',
          data: serie.map(s => s.valor_prestado),
          backgroundColor: 'rgba(45, 212, 191, 0.82)',
          borderColor: '#2dd4bf',
          borderWidth: 1,
          borderRadius: 3,
          maxBarThickness: 22
        },
        {
          label: 'Tomados',
          data: serie.map(s => s.valor_tomado),
          backgroundColor: 'rgba(56, 189, 248, 0.82)',
          borderColor: '#38bdf8',
          borderWidth: 1,
          borderRadius: 3,
          maxBarThickness: 22
        }
      ]
    };
  });

  private readonly moeda = (v: number) =>
    `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  readonly evolucaoOptions: ChartOptions<'bar'> = {
    maintainAspectRatio: false,
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: '#d4d4d8', usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16, font: { size: 11 } }
      },
      tooltip: {
        backgroundColor: '#18181b',
        borderColor: '#27272a',
        borderWidth: 1,
        titleColor: '#e4e4e7',
        bodyColor: '#d4d4d8',
        padding: 12,
        cornerRadius: 4,
        boxPadding: 6,
        usePointStyle: true,
        callbacks: {
          label: item => ` ${item.dataset.label}: ${this.moeda(Number(item.parsed.y))}`
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.06)', drawTicks: false },
        ticks: { color: '#a3a3a3', maxRotation: 45, minRotation: 45, autoSkip: false, font: { size: 10 } },
        border: { display: false }
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.06)', drawTicks: false },
        ticks: { color: '#a3a3a3', callback: (v: string | number) => formatCompact(Number(v)) },
        border: { display: false },
        beginAtZero: true
      }
    }
  };

  readonly clientesTitulo = computed(() => {
    if (this.role() === 'tomado') return 'Principais fornecedores';
    if (this.role() === 'prestado') return 'Principais clientes';
    return 'Principais contrapartes';
  });
  readonly subtitleEmpresa = computed(() => {
    const d = this.data();
    if (!d) return 'Estudo consolidado de notas por empresa';
    return `${d.empresa_nome} · CNPJ ${d.empresa_cnpj ? this.formatCnpj(d.empresa_cnpj) : '—'}`;
  });

  // Hydrate from URL: empresa_id, role, competencia_inicio, competencia_fim. Companies inválidas são ignoradas.
  private hydrateFromQueryParams(): void {
    const qp = this.route.snapshot.queryParamMap;
    const empresa = Number(qp.get('empresa_id'));
    if (Number.isFinite(empresa) && empresa > 0) this.empresaId.set(empresa);
    const role = qp.get('role');
    if (role === 'prestado' || role === 'tomado') this.role.set(role);
    const parseCompetencia = (key: string): Date | null => {
      const raw = qp.get(key);
      if (!raw) return null;
      const [ano, mes] = raw.split('-').map(Number);
      return Number.isFinite(ano) && Number.isFinite(mes) && mes >= 1 && mes <= 12 ? new Date(ano, mes - 1, 1) : null;
    };
    const ini = parseCompetencia('competencia_inicio');
    if (ini) this.competenciaInicial.set(ini);
    const fim = parseCompetencia('competencia_fim');
    if (fim) this.competenciaFinal.set(fim);
  }

  // Sync filters into URL on every change (replaceUrl to keep history light). Removes keys explicitly set to null.
  private syncQueryParams(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      replaceUrl: true,
      queryParams: {
        empresa_id: this.empresaId(),
        role: this.role(),
        competencia_inicio: this.mesParaYYYYMM(this.competenciaInicial()),
        competencia_fim: this.mesParaYYYYMM(this.competenciaFinal())
      }
    });
  }

  /** true quando inicial/final estão preenchidas e inicial > final (Aplicar desabilitado + aviso inline). */
  readonly janelaInvalida = computed(() => {
    const i = this.competenciaInicial();
    const f = this.competenciaFinal();
    return !!i && !!f && i > f;
  });

  // Janela inicial <= final; bloqueia load. O aviso ao usuário é o janelaInvalida() no template.
  private validarJanela(): boolean {
    const ini = this.competenciaInicial();
    const fim = this.competenciaFinal();
    return !(ini && fim && ini > fim);
  }

  readonly retidoCpIrrf = computed(() => {
    const d = this.data();
    return d ? (d.valor_retido_cp ?? 0) + (d.valor_retido_irrf ?? 0) : 0;
  });
  readonly pctRetido = computed(() => this.data()?.pct_retido_cp_irrf ?? null);

  ngOnInit(): void {
    this.hydrateFromQueryParams();
    // Empresa informada na URL (deep link): carrega a análise imediatamente,
    // em paralelo com a lista de empresas. O ranking abaixo só existe para
    // escolher a empresa padrão quando a URL não traz `empresa_id`.
    const empresaDaUrl = !!this.empresaId();
    this.api.listCompanies(1, 1000, '').subscribe({
      next: list => {
        this.empresasOptions.set(list ?? []);
        if (empresaDaUrl) return;
        // Padrão de abertura: 2RS SOLUCOES (a própria empresa); se não existir,
        // cai para a empresa de maior faturamento como antes.
        const preferida = (list ?? []).find(c => (c.nome ?? '').toUpperCase().includes('2RS SOLUCOES'));
        if (preferida && !this.empresaId()) {
          this.empresaId.set(preferida.id);
          this.load();
          return;
        }
        this.api.getNotasEmpresas({}, 1).subscribe({
          next: top => {
            const rankingId = top?.[0]?.empresa_id;
            const rankingValida = rankingId != null && (list ?? []).some(c => c.id === rankingId);
            if (!this.empresaId()) {
              if (rankingValida && rankingId != null) this.empresaId.set(rankingId);
              else if (list?.length) this.empresaId.set(list[0].id);
            }
            this.load();
          },
          error: () => {
            if (!this.empresaId() && list?.length) this.empresaId.set(list[0].id);
            this.load();
          }
        });
      },
      error: () => {
        if (empresaDaUrl) return;
        this.toast.error('Não foi possível carregar a lista de empresas.', 'Erro');
        this.load();
      }
    });

    if (empresaDaUrl) this.load();
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    const t = event.target as HTMLElement | null;
    const tag = t?.tagName?.toLowerCase();
    const roleAttr = t?.getAttribute?.('role') ?? '';
    const ed = tag === 'input' || tag === 'textarea' || tag === 'select' || t?.isContentEditable;
    // PrimeNG p-select/p-datepicker renderizam comb-box como <div role="combobox">: tratamos como campo editável.
    const inControl = ed || ['combobox', 'listbox', 'option'].includes(roleAttr);

    if (event.key === '/' && !inControl) {
      event.preventDefault();
      document.querySelector('#ana-empresa')?.querySelector('input')?.focus();
      return;
    }
    if (event.key === 'r' && !inControl && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      this.applyFilters();
    }
  }

  load(): void {
    if (!this.empresaId()) {
      this.data.set(null);
      this.loading.set(false);
      return;
    }
    if (!this.validarJanela()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api.getAnaliseEmpresa({
      empresa_id: this.empresaId()!,
      role: this.role(),
      competencia_inicio: this.mesParaYYYYMM(this.competenciaInicial()),
      competencia_fim: this.mesParaYYYYMM(this.competenciaFinal())
    }).subscribe({
      next: res => {
        this.data.set(res);
        this.ultimaAtualizacao.set(new Date());
        this.loading.set(false);
        this.loadChartSerie();
      },
      error: err => {
        // Mantém os dados atuais (se houver) e mostra banner inline; só some se trocar de empresa
        this.error.set(err?.message || 'Erro ao carregar a análise.');
        this.loading.set(false);
      }
    });
  }

  private mesParaYYYYMM(date: Date | null): string | null {
    if (!date) return null;
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  onEmpresaChange(value: number | null): void {
    this.empresaId.set(value);
    this.pendingApply.set(true);
    this.syncQueryParams();
  }

  onRoleChange(value: string | null): void {
    this.role.set(value);
    this.pendingApply.set(true);
    this.syncQueryParams();
  }

  onCompetenciaInicialChange(date: Date | null): void {
    this.competenciaInicial.set(date);
    this.pendingApply.set(true);
    this.syncQueryParams();
  }

  onCompetenciaFinalChange(date: Date | null): void {
    this.competenciaFinal.set(date);
    this.pendingApply.set(true);
    this.syncQueryParams();
  }

  /** Aplica os filtros visíveis: só carrega quando a janela é válida. */
  applyFilters(): void {
    if (this.janelaInvalida()) return;
    this.pendingApply.set(false);
    this.load();
  }

  clearFilters(): void {
    this.role.set(null);
    this.competenciaInicial.set(null);
    this.competenciaFinal.set(null);
    this.pendingApply.set(false);
    this.load();
    this.syncQueryParams();
  }

}
