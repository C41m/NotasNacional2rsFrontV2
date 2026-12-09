// src/app/models/drive.model.ts
export interface DriveConnection {
  conectado: boolean;
  nome?: string | null;
  auth_type?: string | null;
  root_folder_id?: string | null;
  root_folder_name?: string | null;
  account_email?: string | null;
  last_tested_at?: string | null;
  last_test_ok?: boolean | null;
  last_error?: string | null;
}

export interface DriveTestRequest {
  credentials: Record<string, unknown>;
  root_folder_id: string;
}

export interface DriveTestResult {
  ok: boolean;
  conta: string;
  pasta: { id: string; nome: string };
  resumo: { pastas: number; pdfs: number; outros: number };
  exemplos: string[];
}

export interface DriveSaveRequest extends DriveTestRequest {
  nome?: string;
}
