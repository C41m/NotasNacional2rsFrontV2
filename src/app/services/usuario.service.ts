// src/app/services/usuario.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  FuncionarioCreate,
  TemporaryPasswordOut,
  UsuarioInterno,
  UsuarioUpdate
} from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);
  private readonly url = `${this.api.baseUrl}/users/`;

  /** Listagem interna: admin e funcionário podem consultar; só admin altera. */
  listar(busca = ''): Observable<UsuarioInterno[]> {
    let params = new HttpParams();
    if (busca.trim()) params = params.set('search', busca.trim());
    return this.http.get<UsuarioInterno[]>(this.url, { params });
  }

  criar(dados: FuncionarioCreate): Observable<UsuarioInterno> {
    return this.http.post<UsuarioInterno>(this.url, dados);
  }

  atualizar(id: number, dados: UsuarioUpdate): Observable<UsuarioInterno> {
    return this.http.patch<UsuarioInterno>(`${this.url}${id}`, dados);
  }

  gerarSenhaProvisoria(id: number): Observable<TemporaryPasswordOut> {
    return this.http.post<TemporaryPasswordOut>(`${this.url}${id}/reset-password`, {});
  }
}
