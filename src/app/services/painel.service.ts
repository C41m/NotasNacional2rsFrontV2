import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { PainelResumo } from '../models/painel.model';
import { NotaResumo, NotasSerieItem } from '../models/nota.model';
import { DocumentoFiscalResumo, PaginatedResponse } from '../models/documento-fiscal.model';

@Injectable({ providedIn: 'root' })
export class PainelService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);

  resumo(): Observable<PainelResumo> {
    return this.http.get<PainelResumo>(`${this.api.baseUrl}/painel/resumo`);
  }

  series(): Observable<NotasSerieItem[]> {
    return this.http.get<NotasSerieItem[]>(`${this.api.baseUrl}/painel/series`);
  }

  notas(opcoes: {
    competencia?: string;
    role?: string;
    situacao?: string;
    busca?: string;
    page?: number;
    pageSize?: number;
    ordenarPor?: string;
    direcao?: 'asc' | 'desc';
  } = {}): Observable<PaginatedResponse<NotaResumo>> {
    let params = new HttpParams()
      .set('page', opcoes.page ?? 1)
      .set('page_size', opcoes.pageSize ?? 10);
    if (opcoes.competencia) {
      params = params.set('competencia_inicio', opcoes.competencia).set('competencia_fim', opcoes.competencia);
    }
    if (opcoes.role) params = params.set('role', opcoes.role);
    if (opcoes.situacao) params = params.set('situacao', opcoes.situacao);
    if (opcoes.busca?.trim()) params = params.set('search', opcoes.busca.trim());
    if (opcoes.ordenarPor) params = params.set('ordenar_por', opcoes.ordenarPor);
    if (opcoes.direcao) params = params.set('direcao', opcoes.direcao);
    return this.http.get<PaginatedResponse<NotaResumo>>(`${this.api.baseUrl}/painel/notas`, {
      params
    });
  }

  documentos(page = 1, pageSize = 10): Observable<PaginatedResponse<DocumentoFiscalResumo>> {
    return this.http.get<PaginatedResponse<DocumentoFiscalResumo>>(
      `${this.api.baseUrl}/painel/documentos`,
      { params: { page, page_size: pageSize } }
    );
  }

  /** DANFSe escopado à empresa da sessão (backend valida propriedade da nota). */
  downloadNotaDanfse(notaId: number): Observable<Blob> {
    return this.http.get(`${this.api.baseUrl}/painel/notas/${notaId}/danfse`, {
      responseType: 'blob'
    });
  }
}
