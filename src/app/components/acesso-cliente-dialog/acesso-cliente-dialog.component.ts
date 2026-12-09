import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { Company, CompanyAccess } from '../../models/company.model';
import { formatCnpj } from '../../shared/format';

/** Diálogo único de credenciais do cliente, usado em Empresas e Usuários. */
@Component({
  selector: 'app-acesso-cliente-dialog',
  standalone: true,
  imports: [
    ButtonModule,
    DialogModule,
    MessageModule,
    SkeletonModule,
    TagModule
  ],
  templateUrl: './acesso-cliente-dialog.component.html',
  styleUrl: './acesso-cliente-dialog.component.css'
})
export class AcessoClienteDialogComponent {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmationService);

  readonly visible = model(false);
  readonly empresa = input<Company | null>(null);
  readonly changed = output<void>();

  readonly loading = signal(false);
  readonly acesso = signal<CompanyAccess | null>(null);
  readonly erro = signal('');
  readonly tempPassword = signal('');
  readonly salvando = signal(false);
  readonly copiado = signal(false);

  readonly formatCnpj = formatCnpj;

  constructor() {
    effect(() => {
      const visivel = this.visible();
      const empresa = this.empresa();
      if (visivel && empresa) this.carregar(empresa.id);
    });
  }

  fechar(visivel: boolean): void {
    if (visivel) return;
    this.visible.set(false);
    this.tempPassword.set('');
    this.copiado.set(false);
  }

  recarregar(): void {
    const empresa = this.empresa();
    if (empresa) this.carregar(empresa.id);
  }

  private carregar(companyId: number): void {
    this.loading.set(true);
    this.erro.set('');
    this.api.getCompanyAccess(companyId).subscribe({
      next: acesso => {
        this.acesso.set(acesso);
        this.loading.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar o acesso do cliente.');
        this.loading.set(false);
      }
    });
  }

  criarAcesso(): void {
    const empresa = this.empresa();
    if (!empresa || this.salvando()) return;
    this.salvando.set(true);
    this.api.createCompanyAccess(empresa.id).subscribe({
      next: resposta => {
        this.tempPassword.set(resposta.temporary_password);
        this.copiado.set(false);
        this.salvando.set(false);
        this.toast.success('Acesso criado. Entregue a senha provisória ao cliente.', 'Acesso do cliente');
        this.carregar(empresa.id);
        this.changed.emit();
      },
      error: () => this.salvando.set(false)
    });
  }

  confirmarResetAcesso(): void {
    const empresa = this.empresa();
    if (!empresa || this.salvando()) return;
    this.confirm.confirm({
      header: 'Gerar senha provisória',
      message:
        'A senha atual será invalidada e as sessões abertas serão encerradas. Gerar uma nova senha provisória?',
      icon: 'pi pi-key',
      acceptLabel: 'Gerar senha',
      rejectLabel: 'Cancelar',
      accept: () => this.resetarSenhaAcesso()
    });
  }

  private resetarSenhaAcesso(): void {
    const empresa = this.empresa();
    if (!empresa || this.salvando()) return;
    this.salvando.set(true);
    this.api.resetCompanyAccessPassword(empresa.id).subscribe({
      next: resposta => {
        this.tempPassword.set(resposta.temporary_password);
        this.copiado.set(false);
        this.salvando.set(false);
        this.toast.success('Senha provisória gerada.', 'Acesso do cliente');
        this.carregar(empresa.id);
        this.changed.emit();
      },
      error: () => this.salvando.set(false)
    });
  }

  confirmarSituacaoAcesso(): void {
    const empresa = this.empresa();
    const acesso = this.acesso();
    if (!empresa || !acesso?.has_access || this.salvando()) return;

    if (acesso.is_active) {
      this.confirm.confirm({
        header: 'Desativar acesso',
        message:
          'Desativar o acesso deste cliente? As sessões abertas serão encerradas e o login deixará de funcionar.',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Desativar',
        rejectLabel: 'Cancelar',
        acceptButtonStyleClass: 'p-button-danger',
        rejectButtonStyleClass: 'p-button-text',
        accept: () => this.alterarSituacaoAcesso(false)
      });
      return;
    }
    this.alterarSituacaoAcesso(true);
  }

  private alterarSituacaoAcesso(ativo: boolean): void {
    const empresa = this.empresa();
    if (!empresa || this.salvando()) return;
    this.salvando.set(true);
    this.api.updateCompanyAccess(empresa.id, ativo).subscribe({
      next: acesso => {
        this.acesso.set(acesso);
        this.salvando.set(false);
        this.toast.success(
          ativo ? 'Acesso reativado.' : 'Acesso desativado e sessões encerradas.',
          'Acesso do cliente'
        );
        this.changed.emit();
      },
      error: () => this.salvando.set(false)
    });
  }

  copiarSenhaAcesso(): void {
    const senha = this.tempPassword();
    if (!senha || !navigator.clipboard) return;
    navigator.clipboard.writeText(senha).then(() => {
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2500);
    }).catch(() => {});
  }
}
