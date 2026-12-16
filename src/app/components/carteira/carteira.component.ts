// src/app/components/carteira/carteira.component.ts
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { ApiService } from '../../services/api.service';
import { CarteiraGrupo, CarteiraMes, CarteiraResumo } from '../../models/company.model';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';

interface BarraMes {
  mes: string;
  label: string;
  title: string;
  total: number;
  alturaPct: number;
}

interface BarraGrupo {
  nome: string;
  total: number;
  pct: number;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const NAO_INFORMADO = 'Não informado';

@Component({
  selector: 'app-carteira',
  standalone: true,
  imports: [DecimalPipe, RouterLink, ButtonModule, SkeletonModule, TooltipModule, UpdatingStripComponent],
  templateUrl: './carteira.component.html',
  styleUrl: './carteira.component.css'
})
export class CarteiraComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly resumo = signal<CarteiraResumo | null>(null);
  readonly loading = signal(true);
  readonly erro = signal('');
  readonly atualizando = computed(() => this.loading() && this.resumo() !== null);

  readonly percentualAtivos = computed(() => {
    const r = this.resumo();
    if (!r || r.total === 0) return 0;
    return Math.round((r.ativos / r.total) * 100);
  });

  readonly percentualAtivosLabel = computed(() => {
    const r = this.resumo();
    if (!r || r.total === 0) return '0%';
    if (r.ativos > 0 && this.percentualAtivos() === 0) return '<1%';
    return `${this.percentualAtivos()}%`;
  });

  readonly novosMesAtual = computed(() => this.ultimoTotal(this.resumo()?.novos_por_mes ?? []));
  readonly perdidosMesAtual = computed(() => this.ultimoTotal(this.resumo()?.perdidos_por_mes ?? []));

  readonly barrasNovos = computed(() => this.prepararBarras(this.resumo()?.novos_por_mes ?? []));
  readonly barrasPerdidos = computed(() => this.prepararBarras(this.resumo()?.perdidos_por_mes ?? []));
  readonly totalNovos12m = computed(() =>
    (this.resumo()?.novos_por_mes ?? []).reduce((soma, m) => soma + m.total, 0)
  );
  readonly totalPerdidos12m = computed(() =>
    (this.resumo()?.perdidos_por_mes ?? []).reduce((soma, m) => soma + m.total, 0)
  );

  readonly segmentosBarras = computed(() => this.prepararGrupos(this.resumo()?.por_segmento ?? []));
  readonly regimesBarras = computed(() => this.prepararGrupos(this.resumo()?.por_regime ?? []));
  readonly semSegmento = computed(() => this.totalNaoInformado(this.resumo()?.por_segmento ?? []));
  readonly semRegime = computed(() => this.totalNaoInformado(this.resumo()?.por_regime ?? []));

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading.set(true);
    this.erro.set('');
    this.api.getCarteiraResumo().subscribe({
      next: resumo => {
        this.resumo.set(resumo);
        this.loading.set(false);
      },
      error: err => {
        this.erro.set(err?.message || 'Não foi possível carregar a carteira de clientes.');
        this.loading.set(false);
      }
    });
  }

  private ultimoTotal(lista: CarteiraMes[]): number {
    return lista.length ? lista[lista.length - 1].total : 0;
  }

  private totalNaoInformado(grupos: CarteiraGrupo[]): number {
    return grupos.find(g => g.nome === NAO_INFORMADO)?.total ?? 0;
  }

  private prepararBarras(lista: CarteiraMes[]): BarraMes[] {
    const max = Math.max(1, ...lista.map(m => m.total));
    return lista.map(m => {
      const [ano, mes] = m.mes.split('-').map(Number);
      const label = MESES[(mes || 1) - 1] ?? m.mes;
      return {
        mes: m.mes,
        label,
        title: `${label}/${ano}`,
        total: m.total,
        alturaPct: m.total > 0 ? Math.max(8, Math.round((m.total / max) * 100)) : 0
      };
    });
  }

  private prepararGrupos(grupos: CarteiraGrupo[]): BarraGrupo[] {
    const informados = grupos.filter(g => g.nome !== NAO_INFORMADO);
    const max = Math.max(1, ...informados.map(g => g.total));
    return informados.map(g => ({
      nome: g.nome,
      total: g.total,
      pct: Math.round((g.total / max) * 100)
    }));
  }
}
