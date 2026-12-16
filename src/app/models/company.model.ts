// src/app/models/company.model.ts

export type StatusCarteira = 'ativo' | 'inativo' | 'perdido';

export interface Company {
  id: number;
  nome: string;
  cnpj: string;
  created_at: string;
  updated_at: string;
  validade_cert?: string | null;
  id_dominio?: number | null;
  /** Situação do login do cliente (vem da lista de empresas). */
  has_access?: boolean;
  access_active?: boolean | null;
  access_must_change_password?: boolean | null;
  // Carteira de clientes (todos opcionais).
  status?: StatusCarteira | null;
  segmento?: string | null;
  regime?: string | null;
  servicos?: string | null;
  responsavel?: string | null;
  contato_email?: string | null;
  contato_telefone?: string | null;
  data_inicio_contrato?: string | null;
  data_fim_contrato?: string | null;
  valor_contrato?: number | null;
  data_proximo_reajuste?: string | null;
}

export interface CarteiraFields {
  status?: StatusCarteira | null;
  segmento?: string | null;
  regime?: string | null;
  servicos?: string | null;
  responsavel?: string | null;
  contato_email?: string | null;
  contato_telefone?: string | null;
  data_inicio_contrato?: string | null;
  data_fim_contrato?: string | null;
  valor_contrato?: number | null;
  data_proximo_reajuste?: string | null;
}

export interface CompanyCreate extends CarteiraFields {
  nome: string;
  cnpj: string;
  pfx_base64: string;
  password: string;
  id_dominio?: number;
}

export interface CompanyUpdate extends CarteiraFields {
  nome?: string;
  pfx_base64?: string;
  password?: string;
  id_dominio?: number;
}

export interface CarteiraGrupo {
  nome: string;
  total: number;
}

export interface CarteiraMes {
  mes: string;
  total: number;
}

export interface CarteiraResumo {
  total: number;
  ativos: number;
  inativos: number;
  perdidos: number;
  sem_status: number;
  receita_ativa: number;
  por_segmento: CarteiraGrupo[];
  por_regime: CarteiraGrupo[];
  novos_por_mes: CarteiraMes[];
  perdidos_por_mes: CarteiraMes[];
}

/** Criação de empresa devolve a senha provisória do login do cliente. */
export interface CompanyCreated extends Company {
  temporary_password: string;
}

export interface CompanyAccess {
  has_access: boolean;
  user_id: number | null;
  login: string | null;
  is_active: boolean | null;
  must_change_password: boolean | null;
  created_at: string | null;
}

export interface CompanyAccessPassword {
  user_id: number;
  login: string;
  temporary_password: string;
}
