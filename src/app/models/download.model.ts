// src/app/models/download.model.ts

export type DownloadType = 'xml' | 'pdf' | 'both';

export interface BatchRequest {
  company_ids: number[];
  /** O ADN retorna tudo — datainicio/datafim não são mais enviados pelo frontend. */
  datainicio?: string | null;
  datafim?: string | null;
  download_type?: DownloadType;
  force_update?: boolean;
}

export interface CompanyProgress {
  status: string;
  notas_done: number;
  notas_total: number;
  notas_salvas: number;
  /** Inseridas nesta execução (sinônimo de notas_salvas nos lotes novos). */
  notas_novas?: number;
  notas_atualizadas?: number;
  notas_inalteradas?: number;
  /** Eventos de cancelamento recebidos junto com as notas. */
  eventos?: number;
  valorServico: number;
  valorIss: number;
  notasPrestadas: number;
  notasTomadas: number;
  notasCanceladas: number;
  notasOutros: number;
  valorPrestado: number;
  valorTomado: number;
  valorCancelado: number;
  valorOutros: number;
  notasPrestadasComRetencao: number;
  notasPrestadasSemRetencao: number;
  valorPrestadoComRetencao: number;
  valorPrestadoSemRetencao: number;
  carregando_notas: boolean;
  cnpj: string;
  nome: string;
  empresa_id?: number;
  mensagem?: string;
  /** Fase atual: consultando (ADN) | salvando | calculando | concluido. */
  fase?: string;
  /** Notas recebidas da ADN durante a consulta (antes de saber o total). */
  notas_recebidas?: number;
}

export interface BatchStatus {
  total: number;
  done: number;
  status: string;
  datainicio?: string | null;
  datafim?: string | null;
  download_type?: string | null;
  zip_path?: string;
  error?: string;
  companies?: { [companyId: string]: CompanyProgress };
}
