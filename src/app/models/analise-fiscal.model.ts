// src/app/models/analise-fiscal.model.ts
export type StatusFiscal =
  | 'sem_pgdas'
  | 'sem_nfse'
  | 'sem_movimento'
  | 'conforme'
  | 'atencao'
  | 'divergente';

export interface AnaliseFiscalCompetencia {
  competencia: string;
  receita_pgdas: number | null;
  receita_nfse: number;
  das: number | null;
  aliquota_efetiva: number | null;
  rbt12: number | null;
  anexo: string | null;
  regime: string | null;
  divergencia: number | null;
  divergencia_pct: number | null;
  status: StatusFiscal;
}

export interface AnaliseFiscalResumo {
  competencias: number;
  com_pgdas: number;
  com_nfse: number;
  receita_declarada: number;
  receita_emitida: number;
  das_total: number;
  carga_tributaria: number | null;
  divergencia_total: number | null;
  divergencia_pct: number | null;
  rbt12_atual: number | null;
  anexo_atual: string | null;
  limite_anual: number;
  consumo_limite: number | null;
}

export interface AnaliseFiscalInsight {
  tipo: 'ok' | 'atencao' | 'alerta' | 'info';
  texto: string;
}

export interface AnaliseFiscal {
  empresa_id: number;
  empresa_nome: string;
  cnpj: string;
  competencias: AnaliseFiscalCompetencia[];
  resumo: AnaliseFiscalResumo;
  insights: AnaliseFiscalInsight[];
}
