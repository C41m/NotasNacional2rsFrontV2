export type TicketStatus = 'aberta' | 'em_atendimento' | 'respondida' | 'encerrada';

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  aberta: 'Aberta',
  em_atendimento: 'Em atendimento',
  respondida: 'Respondida',
  encerrada: 'Encerrada'
};

export type TicketTipo = 'duvida' | 'emissao_nfse';

export const TICKET_TIPO_LABELS: Record<TicketTipo, string> = {
  duvida: 'Dúvida',
  emissao_nfse: 'Emissão NFS-e'
};

export interface TicketAnexo {
  id: number;
  nome_original: string;
  content_type: string;
  tamanho: number;
  created_at: string;
}

export interface TicketMensagem {
  autor_id: number;
  autor_nome: string | null;
  corpo: string;
  created_at: string;
  anexos: TicketAnexo[];
}

export interface SolicitacaoEmissao {
  tomador_tipo: 'PJ' | 'PF';
  tomador_documento: string;
  tomador_nome: string;
  tomador_im: string | null;
  tomador_email: string | null;
  tomador_telefone: string | null;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string;
  descricao_servico: string;
  valor_servico: number;
  competencia: string;
  municipio_prestacao: string | null;
  uf_prestacao: string | null;
  iss_retido: boolean | null;
  observacoes: string | null;
}

export interface Solicitacao {
  public_id: string;
  empresa_id: number;
  empresa_nome: string | null;
  assunto: string;
  tipo: TicketTipo;
  status: TicketStatus;
  criado_por_id: number;
  criado_por_nome: string | null;
  created_at: string;
  updated_at: string;
  nao_lidas: boolean;
  ultima_mensagem_em: string | null;
}

export interface SolicitacaoDetalhe extends Solicitacao {
  /** Próximos estados permitidos ao perfil logado, calculados pelo backend. */
  acoes: TicketStatus[];
  mensagens: TicketMensagem[];
  emissao: SolicitacaoEmissao | null;
  /** Já existe resposta interna com PDF/XML da nota. */
  nota_entregue: boolean;
}

export interface TomadorSugestao {
  tomador_tipo: 'PJ' | 'PF';
  tomador_documento: string;
  tomador_nome: string;
  tomador_im: string | null;
  total_notas: number;
  ultima_emissao: string | null;
  ultima_descricao_servico: string | null;
  ultimo_codigo_servico: string | null;
  aliquota_iss: number | null;
  iss_retido: boolean | null;
}

/** Payload do pedido de emissão — valor e competência já normalizados. */
export interface SolicitacaoEmissaoCreate {
  tomador_tipo: 'PJ' | 'PF';
  tomador_documento: string;
  tomador_nome: string;
  tomador_im?: string | null;
  tomador_email?: string | null;
  tomador_telefone?: string | null;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string | null;
  bairro: string;
  municipio: string;
  uf: string;
  descricao_servico: string;
  valor_servico: number;
  competencia: string;
  municipio_prestacao?: string | null;
  uf_prestacao?: string | null;
  iss_retido?: boolean | null;
  observacoes?: string | null;
}
