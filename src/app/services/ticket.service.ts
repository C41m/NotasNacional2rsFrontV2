import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { PaginatedResponse } from '../models/documento-fiscal.model';
import {
  Solicitacao,
  SolicitacaoDetalhe,
  SolicitacaoEmissaoCreate,
  TicketStatus,
  TicketTipo,
  TomadorSugestao
} from '../models/ticket.model';

@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);
  private readonly url = `${this.api.baseUrl}/tickets/`;

  /** Total de não lidas do usuário atual (badge da sidebar). */
  readonly naoLidas = signal(0);

  /** Recarrega a contagem; em erro mantém o último valor conhecido. */
  atualizarContadorNaoLidas(): void {
    this.http.get<{ total: number }>(`${this.url}nao-lidas/count`).subscribe({
      next: resposta => this.naoLidas.set(resposta.total),
      error: () => {}
    });
  }

  listar(opcoes: {
    status?: string;
    tipo?: TicketTipo;
    empresaId?: number;
    busca?: string;
    page?: number;
    pageSize?: number;
    ordenarPor?: string;
    direcao?: 'asc' | 'desc';
  } = {}): Observable<PaginatedResponse<Solicitacao>> {
    let params = new HttpParams()
      .set('page', opcoes.page ?? 1)
      .set('page_size', opcoes.pageSize ?? 20)
      .set('ordenar_por', opcoes.ordenarPor ?? 'created_at')
      .set('direcao', opcoes.direcao ?? 'desc');
    if (opcoes.status) params = params.set('status_filtro', opcoes.status);
    if (opcoes.tipo) params = params.set('tipo', opcoes.tipo);
    if (opcoes.empresaId) params = params.set('empresa_id', opcoes.empresaId);
    if (opcoes.busca) params = params.set('busca', opcoes.busca);
    return this.http.get<PaginatedResponse<Solicitacao>>(this.url, { params });
  }

  criar(assunto: string, corpo: string, arquivos: File[] = []): Observable<SolicitacaoDetalhe> {
    const dados = new FormData();
    dados.append('assunto', assunto);
    dados.append('corpo', corpo);
    for (const arquivo of arquivos) dados.append('files', arquivo, arquivo.name);
    return this.http.post<SolicitacaoDetalhe>(this.url, dados);
  }

  criarEmissao(
    dadosEmissao: SolicitacaoEmissaoCreate,
    arquivos: File[] = []
  ): Observable<SolicitacaoDetalhe> {
    const dados = new FormData();
    dados.append('dados', JSON.stringify(dadosEmissao));
    for (const arquivo of arquivos) dados.append('files', arquivo, arquivo.name);
    return this.http.post<SolicitacaoDetalhe>(`${this.url}emissao`, dados);
  }

  sugerirTomadores(busca: string): Observable<TomadorSugestao[]> {
    let params = new HttpParams();
    if (busca.trim()) params = params.set('busca', busca.trim());
    return this.http.get<TomadorSugestao[]>(`${this.url}emissao/tomadores`, { params });
  }

  detalhe(publicId: string): Observable<SolicitacaoDetalhe> {
    return this.http.get<SolicitacaoDetalhe>(`${this.url}${publicId}`);
  }

  enviarMensagem(
    publicId: string,
    corpo: string,
    arquivos: File[],
    encerrar = false,
    entregaNota = false
  ): Observable<SolicitacaoDetalhe> {
    const dados = new FormData();
    dados.append('corpo', corpo);
    dados.append('encerrar', encerrar ? 'true' : 'false');
    dados.append('entrega_nota', entregaNota ? 'true' : 'false');
    for (const arquivo of arquivos) dados.append('files', arquivo, arquivo.name);
    return this.http.post<SolicitacaoDetalhe>(`${this.url}${publicId}/messages`, dados);
  }

  alterarStatus(publicId: string, status: TicketStatus): Observable<SolicitacaoDetalhe> {
    return this.http.patch<SolicitacaoDetalhe>(`${this.url}${publicId}/status`, { status });
  }

  downloadAnexo(publicId: string, anexoId: number): Observable<Blob> {
    return this.http.get(`${this.url}${publicId}/attachments/${anexoId}/download`, {
      responseType: 'blob'
    });
  }
}
