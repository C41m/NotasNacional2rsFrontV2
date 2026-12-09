// src/app/components/usuario-list/usuario-list.component.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { ToggleButtonModule } from 'primeng/togglebutton';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { UsuarioService } from '../../services/usuario.service';
import { UsuarioInterno, UsuarioUpdate } from '../../models/user.model';
import { Company } from '../../models/company.model';
import { formatCnpj, formatDateTime } from '../../shared/format';
import { AcessoClienteDialogComponent } from '../acesso-cliente-dialog/acesso-cliente-dialog.component';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';

@Component({
  selector: 'app-usuario-list',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    DialogModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    TabsModule,
    TagModule,
    ToggleButtonModule,
    TooltipModule,
    AcessoClienteDialogComponent,
    UpdatingStripComponent
  ],
  templateUrl: './usuario-list.component.html',
  styleUrl: './usuario-list.component.css'
})
export class UsuarioListComponent implements OnInit {
  private readonly usuariosApi = inject(UsuarioService);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmationService);

  readonly aba = signal<'internos' | 'clientes'>('internos');

  // Aba Clientes: acessos das empresas.
  readonly clientes = signal<Company[]>([]);
  readonly clientesLoading = signal(false);
  readonly clientesErro = signal(false);
  readonly buscaClientes = signal('');
  private clientesDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly acessoDialog = signal(false);
  readonly acessoEmpresa = signal<Company | null>(null);
  readonly formatCnpj = formatCnpj;

  /** Funcionário consulta; apenas admin cria e gera senha provisória (backend exige admin). */
  readonly podeGerenciar = computed(() => this.auth.currentUser()?.role === 'admin');

  readonly usuarios = signal<UsuarioInterno[]>([]);
  readonly loading = signal(true);
  readonly atualizandoUsuarios = computed(() => this.loading() && this.usuarios().length > 0);
  readonly atualizandoClientes = computed(
    () => this.clientesLoading() && this.clientes().length > 0
  );
  readonly loadError = signal(false);
  readonly busca = signal('');

  private buscaDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly novoVisible = signal(false);
  readonly salvando = signal(false);
  readonly nome = signal('');
  readonly username = signal('');
  readonly senha = signal('');
  readonly formEnviado = signal(false);

  readonly senhaVisible = signal(false);
  readonly senhaProvisoria = signal('');
  readonly senhaDe = signal<UsuarioInterno | null>(null);

  readonly edicaoVisible = signal(false);
  readonly editando = signal<UsuarioInterno | null>(null);
  readonly editNome = signal('');
  readonly editUsername = signal('');
  readonly editAtivo = signal(true);
  readonly salvandoEdicao = signal(false);
  readonly edicaoEnviada = signal(false);
  readonly editUsernameDuplicado = signal(false);
  readonly alterandoSituacaoId = signal<number | null>(null);
  readonly editandoProprio = computed(() => {
    const alvo = this.editando();
    const atual = this.auth.currentUser();
    return !!alvo && !!atual && alvo.id === atual.id;
  });

  readonly formatDateTime = formatDateTime;

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.usuariosApi.listar(this.busca()).subscribe({
      next: lista => {
        this.usuarios.set(lista);
        this.loading.set(false);
      },
      error: () => {
        // O interceptor já mostra o toast; a tela precisa dizer que não carregou.
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  onBusca(value: string): void {
    this.busca.set(value);
    if (this.buscaDebounce) clearTimeout(this.buscaDebounce);
    this.buscaDebounce = setTimeout(() => this.carregar(), 350);
  }

  limparBusca(): void {
    if (this.buscaDebounce) {
      clearTimeout(this.buscaDebounce);
      this.buscaDebounce = null;
    }
    this.busca.set('');
    this.carregar();
  }

  mudarAba(valor: string | number | undefined): void {
    const aba = valor === 'clientes' ? 'clientes' : 'internos';
    this.aba.set(aba);
    if (aba === 'clientes') this.carregarClientes();
  }

  carregarClientes(): void {
    this.clientesLoading.set(true);
    this.clientesErro.set(false);
    this.api.listCompanies(1, 1000, this.buscaClientes()).subscribe({
      next: lista => {
        this.clientes.set(lista);
        this.clientesLoading.set(false);
      },
      error: () => {
        this.clientesErro.set(true);
        this.clientesLoading.set(false);
      }
    });
  }

  onBuscaClientes(value: string): void {
    this.buscaClientes.set(value);
    if (this.clientesDebounce) clearTimeout(this.clientesDebounce);
    this.clientesDebounce = setTimeout(() => this.carregarClientes(), 350);
  }

  limparBuscaClientes(): void {
    if (this.clientesDebounce) {
      clearTimeout(this.clientesDebounce);
      this.clientesDebounce = null;
    }
    this.buscaClientes.set('');
    this.carregarClientes();
  }

  abrirAcesso(empresa: Company): void {
    this.acessoEmpresa.set(empresa);
    this.acessoDialog.set(true);
  }

  abrirNovo(): void {
    this.nome.set('');
    this.username.set('');
    this.senha.set('');
    this.formEnviado.set(false);
    this.novoVisible.set(true);
  }

  fecharNovo(visivel: boolean): void {
    if (!visivel && !this.salvando()) this.novoVisible.set(false);
  }

  nomeInvalido(): boolean {
    return this.formEnviado() && this.nome().trim().length < 2;
  }

  usernameInvalido(): boolean {
    return (
      this.formEnviado() && !/^[a-z0-9._-]{3,64}$/.test(this.username().trim())
    );
  }

  senhaInvalida(): boolean {
    return this.formEnviado() && (this.senha().length < 8 || this.senha() === this.username().trim());
  }

  criar(): void {
    this.formEnviado.set(true);
    if (this.nomeInvalido() || this.usernameInvalido() || this.senhaInvalida()) return;

    this.salvando.set(true);
    this.usuariosApi
      .criar({
        nome: this.nome().trim(),
        username: this.username().trim(),
        password: this.senha()
      })
      .subscribe({
        next: usuario => {
          this.salvando.set(false);
          this.novoVisible.set(false);
          this.toast.success(`Usuário "${usuario.nome}" criado.`, 'Usuário criado');
          this.carregar();
        },
        error: () => {
          this.salvando.set(false); // detalhe/toast vem do interceptor
        }
      });
  }

  abrirEdicao(usuario: UsuarioInterno): void {
    this.editando.set(usuario);
    this.editNome.set(usuario.nome);
    this.editUsername.set(usuario.username ?? '');
    this.editAtivo.set(usuario.is_active);
    this.edicaoEnviada.set(false);
    this.editUsernameDuplicado.set(false);
    this.edicaoVisible.set(true);
  }

  aoEditarUsername(valor: string): void {
    this.editUsername.set(valor);
    this.editUsernameDuplicado.set(false);
  }

  fecharEdicao(visivel: boolean): void {
    if (!visivel && !this.salvandoEdicao()) this.edicaoVisible.set(false);
  }

  editNomeInvalido(): boolean {
    return this.edicaoEnviada() && this.editNome().trim().length < 2;
  }

  editUsernameInvalido(): boolean {
    if (this.editandoProprio()) return false;
    if (this.editUsernameDuplicado()) return true;
    return (
      this.edicaoEnviada() &&
      !/^[a-z0-9._-]{3,64}$/.test(this.editUsername().trim())
    );
  }

  salvarEdicao(): void {
    this.edicaoEnviada.set(true);
    const alvo = this.editando();
    if (!alvo) return;
    // Um novo envio revalida o login no servidor; o aviso de duplicidade
    // só permanece enquanto o campo não é ajustado.
    this.editUsernameDuplicado.set(false);
    if (this.editNomeInvalido() || this.editUsernameInvalido()) return;

    const dados: UsuarioUpdate = {};
    if (this.editNome().trim() !== alvo.nome) dados.nome = this.editNome().trim();
    if (
      !this.editandoProprio() &&
      this.editUsername().trim() !== (alvo.username ?? '')
    ) {
      dados.username = this.editUsername().trim();
    }
    if (this.editAtivo() !== alvo.is_active) dados.is_active = this.editAtivo();

    if (!Object.keys(dados).length) {
      this.edicaoVisible.set(false);
      return;
    }

    this.salvandoEdicao.set(true);
    this.usuariosApi
      .atualizar(alvo.id, dados)
      .pipe(finalize(() => this.salvandoEdicao.set(false)))
      .subscribe({
        next: usuario => {
          this.edicaoVisible.set(false);
          this.toast.success(`Usuário "${usuario.nome}" atualizado.`, 'Usuário atualizado');
          this.carregar();
        },
        error: (erro: { status?: number }) => {
          // O detalhe vem no toast do interceptor; no conflito de login,
          // destacamos o campo para o usuário corrigir sem adivinhar.
          if (erro?.status === 409) this.editUsernameDuplicado.set(true);
        }
      });
  }

  confirmarSituacao(usuario: UsuarioInterno): void {
    const atual = this.auth.currentUser();
    if (atual?.id === usuario.id) return;
    const ativando = !usuario.is_active;
    this.confirm.confirm({
      header: ativando ? 'Ativar usuário' : 'Desativar usuário',
      message: ativando
        ? `Reativar o acesso de "${usuario.nome}"?`
        : `Desativar o acesso de "${usuario.nome}"? As sessões abertas serão encerradas.`,
      icon: ativando ? 'pi pi-check-circle' : 'pi pi-exclamation-triangle',
      acceptLabel: ativando ? 'Ativar' : 'Desativar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: ativando ? 'p-button-primary' : 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.alterarSituacao(usuario, ativando)
    });
  }

  private alterarSituacao(usuario: UsuarioInterno, ativo: boolean): void {
    this.alterandoSituacaoId.set(usuario.id);
    this.usuariosApi
      .atualizar(usuario.id, { is_active: ativo })
      .pipe(finalize(() => this.alterandoSituacaoId.set(null)))
      .subscribe({
        next: atualizado => {
          this.toast.success(
            `Usuário "${atualizado.nome}" ${ativo ? 'ativado' : 'desativado'}.`,
            'Situação alterada'
          );
          this.carregar();
        },
        error: () => {
          // Toast exibido pelo interceptor.
        }
      });
  }

  confirmarReset(usuario: UsuarioInterno): void {
    this.confirm.confirm({
      header: 'Gerar senha provisória',
      message: `Uma nova senha será gerada para "${usuario.nome}". As sessões atuais serão encerradas e o usuário precisará trocar a senha no próximo acesso.`,
      icon: 'pi pi-key',
      acceptLabel: 'Gerar senha',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-primary',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.gerarSenha(usuario)
    });
  }

  private gerarSenha(usuario: UsuarioInterno): void {
    this.usuariosApi.gerarSenhaProvisoria(usuario.id).subscribe({
      next: resposta => {
        this.senhaDe.set(usuario);
        this.senhaProvisoria.set(resposta.temporary_password);
        this.senhaVisible.set(true);
        this.carregar();
      },
      error: () => {
        // Toast exibido pelo interceptor.
      }
    });
  }

  fecharSenha(visivel: boolean): void {
    if (!visivel) {
      this.senhaVisible.set(false);
      this.senhaProvisoria.set('');
      this.senhaDe.set(null);
    }
  }

  copiarSenha(): void {
    const senha = this.senhaProvisoria();
    if (!senha) return;
    navigator.clipboard?.writeText(senha).then(
      () => this.toast.success('Senha copiada para a área de transferência.', 'Copiado'),
      () => this.toast.warn('Selecione e copie a senha manualmente.', 'Não foi possível copiar')
    );
  }

  perfilLabel(role: UsuarioInterno['role']): string {
    return role === 'admin' ? 'Administrador' : 'Funcionário';
  }

  perfilClass(role: UsuarioInterno['role']): string {
    return role === 'admin' ? 'status-tag status-atencao' : 'status-tag status-conforme';
  }

  ehProprio(usuario: UsuarioInterno): boolean {
    return this.auth.currentUser()?.id === usuario.id;
  }

  situacaoLabel(usuario: UsuarioInterno): string {
    if (!usuario.is_active) return 'Inativo';
    return usuario.must_change_password ? 'Troca pendente' : 'Ativo';
  }

  situacaoClass(usuario: UsuarioInterno): string {
    if (!usuario.is_active || usuario.must_change_password) return 'status-tag status-atencao';
    return 'status-tag status-conforme';
  }
}
