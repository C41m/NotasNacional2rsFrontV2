// src/app/components/configuracoes/configuracoes.component.ts
//
// Configuração da conexão com o Google Drive. O fluxo é: escolher a chave JSON
// da conta de serviço, informar a pasta raiz, testar o acesso e só então salvar.
// A credencial nunca volta do backend; o que fica visível é o e-mail da conta.
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { FileSelectEvent, FileUploadModule } from 'primeng/fileupload';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService } from 'primeng/api';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { DriveConnection, DriveTestResult } from '../../models/drive.model';

@Component({
  selector: 'app-configuracoes',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    DialogModule,
    FileUploadModule,
    InputTextModule,
    SkeletonModule,
    TagModule,
    TextareaModule,
    TooltipModule
  ],
  templateUrl: './configuracoes.component.html',
  styleUrl: './configuracoes.component.css'
})
export class ConfiguracoesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmationService);

  readonly carregando = signal(true);
  readonly drive = signal<DriveConnection | null>(null);
  readonly conexao = computed(() =>
    this.drive()?.conectado ? this.drive() : null
  );

  readonly status = computed(() => {
    const conexao = this.drive();
    if (!conexao?.conectado) {
      return { label: 'Não conectado', severity: 'secondary' as const };
    }
    if (conexao.last_test_ok === false) {
      return { label: 'Com problema', severity: 'danger' as const };
    }
    return { label: 'Conectado', severity: 'success' as const };
  });

  // ── Diálogo ─────────────────────────────────────────────────────
  readonly dialogAberto = signal(false);
  readonly origemJson = signal<'arquivo' | 'colar'>('arquivo');
  readonly jsonTexto = signal('');
  readonly arquivoNome = signal<string | null>(null);
  readonly jsonEmail = signal<string | null>(null);
  readonly jsonErro = signal<string | null>(null);
  readonly credenciais = signal<Record<string, unknown> | null>(null);
  readonly pastaLink = signal('');
  readonly testando = signal(false);
  readonly teste = signal<DriveTestResult | null>(null);
  readonly erroTeste = signal<string | null>(null);
  readonly salvando = signal(false);

  readonly testandoSalvo = signal(false);
  readonly desconectando = signal(false);

  ngOnInit(): void {
    this.carregar();
  }

  private carregar(): void {
    this.carregando.set(true);
    this.api.getDriveConnection().subscribe({
      next: conexao => {
        this.drive.set(conexao);
        this.carregando.set(false);
      },
      error: () => this.carregando.set(false)
    });
  }

  abrirDialog(): void {
    const atual = this.drive();
    this.origemJson.set('arquivo');
    this.jsonTexto.set('');
    this.arquivoNome.set(null);
    this.jsonEmail.set(null);
    this.jsonErro.set(null);
    this.credenciais.set(null);
    this.teste.set(null);
    this.erroTeste.set(null);
    this.pastaLink.set(
      atual?.conectado && atual.root_folder_id
        ? `https://drive.google.com/drive/folders/${atual.root_folder_id}`
        : ''
    );
    this.dialogAberto.set(true);
  }

  fecharDialog(visivel: boolean): void {
    if (this.salvando()) return;
    this.dialogAberto.set(visivel);
  }

  trocarOrigem(origem: 'arquivo' | 'colar'): void {
    if (this.origemJson() === origem) return;
    this.origemJson.set(origem);
    this.limparJson();
  }

  onJsonSelect(event: FileSelectEvent): void {
    const arquivo = event.files?.[0];
    if (!arquivo) return;

    const leitor = new FileReader();
    leitor.onload = () => {
      this.aplicarJson(String(leitor.result ?? ''));
      // Não deixa a chave privada visível na tela.
      this.jsonTexto.set('');
      this.arquivoNome.set(arquivo.name);
    };
    leitor.onerror = () => {
      this.jsonErro.set('Não foi possível ler o arquivo JSON.');
      this.credenciais.set(null);
      this.jsonEmail.set(null);
      this.arquivoNome.set(null);
    };
    leitor.readAsText(arquivo);
  }

  aplicarJson(texto: string): void {
    this.jsonTexto.set(texto);
    this.teste.set(null);
    this.erroTeste.set(null);

    const limpo = texto.trim();
    if (!limpo) {
      this.credenciais.set(null);
      this.jsonEmail.set(null);
      this.jsonErro.set(null);
      this.arquivoNome.set(null);
      return;
    }

    try {
      const dados = JSON.parse(limpo) as Record<string, unknown>;
      if (dados['type'] !== 'service_account') {
        throw new Error(
          'Este JSON não é de uma conta de serviço. Gere a chave em IAM > Contas de serviço > Chaves.'
        );
      }
      const email = String(dados['client_email'] ?? '').trim();
      if (!email.includes('@')) {
        throw new Error('O JSON não tem um client_email válido.');
      }
      this.credenciais.set(dados);
      this.jsonEmail.set(email);
      this.jsonErro.set(null);
    } catch (erro) {
      this.credenciais.set(null);
      this.jsonEmail.set(null);
      this.jsonErro.set(
        erro instanceof SyntaxError
          ? 'JSON inválido. Confira se o arquivo foi baixado inteiro do Google Cloud.'
          : (erro as Error).message
      );
    }
  }

  limparJson(): void {
    this.jsonTexto.set('');
    this.arquivoNome.set(null);
    this.jsonEmail.set(null);
    this.jsonErro.set(null);
    this.credenciais.set(null);
    this.teste.set(null);
  }

  onPastaChange(valor: string): void {
    this.pastaLink.set(valor);
    this.teste.set(null);
    this.erroTeste.set(null);
  }

  testar(): void {
    const credenciais = this.credenciais();
    const pasta = this.pastaLink().trim();

    if (!credenciais) {
      this.erroTeste.set('Selecione o JSON da conta de serviço antes de testar.');
      return;
    }
    if (!pasta) {
      this.erroTeste.set('Informe o link da pasta do Google Drive.');
      return;
    }

    this.testando.set(true);
    this.teste.set(null);
    this.erroTeste.set(null);

    this.api
      .testDriveConnection({ credentials: credenciais, root_folder_id: pasta })
      .subscribe({
        next: resultado => {
          this.teste.set(resultado);
          this.testando.set(false);
        },
        error: erro => {
          this.erroTeste.set(this.mensagem(erro));
          this.testando.set(false);
        }
      });
  }

  salvar(): void {
    const credenciais = this.credenciais();
    const pasta = this.pastaLink().trim();

    if (!credenciais || !pasta) {
      this.erroTeste.set('Envie o JSON, informe a pasta e teste a conexão antes de salvar.');
      return;
    }

    this.salvando.set(true);
    this.erroTeste.set(null);

    this.api
      .saveDriveConnection({ credentials: credenciais, root_folder_id: pasta })
      .subscribe({
        next: conexao => {
          this.drive.set(conexao);
          this.salvando.set(false);
          this.dialogAberto.set(false);
          this.limparJson();
          this.toast.success(
            'A pasta foi validada e a conexão está pronta.',
            'Google Drive conectado'
          );
        },
        error: erro => {
          this.erroTeste.set(this.mensagem(erro));
          this.salvando.set(false);
        }
      });
  }

  testarSalvo(): void {
    this.testandoSalvo.set(true);
    this.api.testDriveConnection().subscribe({
      next: resultado => {
        this.testandoSalvo.set(false);
        this.toast.success(
          `${resultado.pasta.nome}: ${resultado.resumo.pdfs} PDFs na raiz.`,
          'Conexão validada'
        );
        this.carregar();
      },
      error: () => {
        this.testandoSalvo.set(false);
        this.carregar();
      }
    });
  }

  desconectar(): void {
    this.confirm.confirm({
      header: 'Desconectar Google Drive',
      message:
        'A configuração e a chave da conta de serviço serão removidas. Os arquivos no Drive não são alterados.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desconectar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.desconectando.set(true);
        this.api.deleteDriveConnection().subscribe({
          next: () => {
            this.desconectando.set(false);
            this.drive.set({ conectado: false });
            this.toast.success(
              'A conexão foi removida. Nada foi alterado no Drive.',
              'Desconectado'
            );
          },
          error: () => this.desconectando.set(false)
        });
      }
    });
  }

  copiarEmail(campo?: HTMLInputElement): void {
    const email = this.jsonEmail();
    if (!email) return;

    const falhou = () => {
      this.selecionarEmail(campo);
      this.toast.warn(
        'Não foi possível copiar automaticamente. O e-mail já está selecionado — use Ctrl+C.',
        'Área de transferência'
      );
    };

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(email).then(
        () => this.toast.info('E-mail copiado.', 'Área de transferência'),
        () => this.copiarComSelecao(email, falhou)
      );
      return;
    }

    this.copiarComSelecao(email, falhou);
  }

  /** Seleciona o e-mail inteiro para copiar manualmente (Ctrl+C). */
  selecionarEmail(eventoOuCampo?: Event | HTMLInputElement | null): void {
    const campo =
      eventoOuCampo instanceof HTMLInputElement
        ? eventoOuCampo
        : ((eventoOuCampo?.target as HTMLInputElement | null) ?? null);
    if (!campo) return;
    // Focar antes de selecionar garante que o texto fique destacado mesmo se o
    // clique tiver tirado o foco do campo (ex.: depois de usar o botão copiar).
    campo.focus();
    campo.select();
  }

  /**
   * Alternativa ao clipboard assíncrono (que exige janela focada e permissão).
   * `execCommand` ainda funciona dentro do gesto de clique na maioria dos
   * navegadores e não deixa o usuário sem saída.
   */
  private copiarComSelecao(email: string, falhou: () => void): void {
    const area = document.createElement('textarea');
    area.value = email;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();

    let copiou = false;
    try {
      copiou = document.execCommand('copy');
    } catch {
      copiou = false;
    }
    document.body.removeChild(area);

    if (copiou) {
      this.toast.info('E-mail copiado.', 'Área de transferência');
    } else {
      falhou();
    }
  }

  private mensagem(erro: unknown): string {
    const detalhe = (erro as { error?: { detail?: string } })?.error?.detail;
    if (typeof detalhe === 'string' && detalhe.trim()) return detalhe;
    return (erro as Error)?.message || 'Não foi possível validar a conexão.';
  }
}
