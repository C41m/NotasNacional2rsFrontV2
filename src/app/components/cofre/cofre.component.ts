// src/app/components/cofre/cofre.component.ts
//
// Cofre de documentos: mostra o que já foi lido do Drive e permite disparar
// uma sincronização. A leitura do PDF vem do backend (cópia no Postgres).
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { CofreArquivo, CofreStatus } from '../../models/cofre.model';
import { Company } from '../../models/company.model';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';

interface OpcaoStatus {
  label: string;
  value: string | null;
}

@Component({
  selector: 'app-cofre',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    DatePickerModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    ProgressBarModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    TagModule,
    TooltipModule,
    UpdatingStripComponent
  ],
  templateUrl: './cofre.component.html',
  styleUrl: './cofre.component.css'
})
export class CofreComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly status = signal<CofreStatus | null>(null);
  readonly arquivos = signal<CofreArquivo[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(20);
  readonly carregando = signal(true);
  readonly atualizando = computed(() => this.carregando() && this.arquivos().length > 0);
  readonly sincronizando = signal(false);
  readonly filtroStatus = signal<string | null>(null);
  readonly busca = signal('');
  readonly empresas = signal<Company[]>([]);
  readonly empresaId = signal<number | null>(null);
  readonly competenciaFiltro = signal<Date | null>(null);
  readonly erro = signal<string | null>(null);

  readonly opcoesStatus: OpcaoStatus[] = [
    { label: 'No cofre', value: 'classificado' },
    { label: 'Empresa não cadastrada', value: 'empresa_nao_cadastrada' },
    { label: 'Layout não reconhecido', value: 'layout_desconhecido' },
    { label: 'Sem texto (digitalizado)', value: 'sem_texto' },
    { label: 'Protegido por senha', value: 'protegido' },
    { label: 'Ignorado', value: 'ignorado' },
    { label: 'Erro', value: 'erro' },
    { label: 'Pendente', value: 'pendente' }
  ];

  readonly filtrosAtivos = computed(() => {
    const ativos: { label: string; value: string }[] = [];
    if (this.empresaId()) {
      const empresa = this.empresas().find((item) => item.id === this.empresaId());
      ativos.push({ label: 'Empresa', value: empresa?.nome ?? `#${this.empresaId()}` });
    }
    if (this.competenciaFiltro()) {
      ativos.push({ label: 'Competência', value: this.mesAno(this.competenciaFiltro()) });
    }
    if (this.filtroStatus()) {
      const opcao = this.opcoesStatus.find((item) => item.value === this.filtroStatus());
      ativos.push({ label: 'Status', value: opcao?.label ?? this.filtroStatus()! });
    }
    if (this.busca().trim()) {
      ativos.push({ label: 'Busca', value: this.busca().trim() });
    }
    return ativos;
  });

  readonly emAndamento = computed(() => {
    const estado = this.status()?.job?.status;
    return estado === 'queued' || estado === 'running';
  });

  /** Mapeando pastas = indeterminado; lendo PDFs = percentual estável. */
  readonly progresso = computed(() => {
    const job = this.status()?.job;
    if (!job) return 0;
    if (!job.total_pdfs) return 0;
    return Math.min(100, Math.round((job.avaliados / job.total_pdfs) * 100));
  });

  readonly progressoIndeterminado = computed(() => {
    const job = this.status()?.job;
    return !job || job.fase === 'mapeando' || !job.total_pdfs;
  });

  readonly progressoTexto = computed(() => {
    const job = this.status()?.job;
    if (!job) return '';
    if (job.fase === 'mapeando' || !job.total_pdfs) {
      return `Mapeando pastas… ${job.total_pastas} encontrada(s)`;
    }
    return `Lendo ${job.avaliados} de ${job.total_pdfs} PDF(s)`;
  });

  readonly resumo = computed(() => {
    const contagens = this.status()?.resumo ?? {};
    return [
      { chave: 'classificado', rotulo: 'no cofre', quantidade: contagens['classificado'] ?? 0, tom: 'ok' },
      {
        chave: 'empresa_nao_cadastrada',
        rotulo: 'empresa não cadastrada',
        quantidade: contagens['empresa_nao_cadastrada'] ?? 0,
        tom: 'warn'
      },
      {
        chave: 'layout_desconhecido',
        rotulo: 'layout não reconhecido',
        quantidade: contagens['layout_desconhecido'] ?? 0,
        tom: 'warn'
      },
      {
        chave: 'sem_texto',
        rotulo: 'sem texto',
        quantidade: contagens['sem_texto'] ?? 0,
        tom: 'muted'
      },
      {
        chave: 'protegido',
        rotulo: 'protegidos',
        quantidade: contagens['protegido'] ?? 0,
        tom: 'muted'
      }
    ].filter((item) => item.quantidade > 0);
  });

  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.carregarEmpresas();
    this.carregarTudo();
  }

  ngOnDestroy(): void {
    this.pararPolling();
  }

  carregarTudo(): void {
    this.api.getCofreStatus().subscribe({
      next: (estado) => {
        this.status.set(estado);
        if (this.emAndamento()) {
          this.iniciarPolling();
        }
      },
      error: (erro) => this.erro.set(this.mensagem(erro))
    });
    this.carregarArquivos();
  }

  carregarArquivos(mostrarLoading = true): void {
    if (mostrarLoading) this.carregando.set(true);
    this.api
      .listarCofreArquivos({
        status: this.filtroStatus() ?? undefined,
        empresa_id: this.empresaId() ?? undefined,
        periodo: this.mesParaYYYYMM(this.competenciaFiltro()) ?? undefined,
        busca: this.busca().trim() || undefined,
        page: this.page(),
        page_size: this.pageSize()
      })
      .pipe(finalize(() => this.carregando.set(false)))
      .subscribe({
        next: (resposta) => {
          this.arquivos.set(resposta.items);
          this.total.set(resposta.total);
          this.erro.set(null);
        },
        error: (erro) => this.erro.set(this.mensagem(erro))
      });
  }

  carregarEmpresas(): void {
    this.api.listCompanies(1, 1000, '').subscribe({
      next: (lista) => this.empresas.set(lista ?? []),
      error: () => this.empresas.set([])
    });
  }

  sincronizar(): void {
    if (this.sincronizando() || this.emAndamento()) return;

    this.sincronizando.set(true);
    this.api.sincronizarCofre().subscribe({
      next: (job) => {
        this.sincronizando.set(false);
        this.status.update((atual) =>
          atual ? { ...atual, job } : { conectado: true, pasta_raiz: null, job, resumo: {}, total: 0 }
        );
        this.toast.info('Lendo a pasta do Drive. Os arquivos aparecem aqui conforme forem lidos.', 'Sincronização iniciada');
        this.iniciarPolling();
      },
      error: (erro) => {
        this.sincronizando.set(false);
        this.toast.warn(this.mensagem(erro));
      }
    });
  }

  reprocessar(arquivo: CofreArquivo): void {
    this.api.reprocessarCofreArquivo(arquivo.id).subscribe({
      next: () => {
        this.toast.info(
          'O arquivo será relido na próxima sincronização.',
          'Marcado para reprocessar'
        );
        this.carregarArquivos();
      },
      error: (erro) => this.toast.warn(this.mensagem(erro))
    });
  }

  abrirPdf(arquivo: CofreArquivo): void {
    window.open(this.api.urlPdfCofre(arquivo.id), '_blank', 'noopener');
  }

  /** Leva ao cadastro de empresa com CNPJ e razão social já preenchidos. */
  cadastrarEmpresa(arquivo: CofreArquivo): void {
    if (!arquivo.cnpj) return;
    this.router.navigate(['/companies/new'], {
      queryParams: {
        cnpj: arquivo.cnpj,
        nome: arquivo.razao_social || undefined
      }
    });
  }

  aplicar(): void {
    this.page.set(1);
    this.carregarArquivos();
  }

  onPage(evento: { first?: number; rows?: number }): void {
    const tamanho = evento.rows ?? this.pageSize();
    this.pageSize.set(tamanho);
    this.page.set(Math.floor((evento.first ?? 0) / tamanho) + 1);
    this.carregarArquivos();
  }

  limparFiltros(): void {
    this.filtroStatus.set(null);
    this.busca.set('');
    this.empresaId.set(null);
    this.competenciaFiltro.set(null);
    this.page.set(1);
    this.carregarArquivos();
  }

  mesAno(data: Date | null): string {
    if (!data) return '';
    return `${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()}`;
  }

  private mesParaYYYYMM(data: Date | null): string | null {
    if (!data || Number.isNaN(data.getTime())) return null;
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
  }

  rotuloStatus(status: string): string {
    const mapa: Record<string, string> = {
      classificado: 'No cofre',
      empresa_nao_cadastrada: 'Sem empresa',
      layout_desconhecido: 'Não lido',
      sem_texto: 'Sem texto',
      protegido: 'Com senha',
      ignorado: 'Ignorado',
      erro: 'Erro',
      pendente: 'Pendente'
    };
    return mapa[status] ?? status;
  }

  /** Mesma etiqueta retangular usada nas outras tabelas do sistema. */
  classeStatus(status: string): string {
    const mapa: Record<string, string> = {
      classificado: 'status-tag status-conforme',
      empresa_nao_cadastrada: 'status-tag status-atencao',
      layout_desconhecido: 'status-tag status-atencao',
      protegido: 'status-tag status-atencao',
      sem_texto: 'status-tag status-neutro',
      ignorado: 'status-tag status-neutro',
      pendente: 'status-tag status-neutro',
      erro: 'status-tag status-critico'
    };
    return mapa[status] ?? 'status-tag status-neutro';
  }

  formatarCnpj(cnpj: string): string {
    const digitos = cnpj.replace(/\D/g, '');
    if (digitos.length !== 14) return cnpj;
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
  }

  competencia(periodo: string | null): string {
    if (!periodo) return '—';
    const [ano, mes] = periodo.split('-');
    return mes && ano ? `${mes}/${ano}` : periodo;
  }

  tamanho(bytes: number | null): string {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private iniciarPolling(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.api.getCofreStatus().subscribe({
        next: (estado) => {
          this.status.set(estado);
          this.carregarArquivos(false);
          if (!this.emAndamento()) {
            this.pararPolling();
            this.toast.success('Sincronização concluída.', 'Cofre de documentos');
          }
        }
      });
    }, 3000);
  }

  private pararPolling(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private mensagem(erro: unknown): string {
    const detalhe = (erro as { error?: { detail?: string } })?.error?.detail;
    if (typeof detalhe === 'string' && detalhe.trim()) return detalhe;
    return (erro as Error)?.message || 'Não foi possível falar com o servidor.';
  }
}
