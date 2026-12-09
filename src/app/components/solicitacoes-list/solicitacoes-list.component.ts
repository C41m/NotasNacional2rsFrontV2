import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { TicketService } from '../../services/ticket.service';
import {
  Solicitacao,
  SolicitacaoEmissaoCreate,
  TicketStatus,
  TicketTipo,
  TICKET_STATUS_LABELS,
  TICKET_TIPO_LABELS,
  TomadorSugestao
} from '../../models/ticket.model';
import {
  formatDateTime,
  formatDocumento,
  isValidCnpj,
  isValidCpf
} from '../../shared/format';
import { UpdatingStripComponent } from '../../shared/updating-strip/updating-strip.component';

interface SelectOption {
  label: string;
  value: string | number | null;
}

interface ViaCepResposta {
  erro?: boolean;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

@Component({
  selector: 'app-solicitacoes-list',
  standalone: true,
  imports: [
    FormsModule,
    AutoCompleteModule,
    ButtonModule,
    DatePickerModule,
    IconFieldModule,
    InputIconModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    TagModule,
    UpdatingStripComponent
  ],
  templateUrl: './solicitacoes-list.component.html',
  styleUrl: './solicitacoes-list.component.css'
})
export class SolicitacoesListComponent implements OnInit {
  private readonly tickets = inject(TicketService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly podeCriar = computed(() => this.auth.currentUser()?.role === 'empresa');
  readonly ehInterno = computed(() => {
    const role = this.auth.currentUser()?.role;
    return role === 'admin' || role === 'funcionario';
  });

  readonly loading = signal(true);
  readonly erro = signal('');
  readonly items = signal<Solicitacao[]>([]);
  readonly atualizando = computed(() => this.loading() && this.items().length > 0);
  readonly total = signal(0);

  // Paginação/ordenação do servidor (padrão lazy das demais listagens).
  readonly first = signal(0);
  readonly rows = signal(20);
  readonly sortField = signal('created_at');
  readonly sortOrder = signal(-1);

  readonly page = computed(() => Math.floor(this.first() / this.rows()) + 1);

  // Filtros são propriedades simples: o p-select escreve via ngModel e o
  // "Filtrar" lê o valor já atualizado (sem depender da ordem dos eventos).
  status: string | null = null;
  tipoFiltro: TicketTipo | null = null;
  readonly busca = signal('');
  empresaFiltro: number | null = null;

  // Formulário de criação.
  readonly tipoSolicitacao = signal<TicketTipo>('duvida');
  readonly assunto = signal('');
  readonly corpo = signal('');
  readonly limiteCorpo = 2000;
  readonly criando = signal(false);
  readonly enviando = signal(false);

  // Dados estruturados da emissão de NFS-e.
  readonly tipoTomador = signal<'PJ' | 'PF'>('PJ');
  readonly documento = signal('');
  readonly nomeTomador = signal('');
  readonly tomadorIm = signal('');
  readonly tomadorEmail = signal('');
  readonly tomadorTelefone = signal('');
  readonly cep = signal('');
  readonly logradouro = signal('');
  readonly numero = signal('');
  readonly complemento = signal('');
  readonly bairro = signal('');
  readonly municipio = signal('');
  readonly uf = signal('');
  readonly descricao = signal('');
  readonly valor = signal<number | null>(null);
  readonly competencia = signal<Date | null>(new Date());
  readonly municipioPrestacao = signal('');
  readonly ufPrestacao = signal('');
  readonly issRetido = signal<boolean | null>(null);
  readonly observacoes = signal('');
  readonly buscandoCep = signal(false);
  readonly cepErro = signal('');

  readonly sugestoes = signal<TomadorSugestao[]>([]);
  readonly sugestaoSelecionada = signal<TomadorSugestao | null>(null);
  readonly buscandoTomadores = signal(false);
  private sugestaoSeq = 0;

  readonly tipoOptions = [
    { label: 'Dúvidas Gerais', value: 'duvida' as TicketTipo },
    { label: 'Solicitar Emissão de Nota Fiscal', value: 'emissao_nfse' as TicketTipo }
  ];
  readonly tipoTomadorOptions = [
    { label: 'Pessoa jurídica (CNPJ)', value: 'PJ' as const },
    { label: 'Pessoa física (CPF)', value: 'PF' as const }
  ];
  readonly issOptions = [
    { label: 'Definir na emissão', value: null },
    { label: 'Não retido', value: false },
    { label: 'Retido pelo tomador', value: true }
  ];

  readonly tipoLabels = TICKET_TIPO_LABELS;
  readonly statusLabels = TICKET_STATUS_LABELS;

  readonly documentoDigitos = computed(() => this.apenasDigitos(this.documento()));
  readonly documentoValido = computed(() =>
    this.tipoTomador() === 'PJ'
      ? isValidCnpj(this.documento())
      : isValidCpf(this.documento())
  );
  readonly documentoInvalido = computed(() => {
    const esperado = this.tipoTomador() === 'PJ' ? 14 : 11;
    return (
      this.documentoDigitos().length === esperado && !this.documentoValido()
    );
  });
  readonly emailInvalido = computed(() => {
    const email = this.tomadorEmail().trim();
    return email.length > 0 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  });
  readonly telefoneInvalido = computed(() => {
    const digitos = this.apenasDigitos(this.tomadorTelefone());
    return digitos.length > 0 && (digitos.length < 10 || digitos.length > 11);
  });
  readonly podeEnviarEmissao = computed(() => {
    return (
      this.documentoValido() &&
      this.nomeTomador().trim().length >= 2 &&
      this.apenasDigitos(this.cep()).length === 8 &&
      this.logradouro().trim().length >= 2 &&
      this.numero().trim().length >= 1 &&
      this.bairro().trim().length >= 1 &&
      this.municipio().trim().length >= 2 &&
      /^[A-Za-z]{2}$/.test(this.uf().trim()) &&
      this.descricao().trim().length >= 5 &&
      (this.valor() ?? 0) > 0 &&
      this.competencia() !== null &&
      !this.emailInvalido() &&
      !this.telefoneInvalido() &&
      !this.enviando()
    );
  });

  /** Mesmas regras do backend para dúvida: assunto >= 3 e mensagem >= 1. */
  readonly podeEnviar = computed(() => {
    if (this.tipoSolicitacao() === 'duvida') {
      return (
        this.assunto().trim().length >= 3 &&
        this.corpo().trim().length >= 1 &&
        !this.enviando()
      );
    }
    return this.podeEnviarEmissao();
  });

  arquivos: File[] = [];
  private readonly arquivoInput = viewChild<ElementRef<HTMLInputElement>>('arquivoInput');

  readonly formatDateTime = formatDateTime;

  statusLabel(status: string): string {
    return TICKET_STATUS_LABELS[status as TicketStatus] ?? status;
  }

  tipoLabel(tipo: TicketTipo): string {
    return TICKET_TIPO_LABELS[tipo] ?? tipo;
  }

  readonly statuses = Object.keys(TICKET_STATUS_LABELS) as TicketStatus[];

  readonly statusOptions = computed((): SelectOption[] => [
    { label: 'Todos os status', value: null },
    ...[...new Set(this.items().map(i => i.status))]
      .map(status => ({ label: TICKET_STATUS_LABELS[status], value: status }))
  ]);

  readonly tipoFiltroOptions: SelectOption[] = [
    { label: 'Todos os tipos', value: null },
    { label: 'Dúvidas', value: 'duvida' },
    { label: 'Emissão NFS-e', value: 'emissao_nfse' }
  ];

  readonly empresasOptions = computed((): SelectOption[] => [
    { label: 'Todas as empresas', value: null },
    ...[...new Map(this.items().map(i => [i.empresa_id, i.empresa_nome ?? '—']))]
      .map(([id, nome]) => ({ label: nome, value: id }))
  ]);

  // Mapeia o campo da coluna para o parâmetro `ordenar_por` do backend.
  private static readonly ORDENACAO_API: Record<string, string> = {
    public_id: 'public_id',
    assunto: 'assunto',
    tipo: 'tipo',
    empresa_nome: 'empresa',
    status: 'status',
    ultima_mensagem_em: 'ultima_mensagem',
    created_at: 'created_at'
  };

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading.set(true);
    this.erro.set('');
    const ordenarPor = SolicitacoesListComponent.ORDENACAO_API[this.sortField()] ?? 'created_at';
    this.tickets
      .listar({
        status: this.status || undefined,
        tipo: this.tipoFiltro ?? undefined,
        busca: this.busca() || undefined,
        empresaId: this.empresaFiltro ?? undefined,
        page: this.page(),
        pageSize: this.rows(),
        ordenarPor,
        direcao: this.sortOrder() === 1 ? 'asc' : 'desc'
      })
      .subscribe({
        next: res => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.loading.set(false);
        },
        error: () => {
          this.erro.set('Não foi possível carregar as solicitações.');
          this.loading.set(false);
        }
      });
  }

  /**
   * p-table [lazy] dispara este evento a cada mudança de página, ordenação
   * ou tamanho de página — uma requisição por evento, pois o backend pagina.
   */
  onLazyLoad(event: unknown): void {
    const e = event as { first?: number; rows?: number; sortField?: string | ((a: unknown, b: unknown) => number); sortOrder?: number | null };
    const first = e.first ?? 0;
    const rows = e.rows ?? 20;
    const sortField = typeof e.sortField === 'string' ? e.sortField : this.sortField();
    const sortOrder = e.sortOrder ?? this.sortOrder();
    const changed =
      first !== this.first() ||
      rows !== this.rows() ||
      sortField !== this.sortField() ||
      sortOrder !== this.sortOrder();
    if (!changed) return;
    this.first.set(first);
    this.rows.set(rows);
    this.sortField.set(sortField);
    this.sortOrder.set(sortOrder);
    this.carregar();
  }

  aplicarFiltros(): void {
    this.first.set(0);
    this.carregar();
  }

  abrir(publicId: string): void {
    this.router.navigate(['/solicitacoes', publicId]);
  }

  nova(): void {
    if (this.criando()) {
      this.criando.set(false);
      return;
    }
    this.limparFormulario();
    this.criando.set(true);
  }

  mudarTipo(tipo: TicketTipo): void {
    this.tipoSolicitacao.set(tipo);
    this.erro.set('');
    if (tipo === 'duvida') {
      this.sugestoes.set([]);
      this.cepErro.set('');
    }
  }

  // ----- Dúvida -----

  get corpoLength(): number {
    return this.corpo().length;
  }

  // ----- Emissão -----

  aoMudarTipoTomador(tipo: 'PJ' | 'PF'): void {
    this.tipoTomador.set(tipo);
    this.documento.set(this.mascararDocumento(this.documento(), tipo));
    if (this.sugestaoSelecionada()?.tomador_tipo !== tipo) {
      this.sugestaoSelecionada.set(null);
    }
  }

  onDocumento(valor: string): void {
    this.documento.set(this.mascararDocumento(valor, this.tipoTomador()));
    const digitos = this.apenasDigitos(valor);
    const esperado = this.tipoTomador() === 'PJ' ? 14 : 11;
    if (digitos.length === esperado) this.buscarDocumentoExato();
  }

  onDocumentoBlur(): void {
    const digitos = this.apenasDigitos(this.documento());
    const esperado = this.tipoTomador() === 'PJ' ? 14 : 11;
    if (digitos.length === esperado) this.buscarDocumentoExato();
  }

  private buscarDocumentoExato(): void {
    const digitos = this.apenasDigitos(this.documento());
    this.tickets.sugerirTomadores(digitos).subscribe({
      next: lista => {
        const exato = lista.find(item => item.tomador_documento === digitos);
        if (exato && !this.nomeTomador().trim()) this.selecionarTomador(exato);
      },
      error: () => {}
    });
  }

  buscarTomadores(event: { query: string }): void {
    const termo = event.query ?? '';
    const seq = ++this.sugestaoSeq;
    this.buscandoTomadores.set(true);
    this.tickets.sugerirTomadores(termo).subscribe({
      next: lista => {
        // Evita que a resposta de um termo antigo sobrescreva a busca atual.
        if (seq !== this.sugestaoSeq) return;
        this.sugestoes.set(lista);
        this.buscandoTomadores.set(false);
      },
      error: () => {
        if (seq !== this.sugestaoSeq) return;
        this.sugestoes.set([]);
        this.buscandoTomadores.set(false);
      }
    });
  }

  aoMudarSugestao(valor: TomadorSugestao | string | null): void {
    this.sugestaoSelecionada.set(
      valor !== null && typeof valor === 'object' ? valor : null
    );
  }

  selecionarTomador(sugestao: TomadorSugestao): void {
    this.sugestaoSelecionada.set(sugestao);
    this.tipoTomador.set(sugestao.tomador_tipo);
    this.documento.set(
      formatDocumento(sugestao.tomador_documento, sugestao.tomador_tipo)
    );
    this.nomeTomador.set(sugestao.tomador_nome);
    this.tomadorIm.set(sugestao.tomador_im ?? '');
    if (!this.descricao().trim() && sugestao.ultima_descricao_servico) {
      this.descricao.set(sugestao.ultima_descricao_servico);
    }
    if (this.issRetido() === null && sugestao.iss_retido !== null) {
      this.issRetido.set(sugestao.iss_retido);
    }
  }

  onCep(valor: string): void {
    this.cep.set(this.mascararCep(valor));
    this.cepErro.set('');
  }

  buscarCep(): void {
    const digitos = this.apenasDigitos(this.cep());
    if (digitos.length !== 8) return;
    this.buscandoCep.set(true);
    this.cepErro.set('');
    fetch(`https://viacep.com.br/ws/${digitos}/json/`)
      .then(resposta => (resposta.ok ? resposta.json() : Promise.reject()))
      .then((dados: ViaCepResposta) => {
        if (dados.erro) {
          this.cepErro.set('CEP não encontrado. Confira o número.');
          return;
        }
        if (dados.logradouro) this.logradouro.set(dados.logradouro);
        if (dados.bairro) this.bairro.set(dados.bairro);
        if (dados.localidade) this.municipio.set(dados.localidade);
        if (dados.uf) this.uf.set(dados.uf.toUpperCase());
      })
      .catch(() => {
        this.cepErro.set('Não foi possível consultar o CEP. Preencha o endereço manualmente.');
      })
      .finally(() => this.buscandoCep.set(false));
  }

  onTelefone(valor: string): void {
    this.tomadorTelefone.set(this.mascararTelefone(valor));
  }

  onUf(valor: string): void {
    this.uf.set(valor.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase());
  }

  onUfPrestacao(valor: string): void {
    this.ufPrestacao.set(valor.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase());
  }

  abrirArquivos(): void {
    this.arquivoInput()?.nativeElement.click();
  }

  onArquivos(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.arquivos = Array.from(input.files ?? []);
  }

  removerArquivo(indice: number): void {
    this.arquivos = this.arquivos.filter((_, i) => i !== indice);
    const input = this.arquivoInput()?.nativeElement;
    if (input) input.value = '';
  }

  enviar(): void {
    if (!this.podeEnviar()) return;
    if (this.tipoSolicitacao() === 'duvida') {
      this.criarDuvida();
      return;
    }
    this.criarEmissao();
  }

  private criarDuvida(): void {
    this.enviando.set(true);
    this.tickets.criar(this.assunto().trim(), this.corpo().trim(), this.arquivos).subscribe({
      next: item => {
        this.finalizarCriacao(item.public_id, 'Solicitação criada.');
      },
      error: () => {
        this.enviando.set(false);
        this.erro.set('Não foi possível criar a solicitação.');
      }
    });
  }

  private criarEmissao(): void {
    const payload = this.payloadEmissao();
    if (!payload) return;
    this.enviando.set(true);
    this.tickets.criarEmissao(payload, this.arquivos).subscribe({
      next: item => {
        this.finalizarCriacao(item.public_id, 'Solicitação de emissão criada.');
      },
      error: () => {
        this.enviando.set(false);
        this.erro.set('Não foi possível criar a solicitação de emissão.');
      }
    });
  }

  private payloadEmissao(): SolicitacaoEmissaoCreate | null {
    const competencia = this.mesParaYYYYMM(this.competencia());
    if (!competencia) return null;
    const opcional = (valor: string): string | null => {
      const texto = valor.trim();
      return texto ? texto : null;
    };
    return {
      tomador_tipo: this.tipoTomador(),
      tomador_documento: this.apenasDigitos(this.documento()),
      tomador_nome: this.nomeTomador().trim(),
      tomador_im: opcional(this.tomadorIm()),
      tomador_email: opcional(this.tomadorEmail()),
      tomador_telefone: opcional(this.apenasDigitos(this.tomadorTelefone())) || null,
      cep: this.apenasDigitos(this.cep()),
      logradouro: this.logradouro().trim(),
      numero: this.numero().trim(),
      complemento: opcional(this.complemento()),
      bairro: this.bairro().trim(),
      municipio: this.municipio().trim(),
      uf: this.uf().trim().toUpperCase(),
      descricao_servico: this.descricao().trim(),
      valor_servico: this.valor() ?? 0,
      competencia,
      municipio_prestacao: opcional(this.municipioPrestacao()),
      uf_prestacao: opcional(this.ufPrestacao().trim().toUpperCase()),
      iss_retido: this.issRetido(),
      observacoes: opcional(this.observacoes())
    };
  }

  private finalizarCriacao(publicId: string, mensagem: string): void {
    this.enviando.set(false);
    this.criando.set(false);
    this.limparFormulario();
    this.toast.success(mensagem, 'Solicitações');
    this.abrir(publicId);
  }

  private limparFormulario(): void {
    this.tipoSolicitacao.set('duvida');
    this.assunto.set('');
    this.corpo.set('');
    this.arquivos = [];
    this.erro.set('');
    this.sugestoes.set([]);
    this.sugestaoSelecionada.set(null);
    this.tipoTomador.set('PJ');
    this.documento.set('');
    this.nomeTomador.set('');
    this.tomadorIm.set('');
    this.tomadorEmail.set('');
    this.tomadorTelefone.set('');
    this.cep.set('');
    this.logradouro.set('');
    this.numero.set('');
    this.complemento.set('');
    this.bairro.set('');
    this.municipio.set('');
    this.uf.set('');
    this.descricao.set('');
    this.valor.set(null);
    this.competencia.set(new Date());
    this.municipioPrestacao.set('');
    this.ufPrestacao.set('');
    this.issRetido.set(null);
    this.observacoes.set('');
    this.cepErro.set('');
  }

  private apenasDigitos(valor: string): string {
    return (valor || '').replace(/\D/g, '');
  }

  private mascararDocumento(valor: string, tipo: 'PJ' | 'PF'): string {
    const digitos = this.apenasDigitos(valor).slice(0, tipo === 'PJ' ? 14 : 11);
    if (tipo === 'PF') {
      if (digitos.length <= 3) return digitos;
      if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
      if (digitos.length <= 9) {
        return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
      }
      return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
    }
    if (digitos.length <= 2) return digitos;
    if (digitos.length <= 5) return `${digitos.slice(0, 2)}.${digitos.slice(2)}`;
    if (digitos.length <= 8) {
      return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5)}`;
    }
    if (digitos.length <= 12) {
      return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8)}`;
    }
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
  }

  private mascararCep(valor: string): string {
    const digitos = this.apenasDigitos(valor).slice(0, 8);
    return digitos.length > 5
      ? `${digitos.slice(0, 5)}-${digitos.slice(5)}`
      : digitos;
  }

  private mascararTelefone(valor: string): string {
    const digitos = this.apenasDigitos(valor).slice(0, 11);
    if (digitos.length <= 2) return digitos;
    if (digitos.length <= 6) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    }
    if (digitos.length <= 10) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    }
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }

  private mesParaYYYYMM(data: Date | null): string {
    if (!data) return '';
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
  }
}
