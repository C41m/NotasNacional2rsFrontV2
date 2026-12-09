import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-trocar-senha',
  standalone: true,
  imports: [FormsModule, ButtonModule, InputTextModule, PasswordModule, MessageModule],
  templateUrl: './trocar-senha.component.html',
  styleUrl: './trocar-senha.component.css'
})
export class TrocarSenhaComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly atual = signal('');
  readonly nova = signal('');
  readonly confirmacao = signal('');
  readonly erro = signal('');
  readonly carregando = signal(false);
  readonly showAtual = signal(false);
  readonly showNova = signal(false);
  readonly showConfirmacao = signal(false);

  toggleVisibility(field: 'atual' | 'nova' | 'confirmacao'): void {
    const signalMap = {
      atual: this.showAtual,
      nova: this.showNova,
      confirmacao: this.showConfirmacao
    };
    signalMap[field].update(v => !v);
  }

  getInputType(field: 'atual' | 'nova' | 'confirmacao'): 'password' | 'text' {
    const signalMap = {
      atual: this.showAtual,
      nova: this.showNova,
      confirmacao: this.showConfirmacao
    };
    return signalMap[field]() ? 'text' : 'password';
  }

  salvar(): void {
    this.erro.set('');
    if (this.nova().length < 8) {
      this.erro.set('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (this.nova() !== this.confirmacao()) {
      this.erro.set('A confirmação não confere com a nova senha.');
      return;
    }

    this.carregando.set(true);
    this.auth
      .changePassword({ current_password: this.atual(), new_password: this.nova() })
      .subscribe({
        next: () => {
          this.carregando.set(false);
          this.router.navigate(['/']);
        },
        error: err => {
          this.carregando.set(false);
          this.erro.set(err?.message || 'Não foi possível trocar a senha.');
        }
      });
  }
}