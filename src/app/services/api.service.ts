// src/app/services/api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  CarteiraResumo,
  Company,
  CompanyAccess,
  CompanyAccessPassword,
  CompanyCreate,
  CompanyCreated,
  CompanyUpdate
} from '../models/company.model';
import { BatchRequest, BatchStatus } from '../models/download.model';
import { Auditoria, AuditoriaVisaoGeral } from '../models/auditoria.model';
import {
  DocumentoFiscal,
  DocumentoFiscalCreate,
  DocumentoFiscalFiltros,
  DocumentoFiscalResumo,
  NfseOut,
  PaginatedResponse,
  TipoDocumento
} from '../models/documento-fiscal.model';
import {
  NotaDetalhe,
  NotaFiltros,
  NotaResumo,
  NotasDashboardResumo,
  NotasAnaliseEmpresa,
  NotasEmpresaRanking,
  NotasSerieItem
} from '../models/nota.model';
import { AnaliseFiscal } from '../models/analise-fiscal.model';
import {
  DriveConnection,
  DriveSaveRequest,
  DriveTestRequest,
  DriveTestResult
} from '../models/drive.model';
import {
  CofreArquivo,
  CofreArquivos,
  CofreJob,
  CofreStatus
} from '../models/cofre.model';
import { SILENT_ERROR } from './http-context';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  /** Base URL já resolvida (environment + runtime config), reutilizada pelo AuthService. */
  readonly baseUrl: string;

  constructor() {
    this.baseUrl = environment.apiUrl;

    // Runtime config sobrescreve apenas se for URL absoluta (deploy Vercel/VPS).
    const runtimeConfig = (window as unknown as { __APP_CONFIG__?: { apiUrl?: string } })
      .__APP_CONFIG__;
    if (runtimeConfig?.apiUrl && runtimeConfig.apiUrl.startsWith('http')) {
      this.baseUrl = runtimeConfig.apiUrl;
    }
  }

  /** Monta HttpParams ignorando valores vazios/undefined. */
  private params(
    source: Record<string, string | number | boolean | undefined | null>
  ): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value));
    }
    return params;
  }

  // ==================== Companies ====================

  listCompanies(page = 1, limit = 20, search = ''): Observable<Company[]> {
    return this.http.get<Company[]>(`${this.baseUrl}/companies/`, {
      params: this.params({ page, limit, search: search.trim() || undefined })
    });
  }

  getCompany(id: string | number): Observable<Company> {
    return this.http.get<Company>(`${this.baseUrl}/companies/${id}`);
  }

  createCompany(company: CompanyCreate): Observable<CompanyCreated> {
    return this.http.post<CompanyCreated>(`${this.baseUrl}/companies/`, company);
  }

  getCompanyAccess(id: string | number): Observable<CompanyAccess> {
    return this.http.get<CompanyAccess>(`${this.baseUrl}/companies/${id}/access`);
  }

  createCompanyAccess(id: string | number): Observable<CompanyAccessPassword> {
    return this.http.post<CompanyAccessPassword>(
      `${this.baseUrl}/companies/${id}/access`, {}
    );
  }

  resetCompanyAccessPassword(id: string | number): Observable<CompanyAccessPassword> {
    return this.http.post<CompanyAccessPassword>(
      `${this.baseUrl}/companies/${id}/access/reset-password`, {}
    );
  }

  updateCompanyAccess(id: string | number, isActive: boolean): Observable<CompanyAccess> {
    return this.http.patch<CompanyAccess>(
      `${this.baseUrl}/companies/${id}/access`, { is_active: isActive }
    );
  }

  updateCompany(id: string | number, company: CompanyUpdate): Observable<Company> {
    return this.http.patch<Company>(`${this.baseUrl}/companies/${id}`, company);
  }

  getCarteiraResumo(): Observable<CarteiraResumo> {
    return this.http.get<CarteiraResumo>(`${this.baseUrl}/companies/carteira/resumo`);
  }

  deleteCompany(id: string | number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/companies/${id}`);
  }

  // ==================== NFSe Batch Download ====================

  startBatchDownload(request: BatchRequest): Observable<{ batch_id: string; status: string }> {
    return this.http.post<{ batch_id: string; status: string }>(
      `${this.baseUrl}/nfse/batch-download`,
      request
    );
  }

  getBatchStatus(batchId: string): Observable<BatchStatus> {
    return this.http.get<BatchStatus>(`${this.baseUrl}/nfse/batch-download/${batchId}`);
  }

  cancelBatch(batchId: string): Observable<unknown> {
    return this.http.patch<unknown>(`${this.baseUrl}/nfse/batch-download/${batchId}/cancel`, {});
  }

  listActiveBatches(): Observable<Record<string, Record<string, unknown>>> {
    return this.http.get<Record<string, Record<string, unknown>>>(
      `${this.baseUrl}/nfse/batch-download/active`
    );
  }

  downloadBatchFile(batchId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/nfse/batch-download/${batchId}/file`, {
      responseType: 'blob',
      
    });
  }

  // ==================== Documentos Fiscais ====================
  //
  // Contrato: backend/app/api/routers/documentos.py
  //  - Listagem é paginada no servidor: { items, total, page, page_size, total_pages }
  //  - A rota é /documentos/, NÃO /documentos-fiscais (404 no backend)
  //  - Filtros usam `tipo_documento` e `page_size` (NÃO `tipo`/`limit`)
  //  - NÃO existe PATCH: só POST, GET, DELETE. Editar = criar + excluir.

  listDocumentosFiscais(
    filtros: DocumentoFiscalFiltros,
    page = 1,
    pageSize = 20
  ): Observable<PaginatedResponse<DocumentoFiscalResumo>> {
    return this.http.get<PaginatedResponse<DocumentoFiscalResumo>>(
      `${this.baseUrl}/documentos/`,
      { params: this.params({ ...filtros, page, page_size: pageSize }) }
    );
  }

  listTiposDocumento(): Observable<TipoDocumento[]> {
    return this.http.get<TipoDocumento[]>(`${this.baseUrl}/documentos/tipos/`, {
      
    });
  }

  // ==================== Notas Salvas / Dashboard NFSe ====================

  getNotasResumo(filtros: NotaFiltros): Observable<NotasDashboardResumo> {
    return this.http.get<NotasDashboardResumo>(`${this.baseUrl}/nfse/notas/dashboard/resumo`, {
      params: this.params({ ...filtros }),
      
    });
  }

  getNotasSeries(filtros: NotaFiltros): Observable<NotasSerieItem[]> {
    return this.http.get<NotasSerieItem[]>(`${this.baseUrl}/nfse/notas/dashboard/series`, {
      params: this.params({ ...filtros }),
      
    });
  }

  getNotasEmpresas(filtros: NotaFiltros, limit = 10): Observable<NotasEmpresaRanking[]> {
    return this.http.get<NotasEmpresaRanking[]>(`${this.baseUrl}/nfse/notas/dashboard/empresas`, {
      params: this.params({ ...filtros, limit }),
      
    });
  }

  getAnaliseEmpresa(
    filtros: { empresa_id: number; role?: string | null; competencia_inicio?: string | null; competencia_fim?: string | null }
  ): Observable<NotasAnaliseEmpresa> {
    return this.http.get<NotasAnaliseEmpresa>(`${this.baseUrl}/nfse/analise/empresa`, {
      params: this.params({ ...filtros }),
      
    });
  }

  getAnaliseFiscal(filtros: {
    empresa_id: number;
    competencia_inicio?: string | null;
    competencia_fim?: string | null;
  }): Observable<AnaliseFiscal> {
    return this.http.get<AnaliseFiscal>(`${this.baseUrl}/nfse/analise/fiscal`, {
      params: this.params({ ...filtros })
    });
  }

  listNotas(
    filtros: NotaFiltros,
    page = 1,
    pageSize = 20,
    sort = 'competencia',
    order = 'desc'
  ): Observable<PaginatedResponse<NotaResumo>> {
    return this.http.get<PaginatedResponse<NotaResumo>>(`${this.baseUrl}/nfse/notas`, {
      params: this.params({ ...filtros, page, page_size: pageSize, sort, order }),
      
    });
  }

  getNota(id: string | number): Observable<NotaDetalhe> {
    return this.http.get<NotaDetalhe>(`${this.baseUrl}/nfse/notas/${id}`, {
      
    });
  }

  downloadNotaXml(id: string | number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/nfse/notas/${id}/xml`, {
      responseType: 'blob',
      
    });
  }

  downloadNotaDanfse(id: string | number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/nfse/notas/${id}/danfse`, {
      responseType: 'blob',
      
    });
  }

  // ==================== Salvar XMLs NFSe (persistência no banco) ====================
  // POST /nfse/salvar-xml — recebe XMLs baixados pela ADN e salva dados no banco.
  salvarXmlsNfse(request: {
    empresa_id: number;
    xmls: Array<{
      nsu?: number | null;
      tipo_documento_api?: string | null;
      role?: string | null;
      chave?: string | null;
      competencia?: string | null;
      xml: string;
    }>;
  }): Observable<NfseOut[]> {
    return this.http.post<NfseOut[]>(`${this.baseUrl}/nfse/salvar-xml`, request);
  }

  // ==================== NFSe Relatório XLSX ====================

  downloadNfseRelatorioXlsx(
    periodo: string,
    companyIds?: number[],
    datainicio?: string | null,
    datafim?: string | null
  ): Observable<Blob> {
    let params = new HttpParams();
    if (datainicio || datafim) {
      if (datainicio) params = params.set('datainicio', datainicio);
      if (datafim) params = params.set('datafim', datafim);
    } else if (periodo) {
      params = params.set('periodo', periodo);
    }
    if (companyIds && companyIds.length > 0) {
      params = params.set('company_ids', companyIds.join(','));
    }
    return this.http.get(`${this.baseUrl}/nfse/relatorio/xlsx`, {
      params,
      responseType: 'blob',
      
    });
  }

  // ==================== Documentos Fiscais - Get/Create/Delete ====================

  getDocumentoFiscal(id: string | number): Observable<DocumentoFiscal> {
    return this.http.get<DocumentoFiscal>(`${this.baseUrl}/documentos/${id}`, {
      
    });
  }

  createDocumentoFiscal(doc: DocumentoFiscalCreate): Observable<DocumentoFiscal> {
    return this.http.post<DocumentoFiscal>(`${this.baseUrl}/documentos/`, doc, {
      
    });
  }

  /** DELETE devolve 204 — o corpo é vazio, por isso `unknown`. */
  deleteDocumentoFiscal(id: string | number): Observable<unknown> {
    return this.http.delete<unknown>(`${this.baseUrl}/documentos/${id}`, {
      
    });
  }

  // ==================== Auditoria ====================

  getVisaoGeral(periodo: string): Observable<AuditoriaVisaoGeral> {
    return this.http.get<AuditoriaVisaoGeral>(`${this.baseUrl}/auditoria/visao-geral`, {
      params: this.params({ periodo }),
      
    });
  }

  getAuditoriaEmpresa(cnpj: string, periodo: string): Observable<Auditoria> {
    // O CNPJ vai no path e pode conter `/` quando vem mascarado — envia só dígitos.
    const digits = cnpj.replace(/\D/g, '');
    return this.http.get<Auditoria>(`${this.baseUrl}/auditoria/empresa/${digits}`, {
      params: this.params({ periodo }),
      
    });
  }

  getPeriodos(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/auditoria/periodos`, {
      
    });
  }

  getDashboardKPIs(): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/auditoria/dashboard`, {
      
    });
  }

  getRankingFatorR(): Observable<Record<string, unknown>[]> {
    return this.http.get<Record<string, unknown>[]>(`${this.baseUrl}/auditoria/dashboard/fator-r`, {
      
    });
  }

  downloadAuditoriaXlsx(periodo: string): void {
    const url = `${this.baseUrl}/auditoria/relatorio/xlsx?periodo=${encodeURIComponent(periodo)}`;
    window.open(url, '_blank');
  }

  // ==================== Google Drive ====================

  getDriveConnection(): Observable<DriveConnection> {
    return this.http.get<DriveConnection>(`${this.baseUrl}/integrations/drive`);
  }

  /** Sem payload, testa a conexão já salva. */
  testDriveConnection(payload?: DriveTestRequest): Observable<DriveTestResult> {
    return this.http.post<DriveTestResult>(
      `${this.baseUrl}/integrations/drive/test`,
      payload ?? null,
      { context: this.contextoErroInline() }
    );
  }

  saveDriveConnection(payload: DriveSaveRequest): Observable<DriveConnection> {
    return this.http.put<DriveConnection>(`${this.baseUrl}/integrations/drive`, payload, {
      context: this.contextoErroInline()
    });
  }

  deleteDriveConnection(): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/integrations/drive`);
  }

  // ==================== Cofre de documentos ====================

  getCofreStatus(): Observable<CofreStatus> {
    return this.http.get<CofreStatus>(`${this.baseUrl}/cofre/status`);
  }

  sincronizarCofre(): Observable<CofreJob> {
    return this.http.post<CofreJob>(`${this.baseUrl}/cofre/sincronizar`, null);
  }

  listarCofreArquivos(filtros: {
    status?: string;
    tipo?: string;
    empresa_id?: number;
    periodo?: string;
    busca?: string;
    page?: number;
    page_size?: number;
  }): Observable<CofreArquivos> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([chave, valor]) => {
      if (valor !== undefined && valor !== null && `${valor}` !== '') {
        params = params.set(chave, `${valor}`);
      }
    });
    return this.http.get<CofreArquivos>(`${this.baseUrl}/cofre/arquivos`, { params });
  }

  reprocessarCofreArquivo(id: number): Observable<CofreArquivo> {
    return this.http.post<CofreArquivo>(`${this.baseUrl}/cofre/reprocessar/${id}`, null);
  }

  urlPdfCofre(id: number): string {
    return `${this.baseUrl}/cofre/arquivos/${id}/pdf`;
  }

  /** Erro tratado na própria tela — o interceptor não repete em toast. */
  private contextoErroInline(): HttpContext {
    return new HttpContext().set(SILENT_ERROR, true);
  }
}
