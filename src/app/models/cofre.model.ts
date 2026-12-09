// src/app/models/cofre.model.ts
export type CofreStatusArquivo =
  | 'pendente'
  | 'classificado'
  | 'sem_texto'
  | 'protegido'
  | 'layout_desconhecido'
  | 'empresa_nao_cadastrada'
  | 'ignorado'
  | 'erro';

export interface CofreJob {
  id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  fase: 'mapeando' | 'lendo' | null;
  total_pastas: number;
  total_arquivos: number;
  total_pdfs: number;
  avaliados: number;
  processados: number;
  classificados: number;
  ignorados: number;
  erros: number;
  mensagem: string | null;
  iniciado_em: string | null;
  finalizado_em: string | null;
}

export interface CofreStatus {
  conectado: boolean;
  pasta_raiz: string | null;
  job: CofreJob | null;
  resumo: Record<string, number>;
  total: number;
}

export interface CofreArquivo {
  id: number;
  nome: string;
  pasta_caminho: string | null;
  status: CofreStatusArquivo;
  tipo_documento: string | null;
  cnpj: string | null;
  razao_social: string | null;
  empresa_id: number | null;
  empresa_nome: string | null;
  periodo: string | null;
  tamanho: number | null;
  texto_chars: number | null;
  documento_fiscal_id: number | null;
  pendencias: string[];
  erro: string | null;
  modified_time: string | null;
}

export interface CofreArquivos {
  items: CofreArquivo[];
  total: number;
  page: number;
  page_size: number;
}
