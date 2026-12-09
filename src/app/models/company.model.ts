// src/app/models/company.model.ts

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
}

export interface CompanyCreate {
  nome: string;
  cnpj: string;
  pfx_base64: string;
  password: string;
  id_dominio?: number;
}

export interface CompanyUpdate {
  nome?: string;
  pfx_base64?: string;
  password?: string;
  id_dominio?: number;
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
