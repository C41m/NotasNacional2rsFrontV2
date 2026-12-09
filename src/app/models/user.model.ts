// src/app/models/user.model.ts

/** Usuários internos (admin/funcionario). Contas de empresa são geridas em Empresas. */
export type UsuarioPerfil = 'admin' | 'funcionario';

export interface UsuarioInterno {
  id: number;
  role: UsuarioPerfil;
  nome: string;
  email: string | null;
  username: string | null;
  cnpj: string | null;
  company_id: number | null;
  must_change_password: boolean;
  is_active: boolean;
  created_at: string;
}

export interface FuncionarioCreate {
  nome: string;
  username: string;
  password: string;
}

export interface UsuarioUpdate {
  nome?: string;
  username?: string;
  is_active?: boolean;
}

export interface TemporaryPasswordOut {
  temporary_password: string;
}
