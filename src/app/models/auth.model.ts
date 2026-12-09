export type UserRole = 'admin' | 'funcionario' | 'empresa';

export interface CurrentUser {
  id: number;
  role: UserRole;
  nome: string;
  email: string | null;
  username: string | null;
  cnpj: string | null;
  company_id: number | null;
  must_change_password: boolean;
  is_active: boolean;
  created_at: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}
