import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs/operators';
import { ConfirmationService } from 'primeng/api';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { TicketService } from '../../services/ticket.service';
import {
  SolicitacaoDetalhe,
  SolicitacaoEmissao,
  TicketStatus,
  TICKET_STATUS_LABELS
} from '../../models/ticket.model';
import {
  formatCep,
  formatCurrency,
  formatDateTime,
  formatDocumento,
  formatPeriodo
} from '../../shared/format';

@Component({
  selector: 'app-solicitacao-detalhe',
  standalone: true,
  imports: [FormsModule, ButtonModule, MessageModule, SkeletonModule, TagModule],
  templateUrl: './solicitacao-detalhe.component.html',
  styleUrl: './solicitacao-detalhe.component.css'
})
export class SolicitacaoDetalheComponent implements OnInit {
  private readonly tickets = inject(TicketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmationService);

  readonly auth = inject(AuthService);
  readonly loading = signal(true);
  readonly detalhe = signal<SolicitacaoDetalhe | null>(null);
  readonly corpo = signal('');
  readonly limiteCorpo = 2000;
  readonly enviando = signal(false);
  readonly alterandoStatus = signal<TicketStatus | null>(null);
  readonly arquivos = signal<File[]>([]);
  private readonly arquivoInput = viewChild<ElementRef<HTMLInputElement>>('arquivoInput');

  readonly statusLabels = TICKET_STATUS_LABELS;
  readonly formatDateTime = formatDateTime;
  readonly formatCurrency = formatCurrency;
  readonly formatPeriodo = formatPeriodo;
  readonly formatDocumento = formatDocumento;
  readonly formatCep = formatCep;

  readonly ehEmissao = computed(() => this.detalhe()?.tipo === 'emissao_nfse');
  readonly notaEntregue = computed(() => !!this.detalhe()?.nota_entregue);
  /** PDF/XML anexado agora — é o que conta como nota para a entrega. */
  readonly temNotaAnexada = computed(() =>
    this.arquivos().some(arquivo =>
      ['application/pdf', 'application/xml', 'text/xml'].includes(arquivo.type)
    )
  );
  readonly podeEntregarNota = computed(
    () => this.temNotaAnexada() && !this.enviando() && this.alterandoStatus() === null
  );
  /** Emissão sem nota só encerra pela resposta com anexo ("Responder e encerrar"). */
  readonly podeEncerrarDireto = computed(
    () => !this.ehEmissao() || this.notaEntregue()
  );

  tamanhoArquivo(bytes: number | null | undefined): string {
    if (bytes == null || Number.isNaN(bytes)) return '';
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      })} MB`;
    }
    if (bytes >= 1024) {
      return `${Math.round(bytes / 1024).toLocaleString('pt-BR')} KB`;
    }
    return `${bytes} bytes`;
  }

  // Interno responde após assumir; a empresa só depois de receber uma resposta.
  readonly podeResponder = computed(() => {
    const status = this.detalhe()?.status;
    if (this.auth.currentUser()?.role === 'empresa') return status === 'respondida';
    return status === 'em_atendimento' || status === 'respondida';
  });

  // A equipe interna pode responder e encerrar em um único envio.
  readonly ehInterno = computed(() => {
    const role = this.auth.currentUser()?.role;
    return role === 'admin' || role === 'funcionario';
  });

  private readonly publicId = this.route.snapshot.paramMap.get('publicId') ?? '';

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.tickets.detalhe(this.publicId).subscribe({
      next: item => {
        this.detalhe.set(item);
        this.loading.set(false);
        // O GET marcou viewed_at para este perfil; atualiza o badge da sidebar.
        this.tickets.atualizarContadorNaoLidas();
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Não foi possível carregar a solicitação.', 'Solicitação');
      }
    });
  }

  abrirArquivos(): void {
    this.arquivoInput()?.nativeElement.click();
  }

  onArquivos(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.arquivos.set(Array.from(input.files ?? []));
  }

  removerArquivo(indice: number): void {
    this.arquivos.update(lista => lista.filter((_, i) => i !== indice));
    const input = this.arquivoInput()?.nativeElement;
    if (input) input.value = '';
  }

  enderecoCompleto(emissao: SolicitacaoEmissao): string {
    const linha = [emissao.logradouro, emissao.numero, emissao.complemento]
      .filter(Boolean)
      .join(', ');
    return `${linha} — ${emissao.bairro}, ${emissao.municipio}/${emissao.uf} — CEP ${formatCep(emissao.cep)}`;
  }

  issLabel(emissao: SolicitacaoEmissao): string {
    if (emissao.iss_retido === null) return 'Definir na emissão';
    return emissao.iss_retido ? 'Retido pelo tomador' : 'Não retido';
  }

  enviar(encerrar = false, entregaNota = false): void {
    const texto = this.corpo().trim();
    const podeSemTexto =
      this.ehEmissao() && this.ehInterno() && (entregaNota || encerrar);
    if ((!texto && !podeSemTexto) || this.enviando()) return;

    this.enviando.set(true);
    this.tickets
      .enviarMensagem(this.publicId, texto, this.arquivos(), encerrar, entregaNota)
      .subscribe({
        next: item => {
          this.detalhe.set(item);
          this.corpo.set('');
          this.arquivos.set([]);
          const input = this.arquivoInput()?.nativeElement;
          if (input) input.value = '';
          this.enviando.set(false);
          this.toast.success(
            encerrar
              ? 'Resposta enviada e solicitação encerrada.'
              : entregaNota
                ? 'Nota fiscal enviada.'
                : 'Mensagem enviada.',
            'Solicitação'
          );
        },
        error: () => {
          this.enviando.set(false);
          this.toast.error('Não foi possível enviar a mensagem.', 'Solicitação');
        }
      });
  }

  enviarNota(): void {
    if (!this.podeEntregarNota()) return;
    this.enviar(false, true);
  }

  /** Encerrar é terminal: pede confirmação antes de mudar o status. */
  confirmarStatus(status: TicketStatus): void {
    if (status !== 'encerrada') {
      this.alterarStatus(status);
      return;
    }
    if (this.alterandoStatus() || this.enviando()) return;
    this.confirm.confirm({
      header: 'Encerrar solicitação',
      message:
        'Encerrar esta solicitação? Depois de encerrada, a empresa não poderá responder nem reabrir.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Encerrar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.alterarStatus('encerrada')
    });
  }

  confirmarEnviarEEncerrar(): void {
    const podeSemTexto =
      this.ehEmissao() && (this.temNotaAnexada() || this.notaEntregue());
    if ((!this.corpo().trim() && !podeSemTexto) || this.enviando() || this.alterandoStatus()) return;
    const avisoNota =
      this.ehEmissao() && !this.temNotaAnexada() && !this.notaEntregue()
        ? ' Anexe a nota fiscal (PDF/XML) para encerrar uma emissão ainda sem nota.'
        : '';
    this.confirm.confirm({
      header: 'Enviar e encerrar',
      message:
        `Enviar esta resposta e encerrar a solicitação? A empresa não poderá responder nem reabrir depois.${avisoNota}`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Enviar e encerrar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.enviar(true)
    });
  }

  alterarStatus(status: TicketStatus): void {
    if (this.alterandoStatus() || this.enviando()) return;
    this.alterandoStatus.set(status);
    this.tickets
      .alterarStatus(this.publicId, status)
      .pipe(finalize(() => this.alterandoStatus.set(null)))
      .subscribe({
        next: item => {
          this.detalhe.set(item);
          this.toast.success(`Status alterado para ${this.statusLabels[status]}.`, 'Solicitação');
        },
        error: () => this.toast.error('Não foi possível alterar o status.', 'Solicitação')
      });
  }

  download(anexoId: number, nome: string): void {
    this.tickets.downloadAnexo(this.publicId, anexoId).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nome;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  voltar(): void {
    this.router.navigate(['/solicitacoes']);
  }
}
