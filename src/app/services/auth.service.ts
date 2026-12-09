import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, tap } from 'rxjs';
import { ApiService } from './api.service';
import { ChangePasswordRequest, CurrentUser, LoginRequest } from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);

  private readonly usuario = signal<CurrentUser | null>(null);
  private carregado = false;

  readonly currentUser = this.usuario.asReadonly();

  /** Garante uma única chamada a /auth/me por sessão (inclusive no guard). */
  ensureLoaded(): Observable<CurrentUser | null> {
    if (this.carregado) return of(this.usuario());
    this.carregado = true;
    return this.http
      .get<CurrentUser>(`${this.api.baseUrl}/auth/me`, { withCredentials: true })
      .pipe(
        tap(user => this.usuario.set(user)),
        catchError(() => {
          this.usuario.set(null);
          return of(null);
        })
      );
  }

  login(body: LoginRequest): Observable<CurrentUser> {
    return this.http
      .post<CurrentUser>(`${this.api.baseUrl}/auth/login`, body, { withCredentials: true })
      .pipe(
        tap(user => {
          this.carregado = true;
          this.usuario.set(user);
        })
      );
  }

  clearSession(): void {
    this.carregado = true;
    this.usuario.set(null);
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(`${this.api.baseUrl}/auth/logout`, {}, { withCredentials: true })
      .pipe(
        tap(() => {
          this.carregado = true;
          this.usuario.set(null);
        })
      );
  }

  changePassword(body: ChangePasswordRequest): Observable<CurrentUser> {
    return this.http
      .post<CurrentUser>(`${this.api.baseUrl}/auth/change-password`, body, {
        withCredentials: true
      })
      .pipe(tap(user => this.usuario.set(user)));
  }
}
