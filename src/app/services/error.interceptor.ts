// src/app/services/error.interceptor.ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';
import { AuthService } from './auth.service';
import { SILENT_ERROR } from './http-context';

/**
 * Intercepta erros HTTP e:
 *  1. normaliza a mensagem (FastAPI `detail` pode ser string ou array de validação);
 *  2. emite um toast por severidade apropriada;
 *  3. re-emite o erro para que o chamador ainda possa reagir.
 *
 * Silencia o log duplicado: cada componente não precisa mais `console.error`.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const messageService = inject(MessageService);
  const router = inject(Router);
  const auth = inject(AuthService);

  // Sessão em cookie httpOnly: o browser envia as credenciais automaticamente.
  const request = req.clone({ withCredentials: true });

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      const detail = extractMessage(error);

      // /auth/me é sondagem do guard e /auth/login mostra erro inline:
      // nenhum dos dois deve gerar toast técnico ("Não autorizado").
      if (
        error.status === 401 &&
        (req.url.includes('/auth/me') || req.url.includes('/auth/login'))
      ) {
        return throwError(() => Object.assign(new Error(detail), { status: error.status }));
      }

      // 401 em qualquer outra rota encerra a sessão e leva ao login.
      if (error.status === 401 && !req.url.includes('/auth/login')) {
        auth.clearSession();
        const rotaAtual = router.url.split('?')[0];
        if (!['/login', '/login-interno', '/trocar-senha'].includes(rotaAtual)) {
          void router.navigate(['/login']);
        }
        return throwError(() => Object.assign(new Error(detail), { status: error.status }));
      }

      let severity: 'error' | 'warn' | 'info' = 'error';
      let summary = 'Erro';

      if (error.status === 0) {
        severity = 'warn';
        summary = 'Servidor indisponível';
      } else if (error.status === 401 || error.status === 403) {
        summary = 'Não autorizado';
      } else if (error.status === 404) {
        summary = 'Não encontrado';
      } else if (error.status === 422) {
        summary = 'Dados inválidos';
      } else if (error.status >= 500) {
        summary = 'Erro do servidor';
      }

      if (!req.context.get(SILENT_ERROR)) {
        messageService.add({
          severity,
          summary,
          detail,
          life: severity === 'error' ? 6000 : 4000
        });
      }

      return throwError(() => Object.assign(new Error(detail), { status: error.status }));
    })
  );
};

/** Converte `HttpErrorResponse` numa mensagem legível em pt-BR. */
function extractMessage(error: HttpErrorResponse): string {
  const body = error.error as unknown;

  // FastAPI 422 → { detail: [{ msg, loc }] }
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail;

    if (typeof detail === 'string' && detail.trim()) return detail;

    if (Array.isArray(detail)) {
      const messages = detail
        .map(item => {
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg: unknown }).msg);
          }
          return String(item);
        })
        .filter(Boolean);
      if (messages.length) return messages.join(' • ');
    }
  }

  if (typeof body === 'string' && body.trim()) return body;
  if (error.status === 0) return 'Não foi possível conectar ao servidor.';

  return error.statusText || 'Erro inesperado.';
}
