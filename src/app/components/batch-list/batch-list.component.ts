// src/app/components/batch-list/batch-list.component.ts
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { interval, Subscription } from 'rxjs';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';
import { formatDateTime } from '../../shared/format';

type BatchState = 'queued' | 'processing' | 'cancelling' | 'cancelled' | 'success' | 'failed';

interface BatchItem {
  batchId: string;
  total: number;
  done: number;
  status: BatchState;
  datainicio: string;
  datafim: string;
  createdAt: string;
  companyCount: number;
  /** Percentual considerando a empresa em andamento (notas_done / notas_total). */
  progressPct: number;
  /** Texto curto do passo atual (ex.: empresa + mensagem). */
  step: string;
}

@Component({
  selector: 'app-batch-list',
  standalone: true,
  imports: [
    RouterLink,
    TableModule,
    ButtonModule,
    TagModule,
    UpdatingStripComponent,
    SkeletonModule,
    TooltipModule
  ],
  templateUrl: './batch-list.component.html'
})
export class BatchListComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly batches = signal<BatchItem[]>([]);
  readonly loading = signal(true);
  readonly atualizando = computed(() => this.loading() && this.batches().length > 0);
  readonly error = signal('');
  readonly cancelingId = signal<string | null>(null);

  private refreshSub: Subscription | null = null;

  readonly processingCount = computed(
    () => this.batches().filter(b => b.status === 'processing').length
  );
  readonly queuedCount = computed(() => this.batches().filter(b => b.status === 'queued').length);
  readonly completedCount = computed(
    () =>
      this.batches().filter(b => b.status !== 'processing' && b.status !== 'queued').length
  );

  ngOnInit(): void {
    this.loadBatches();
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
  }

  loadBatches(silent = false): void {
    if (!silent) this.loading.set(true);
    this.error.set('');

    this.api.listActiveBatches().subscribe({
      next: data => {
        this.batches.set(this.parseBatches(data));
        this.loading.set(false);
        this.syncAutoRefresh();
      },
      error: err => {
        this.error.set(err.message || 'Erro ao carregar downloads.');
        this.loading.set(false);
      }
    });
  }

  /** Converte o dict { batchId: {...} } do backend em lista ordenada. */
  private parseBatches(data: Record<string, Record<string, unknown>> | null): BatchItem[] {
    if (!data) return [];
    return Object.entries(data)
      .map(([batchId, b]) => {
        const total = Number(b['total'] ?? 0);
        const done = Number(b['done'] ?? 0);
        const status = (b['status'] as BatchState) ?? 'queued';
        const companies = (b['companies'] as Record<string, Record<string, unknown>>) ?? {};
        const emCurso =
          Object.values(companies).find(c => c['status'] === 'processing') ??
          Object.values(companies).find(c => c['status'] === 'queued');

        let progressPct = total > 0 ? Math.round((done / total) * 100) : 0;
        let step = '';

        if (status === 'queued') {
          step = 'Na fila para começar';
        } else if (status === 'cancelling') {
          step = 'Cancelando…';
        } else if (status === 'processing') {
          if (total > 0 && done >= total) {
            progressPct = 100;
            step = 'Gerando arquivo ZIP e relatório…';
          } else if (emCurso) {
            const notasTotal = Number(emCurso['notas_total'] ?? 0);
            const notasDone = Number(emCurso['notas_done'] ?? 0);
            const fracao = notasTotal > 0 ? Math.min(notasDone / notasTotal, 1) : 0;
            progressPct = total > 0 ? Math.round(((done + fracao) / total) * 100) : 0;
            const nome = String(emCurso['nome'] ?? '').trim();
            const mensagem = String(emCurso['mensagem'] ?? '').trim();
            step = [nome, mensagem].filter(Boolean).join(' — ') || 'Processando…';
          } else {
            step = 'Processando…';
          }
        }

        return {
          batchId,
          total,
          done,
          status,
          datainicio: String(b['datainicio'] ?? ''),
          datafim: String(b['datafim'] ?? ''),
          createdAt: String(b['created_at'] ?? ''),
          companyCount: Object.keys(companies).length,
          progressPct,
          step
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Só faz polling enquanto houver algo em andamento. */
  private syncAutoRefresh(): void {
    const hasActive = this.batches().some(
      b => b.status === 'processing' || b.status === 'queued' || b.status === 'cancelling'
    );
    if (hasActive) this.startAutoRefresh();
    else this.stopAutoRefresh();
  }

  private startAutoRefresh(): void {
    if (this.refreshSub) return;
    this.refreshSub = interval(3_000).subscribe(() => this.loadBatches(true));
  }

  private stopAutoRefresh(): void {
    this.refreshSub?.unsubscribe();
    this.refreshSub = null;
  }

  // ── Ações ───────────────────────────────────────────────────────
  cancelBatch(batch: BatchItem): void {
    if (this.cancelingId()) return;
    this.cancelingId.set(batch.batchId);
    this.api.cancelBatch(batch.batchId).subscribe({
      next: () => {
        this.cancelingId.set(null);
        this.toast.info(`Download ${batch.batchId.slice(0, 8)} cancelado.`, 'Cancelado');
        this.loadBatches(true);
      },
      error: () => this.cancelingId.set(null)
    });
  }

  openBatch(batchId: string, datainicio?: string, _datafim?: string): void {
    const periodo = datainicio ? `${datainicio.split('/')[2]}-${datainicio.split('/')[1]}` : undefined;
    this.router.navigate(['/download', batchId], { queryParams: { periodo } });
  }

  progressOf(batch: BatchItem): number {
    return batch.progressPct;
  }

  shortId(batchId: string): string {
    return `${batchId.slice(0, 12)}…`;
  }

  // ── Apresentação ────────────────────────────────────────────────
  stateLabel(state: BatchState): string {
    const labels: Record<BatchState, string> = {
      queued: 'Na fila',
      processing: 'Processando',
      cancelling: 'Cancelando',
      cancelled: 'Cancelado',
      success: 'Concluído',
      failed: 'Erro'
    };
    return labels[state] ?? state;
  }

  stateSeverity(state: BatchState): 'success' | 'warn' | 'danger' | 'info' | 'secondary' {
    const map: Record<BatchState, 'success' | 'warn' | 'danger' | 'info' | 'secondary'> = {
      queued: 'secondary',
      processing: 'info',
      cancelling: 'warn',
      cancelled: 'secondary',
      success: 'success',
      failed: 'danger'
    };
    return map[state] ?? 'secondary';
  }

  isActive(batch: BatchItem): boolean {
    return batch.status === 'processing' || batch.status === 'queued';
  }

  readonly formatDateTime = formatDateTime;
}
