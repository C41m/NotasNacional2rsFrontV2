import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ChartModule } from 'primeng/chart';
import type { ChartData } from 'chart.js';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { PainelService } from '../../services/painel.service';
import { TicketService } from '../../services/ticket.service';
import { UiService } from '../../services/ui.service';
import { PainelResumo } from '../../models/painel.model';
import { NotaResumo, NotasSerieItem } from '../../models/nota.model';
import {
  DocumentoFiscalResumo, TIPO_DOCUMENTO_LABELS, TipoDocumento
} from '../../models/documento-fiscal.model';
import {
  formatCnpj, formatCurrency, formatCurrencyCompact, formatMesAno, formatNumero, formatPercent
} from '../../shared/format';
import {
  buildIssEfetivoChart,
  buildNotasChart,
  buildSpark,
  buildValorChart,
  opcoesMini,
  opcoesSpark
} from './painel.charts';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';

@Component({
  selector: 'app-painel-empresa',
  standalone: true,
  imports: [
    FormsModule,
    BadgeModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    TagModule,
    ChartModule,
    UpdatingStripComponent
  ],
  templateUrl: './painel-empresa.component.html',
  styleUrl: './painel-empresa.component.css'
})
export class PainelEmpresaComponent implements OnInit {
  private readonly painel = inject(PainelService);
  private readonly tickets = inject(TicketService);
  private readonly router = inject(Router);
  private readonly ui = inject(UiService);

  readonly auth = inject(AuthService);
  readonly loading = signal(true);
  readonly atualizando = computed(() => this.loading() && this.resumo() !== null);
  /** Falha isolada por bloco: um erro não apaga o painel inteiro. */
  readonly erros = signal<Record<string, boolean>>({});
  readonly resumo = signal<PainelResumo | null>(null);
  readonly notas = signal<NotaResumo[]>([]);
  readonly notasTotal = signal(0);
  readonly notasFirst = signal(0);
  readonly notasRows = signal(10);
  readonly notasSortField = signal('competencia');
  readonly notasSortOrder = signal(-1);
  readonly notasLoading = signal(true);
  readonly atualizandoNotas = computed(
    () => this.notasLoading() && this.notas().length > 0
  );
  readonly notasErro = signal(false);
  readonly busca = signal('');
  /** Competência global: comanda indicadores, gráficos e tabela. */
  readonly competencia = signal<string | null>(null);
  readonly tipoNota = signal<string | null>(null);
  readonly situacao = signal<string | null>(null);
  readonly tipoNotaOptions = [
    { label: 'Todas', value: null },
    { label: 'Prestadas', value: 'prestado' },
    { label: 'Tomadas', value: 'tomado' }
  ];
  readonly situacaoOptions = [
    { label: 'Todas', value: null },
    { label: 'Normal', value: 'normal' },
    { label: 'Cancelada', value: 'cancelada' },
    { label: 'Substituída', value: 'substituida' }
  ];
  readonly baixandoNotaId = signal<number | null>(null);
  readonly documentos = signal<DocumentoFiscalResumo[]>([]);
  readonly documentosTotal = signal(0);
  readonly atualizadoEm = signal<Date | null>(null);
  readonly naoLidas = this.tickets.naoLidas;

  private readonly seriesParaGrafico = signal<NotasSerieItem[] | null>(null);

  readonly opcoes = signal(opcoesMini());
  readonly opcoesSpark = signal(opcoesSpark());
  readonly prestadasChart = signal<ChartData<'bar'> | null>(null);
  readonly tomadasChart = signal<ChartData<'bar'> | null>(null);
  readonly servicosChart = signal<ChartData<'line'> | null>(null);
  readonly issEfetivoChart = signal<ChartData<'line'> | null>(null);
  readonly sparkNotas = signal<ChartData<'line'> | null>(null);
  readonly sparkServicos = signal<ChartData<'line'> | null>(null);
  readonly sparkIss = signal<ChartData<'line'> | null>(null);
  readonly sparkAcumuladas = signal<ChartData<'line'> | null>(null);

  constructor() {
    // Os gráficos usam cores resolvidas dos tokens; refazê-los no troca de tema
    // e quando a competência global muda.
    effect(() => {
      this.ui.darkMode();
      const series = this.seriesParaGrafico();
      const ate = this.competencia();
      if (!series) return;
      this.prestadasChart.set(buildNotasChart(series, 'notas_prestadas', 'Prestadas', ate));
      this.tomadasChart.set(buildNotasChart(series, 'notas_tomadas', 'Tomadas', ate));
      this.servicosChart.set(buildValorChart(series, 'valor_servico', 'Valor dos serviços', ate));
      this.issEfetivoChart.set(buildIssEfetivoChart(series, ate));
      this.sparkNotas.set(buildSpark(series, 'total_notas', 'primaria', ate));
      this.sparkServicos.set(buildSpark(series, 'valor_servico', 'terciaria', ate));
      this.sparkIss.set(buildSpark(series, 'valor_iss', 'secundaria', ate));
      this.sparkAcumuladas.set(buildSpark(series, 'total_notas', 'neutra', ate));
      this.opcoes.set(opcoesMini());
      this.opcoesSpark.set(opcoesSpark());
    });
  }

  /** Meses disponíveis, do mais recente para o mais antigo. */
  readonly competenciaOptions = computed(() => {
    const meses = [...(this.seriesParaGrafico() ?? [])]
      .filter(s => !!s.competencia)
      .reverse();
    return [
      { label: 'Todas as competências', value: null as string | null },
      ...meses.map(s => ({ label: formatMesAno(s.competencia), value: s.competencia as string | null }))
    ];
  });

  private readonly indiceReferencia = computed(() => {
    const series = this.seriesParaGrafico() ?? [];
    const alvo = this.competencia();
    if (!alvo) return series.length - 1;
    return series.findIndex(s => s.competencia === alvo);
  });

  private readonly serieAtual = computed(() => {
    const series = this.seriesParaGrafico() ?? [];
    const indice = this.indiceReferencia();
    return indice >= 0 && series.length ? series[indice] : null;
  });

  private readonly serieAnterior = computed(() => {
    const series = this.seriesParaGrafico() ?? [];
    const indice = this.indiceReferencia();
    return indice > 0 ? series[indice - 1] : null;
  });

  private variacao(atual: number, anterior: number | null): number | null {
    if (anterior === null || anterior === 0) return null;
    return ((atual - anterior) / Math.abs(anterior)) * 100;
  }

  /** KPIs do mês corrente: valor, variação e contexto — não totais solitários. */
  readonly kpis = computed(() => {
    const atual = this.serieAtual();
    if (!atual) return null;
    const anterior = this.serieAnterior();
    const aliquota = atual.valor_servico > 0 ? (atual.valor_iss / atual.valor_servico) * 100 : 0;
    const aliquotaAnterior =
      anterior && anterior.valor_servico > 0
        ? (anterior.valor_iss / anterior.valor_servico) * 100
        : null;
    return {
      competencia: formatMesAno(atual.competencia ?? ''),
      notas: atual.total_notas,
      deltaNotas: this.variacao(atual.total_notas, anterior?.total_notas ?? null),
      prestadas: atual.notas_prestadas,
      tomadas: atual.notas_tomadas,
      servicos: atual.valor_servico,
      deltaServicos: this.variacao(atual.valor_servico, anterior?.valor_servico ?? null),
      iss: atual.valor_iss,
      aliquota,
      deltaAliquota: aliquotaAnterior === null ? null : aliquota - aliquotaAnterior
    };
  });

  readonly documentosOutros = computed(() =>
    this.documentos().filter(d => d.tipo_documento !== 'nfse')
  );

  readonly formatCnpj = formatCnpj;
  readonly formatNumero = formatNumero;
  readonly formatCurrency = formatCurrency;
  readonly formatCurrencyCompact = formatCurrencyCompact;
  readonly formatPercent = formatPercent;
  readonly formatMesAno = formatMesAno;

  ngOnInit(): void {
    this.carregar();
    this.carregarNotas();
  }

  carregar(): void {
    this.loading.set(true);
    this.erros.set({});
    forkJoin({
      resumo: this.painel.resumo().pipe(catchError(() => of(null))),
      documentos: this.painel.documentos(1, 10).pipe(catchError(() => of(null))),
      series: this.painel.series().pipe(catchError(() => of(null)))
    })
      .pipe(finalize(() => {
        this.loading.set(false);
        this.atualizadoEm.set(new Date());
      }))
      .subscribe(({ resumo, documentos, series }) => {
        const erros: Record<string, boolean> = {};
        if (resumo) this.resumo.set(resumo);
        else erros['resumo'] = true;
        if (documentos) {
          this.documentos.set(documentos.items);
          this.documentosTotal.set(documentos.total);
        } else erros['documentos'] = true;
        if (series) this.seriesParaGrafico.set(series);
        else erros['series'] = true;
        this.erros.set(erros);
        this.tickets.atualizarContadorNaoLidas();
      });
  }

  /** Lista de notas com filtros e paginação no servidor, igual às demais tabelas. */
  carregarNotas(): void {
    this.notasLoading.set(true);
    this.notasErro.set(false);
    const page = Math.floor(this.notasFirst() / this.notasRows()) + 1;
    this.painel
      .notas({
        competencia: this.competencia() ?? undefined,
        role: this.tipoNota() ?? undefined,
        situacao: this.situacao() ?? undefined,
        busca: this.busca() || undefined,
        page,
        pageSize: this.notasRows(),
        ordenarPor: PainelEmpresaComponent.ORDENACAO_API[this.notasSortField()] ?? 'competencia',
        direcao: this.notasSortOrder() === 1 ? 'asc' : 'desc'
      })
      .pipe(finalize(() => this.notasLoading.set(false)))
      .subscribe({
        next: resposta => {
          this.notas.set(resposta.items);
          this.notasTotal.set(resposta.total);
        },
        error: () => this.notasErro.set(true)
      });
  }

  private static readonly ORDENACAO_API: Record<string, string> = {
    competencia: 'competencia',
    numero_nfse: 'numero',
    razao_social_tomador: 'contraparte',
    descricao_servico: 'servico',
    situacao: 'situacao',
    valor_servico: 'valor'
  };

  onLazyLoadNotas(evento: { first?: number | null; rows?: number | null; sortField?: string | string[] | null; sortOrder?: number | null }): void {
    // Ignora os eventos automáticos do PrimeNG durante a carga inicial.
    if (this.notasLoading()) return;
    const first = evento.first ?? 0;
    const rows = evento.rows ?? 10;
    const sortField = typeof evento.sortField === 'string' ? evento.sortField : this.notasSortField();
    const sortOrder = evento.sortOrder ?? this.notasSortOrder();
    const changed =
      first !== this.notasFirst() ||
      rows !== this.notasRows() ||
      sortField !== this.notasSortField() ||
      sortOrder !== this.notasSortOrder();
    if (!changed) return;
    if (sortField !== this.notasSortField() || sortOrder !== this.notasSortOrder()) {
      this.notasFirst.set(0);
    } else {
      this.notasFirst.set(first);
    }
    this.notasRows.set(rows);
    this.notasSortField.set(sortField);
    this.notasSortOrder.set(sortOrder);
    this.carregarNotas();
  }

  aplicarFiltrosNotas(): void {
    this.notasFirst.set(0);
    this.carregarNotas();
  }

  limparFiltrosNotas(): void {
    this.busca.set('');
    this.competencia.set(null);
    this.tipoNota.set(null);
    this.situacao.set(null);
    this.notasFirst.set(0);
    this.carregarNotas();
  }

  /** Competência global: indicadores, gráficos e tabela mudam juntos. */
  selecionarCompetencia(valor: string | null): void {
    this.competencia.set(valor);
    this.notasFirst.set(0);
    this.carregarNotas();
  }

  /** Escopo visível da tabela: sem filtro, deixa claro que são todas as competências. */
  competenciaFiltroLabel(): string {
    const filtro = this.competencia();
    return filtro ? `Competência ${formatMesAno(filtro)}` : 'Todas as competências';
  }

  /** A janela dos gráficos termina na competência escolhida, não necessariamente hoje. */
  periodoGraficoLabel(): string {
    const filtro = this.competencia();
    return filtro ? `12 meses até ${formatMesAno(filtro)}` : 'Últimos 12 meses';
  }

  competenciaHint(): string {
    return this.competencia()
      ? 'Indicadores, gráficos e notas desta competência.'
      : 'Indicadores do mês mais recente · tabela com todo o histórico.';
  }

  /** Download do DANFSe da nota; o backend garante que ela é da empresa logada. */
  baixarNota(nota: NotaResumo): void {
    if (this.baixandoNotaId() !== null) return;
    this.baixandoNotaId.set(nota.id);
    this.painel
      .downloadNotaDanfse(nota.id)
      .pipe(finalize(() => this.baixandoNotaId.set(null)))
      .subscribe(blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `DANFSe_${nota.chave_acesso || nota.numero_nfse || nota.id}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      });
  }

  abrirSolicitacoes(): void {
    this.router.navigate(['/solicitacoes']);
  }

  tipoLabel(tipo: string): string {
    return TIPO_DOCUMENTO_LABELS[tipo as TipoDocumento] ?? tipo;
  }

  /** Na nota prestada a contraparte é o tomador; na tomada, o prestador. */
  contraparteNome(nota: NotaResumo): string {
    const nome =
      nota.role === 'tomado' ? nota.razao_social_prestador : nota.razao_social_tomador;
    return nome?.trim() || '—';
  }

  contraparteDocumento(nota: NotaResumo): string {
    const cnpj = nota.role === 'tomado' ? nota.cnpj_prestador : nota.cnpj_tomador;
    return this.formatCnpj(cnpj);
  }

  tipoNotaLabel(nota: NotaResumo): string {
    return nota.role === 'tomado' ? 'Tomada' : 'Prestada';
  }

  situacaoLabel(nota: NotaResumo): string {
    const mapa: Record<string, string> = {
      normal: 'Normal',
      cancelada: 'Cancelada',
      substituida: 'Substituída'
    };
    return mapa[nota.situacao ?? ''] ?? nota.situacao ?? '—';
  }

  situacaoClass(nota: NotaResumo): string {
    if (nota.situacao === 'cancelada') return 'status-tag status-critico';
    if (nota.situacao === 'substituida') return 'status-tag status-atencao';
    return 'status-tag status-conforme';
  }

  /** Texto com sinal explícito — a cor nunca é o único indicador. */
  rotuloDelta(valor: number | null, casas = 1, sufixo = '%'): string {
    if (valor === null || Number.isNaN(valor)) return 'sem comparação';
    const sinal = valor > 0 ? '+' : valor < 0 ? '−' : '';
    return `${sinal}${Math.abs(valor).toLocaleString('pt-BR', {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas
    })}${sufixo}`;
  }

  classeDelta(valor: number | null): string {
    if (valor === null || Math.abs(valor) < 0.0005) return 'kpi-delta-neutro';
    return valor > 0 ? 'kpi-delta-positivo' : 'kpi-delta-negativo';
  }

  iconeDelta(valor: number | null): string {
    if (valor === null || Math.abs(valor) < 0.0005) return 'pi-minus';
    return valor > 0 ? 'pi-arrow-up' : 'pi-arrow-down';
  }
}
