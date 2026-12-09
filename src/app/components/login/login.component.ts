import { Component, inject, signal, viewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, InputTextModule, PasswordModule, MessageModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Empresas entram com CNPJ; internos entram com usuário criado pelo admin. */
  readonly interno = this.route.snapshot.data['interno'] === true;
  readonly rotulo = this.interno ? 'Usuário' : 'CNPJ';

  readonly identifier = signal('');
  readonly password = signal('');
  readonly erro = signal('');
  readonly carregando = signal(false);
  private readonly campoId = viewChild<ElementRef<HTMLElement>>('campoId');

  private mensagemErro(err: { status?: number }): string {
    if (err?.status === 401) {
      return this.interno
        ? 'Usuário ou senha não conferem.'
        : 'CNPJ ou senha não conferem.';
    }
    if (err?.status === 429) return 'Muitas tentativas. Aguarde um instante e tente de novo.';
    if (err?.status === 0) return 'Não foi possível conectar ao servidor.';
    return 'Não foi possível entrar. Tente novamente.';
  }

  somenteDigitos(valor: string): void {
    this.identifier.set(valor.replace(/\D/g, '').slice(0, 14));
  }

  /** Máscara progressiva: só insere o separador quando o próximo dígito existe. */
  formatarCnpj(valor: string): string {
    const digitos = valor.replace(/\D/g, '').slice(0, 14);
    let formatado = '';
    for (let i = 0; i < digitos.length; i++) {
      if (i === 2 || i === 5) formatado += '.';
      if (i === 8) formatado += '/';
      if (i === 12) formatado += '-';
      formatado += digitos[i];
    }
    return formatado;
  }

  entrar(): void {
    if (this.carregando()) return;
    if (!this.identifier().trim() || !this.password()) {
      this.erro.set(
        this.interno ? 'Informe seu usuário e a senha.' : 'Informe o CNPJ e a senha.'
      );
      const alvo = this.campoId()?.nativeElement;
      const campo =
        (alvo instanceof HTMLInputElement ? alvo : alvo?.querySelector('input')) ??
        document.getElementById('login-id');
      campo?.focus();
      return;
    }
    this.erro.set('');
    this.carregando.set(true);
    this.auth
      .login({ identifier: this.identifier().trim(), password: this.password() })
      .subscribe({
        next: user => {
          this.carregando.set(false);
          this.router.navigate([user.must_change_password ? '/trocar-senha' : '/']);
        },
        error: err => {
          this.carregando.set(false);
          this.erro.set(this.mensagemErro(err));
        }
      });
  }
}
