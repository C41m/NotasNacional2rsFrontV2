// src/app/components/company-form/company-form.component.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { PasswordModule } from 'primeng/password';
import { FileUploadModule, FileSelectEvent } from 'primeng/fileupload';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import {
  CarteiraFields,
  Company,
  CompanyCreate,
  CompanyCreated,
  CompanyUpdate,
  StatusCarteira
} from '../../models/company.model';
import { isValidCnpj, formatCnpj } from '../../shared/format';

@Component({
  selector: 'app-company-form',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    RouterLink,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    DatePickerModule,
    PasswordModule,
    FileUploadModule,
    DialogModule,
    MessageModule,
    SkeletonModule,
    TooltipModule
  ],
  templateUrl: './company-form.component.html',
  styleUrl: './company-form.component.css'
})
export class CompanyFormComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  // ── Estado ──────────────────────────────────────────────────────
  readonly nome = signal('');
  readonly cnpj = signal('');
  /** Veio do cofre: depois de cadastrar, volta para a lista do cofre. */
  readonly voltarParaCofre = signal(false);
  readonly idDominio = signal<number | null>(null);
  readonly password = signal('');
  readonly pfxBase64 = signal('');

  // Carteira de clientes — todos opcionais.
  readonly status = signal<StatusCarteira | null>(null);
  readonly segmento = signal('');
  readonly regime = signal('');
  readonly servicos = signal('');
  readonly responsavel = signal('');
  readonly contatoEmail = signal('');
  readonly contatoTelefone = signal('');
  readonly dataInicioContrato = signal<Date | null>(null);
  readonly dataFimContrato = signal<Date | null>(null);
  readonly valorContrato = signal<number | null>(null);
  readonly dataProximoReajuste = signal<Date | null>(null);

  readonly statusOptions: { label: string; value: StatusCarteira }[] = [
    { label: 'Ativo', value: 'ativo' },
    { label: 'Inativo', value: 'inativo' },
    { label: 'Perdido', value: 'perdido' }
  ];

  readonly selectedFileName = signal<string | null>(null);
  readonly currentCertDate = signal<string | null>(null);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly isEdit = signal(false);
  readonly companyId = signal<number | null>(null);
  readonly submitted = signal(false);
  readonly acessoCriado = signal<CompanyCreated | null>(null);
  readonly senhaCopiada = signal(false);

  /** Mostra erro só após blur — evita erro durante colar/digitar. */
  readonly cnpjTouched = signal(false);
  readonly cnpjInvalid = computed(
    () =>
      this.cnpjTouched() &&
      this.cnpj().replace(/\D/g, '').length > 0 &&
      !isValidCnpj(this.cnpj())
  );

  onCnpjBlur(): void {
    this.cnpjTouched.set(true);
  }

  readonly title = computed(() => (this.isEdit() ? 'Editar Empresa' : 'Cadastrar Nova Empresa'));
  readonly subtitle = computed(() =>
    this.isEdit()
      ? 'Atualize as informações da empresa abaixo'
      : 'Preencha os dados para cadastrar uma nova empresa'
  );

  /** No cadastro o certificado e a senha são obrigatórios; na edição, opcionais. */
  readonly certRequired = computed(() => !this.isEdit());

  /** Estado do certificado atual na edição: válido, vencendo ou vencido. */
  readonly certStatus = computed<'valid' | 'expiring' | 'expired' | 'none'>(() => {
    const validade = this.currentCertDate();
    if (!validade) return 'none';
    const validDate = new Date(validade);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    if (validDate < now) return 'expired';
    const diffDays = (validDate.getTime() - now.getTime()) / 86_400_000;
    return diffDays <= 30 ? 'expiring' : 'valid';
  });

  readonly certStatusSeverity = computed(() =>
    this.certStatus() === 'expired' ? 'error' : this.certStatus() === 'expiring' ? 'warn' : 'success'
  );

  readonly certStatusLabel = computed(() =>
    this.certStatus() === 'expired'
      ? 'Certificado vencido'
      : this.certStatus() === 'expiring'
        ? 'Certificado vencendo'
        : 'Certificado vigente'
  );

  /** PFX e senha formam um par: se um for enviado, o outro é obrigatório. */
  readonly certPairInvalid = computed(
    () => Boolean(this.pfxBase64()) !== Boolean(this.password())
  );

  readonly certPairError = computed(() => {
    if (!this.certPairInvalid()) return '';
    if (this.pfxBase64() && !this.password()) return 'Informe a senha do arquivo PFX selecionado.';
    return 'Selecione o arquivo PFX do certificado.';
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEdit.set(true);
      this.companyId.set(Number(id));
      this.loadCompany(Number(id));
    } else {
      this.isEdit.set(false);
      // Vindo do cofre: CNPJ e razão social já lidos do PDF.
      const cnpj = this.route.snapshot.queryParamMap.get('cnpj');
      const nome = this.route.snapshot.queryParamMap.get('nome');
      if (cnpj) this.cnpj.set(formatCnpj(cnpj));
      if (nome) this.nome.set(nome);
      this.voltarParaCofre.set(Boolean(cnpj || nome));
    }
  }

  private loadCompany(id: number): void {
    this.loading.set(true);
    this.api.getCompany(id).subscribe({
      next: (company: Company) => {
        this.nome.set(company.nome);
        this.cnpj.set(formatCnpj(company.cnpj));
        this.idDominio.set(company.id_dominio ?? null);
        this.currentCertDate.set(company.validade_cert ?? null);
        this.status.set(company.status ?? null);
        this.segmento.set(company.segmento ?? '');
        this.regime.set(company.regime ?? '');
        this.servicos.set(company.servicos ?? '');
        this.responsavel.set(company.responsavel ?? '');
        this.contatoEmail.set(company.contato_email ?? '');
        this.contatoTelefone.set(company.contato_telefone ?? '');
        this.dataInicioContrato.set(this.parseDataIso(company.data_inicio_contrato));
        this.dataFimContrato.set(this.parseDataIso(company.data_fim_contrato));
        this.valorContrato.set(company.valor_contrato ?? null);
        this.dataProximoReajuste.set(this.parseDataIso(company.data_proximo_reajuste));
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  onCnpjInput(value: string): void {
    const digits = value.replace(/\D/g, '').slice(0, 14);
    // Máscara progressiva: 00 → 00.0 → 00.000 → 00.000.000 → 00.000.000/0000 → 00.000.000/0000-00
    let masked = digits;
    if (digits.length > 2) masked = digits.slice(0, 2) + '.' + digits.slice(2);
    if (digits.length > 5) masked = digits.slice(0, 2) + '.' + digits.slice(2, 5) + '.' + digits.slice(5);
    if (digits.length > 8) masked = digits.slice(0, 2) + '.' + digits.slice(2, 5) + '.' + digits.slice(5, 8) + '/' + digits.slice(8);
    if (digits.length > 12) masked = digits.slice(0, 2) + '.' + digits.slice(2, 5) + '.' + digits.slice(5, 8) + '/' + digits.slice(8, 12) + '-' + digits.slice(12);
    this.cnpj.set(masked);
  }

  onFileSelect(event: FileSelectEvent): void {
    const file = event.files?.[0];
    if (!file) return;

    this.selectedFileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // DataURL → base64 puro (o backend espera o base64, sem o prefixo).
      this.pfxBase64.set(result.split(',')[1] ?? '');
    };
    reader.readAsDataURL(file);
  }

  clearFile(): void {
    // No v22 o `onClear` emite `void` — não há objeto de evento para inspecionar.
    this.selectedFileName.set(null);
    this.pfxBase64.set('');
  }

  /** Converte "YYYY-MM-DD" da API em Date local (sem deslocar fuseau). */
  private parseDataIso(valor?: string | null): Date | null {
    if (!valor) return null;
    const [ano, mes, dia] = valor.slice(0, 10).split('-').map(Number);
    if (!ano || !mes || !dia) return null;
    return new Date(ano, mes - 1, dia);
  }

  private dataParaIso(data: Date | null): string | null {
    if (!data || Number.isNaN(data.getTime())) return null;
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  private textoOuNull(valor: string): string | null {
    const limpo = valor.trim();
    return limpo ? limpo : null;
  }

  /** Campos da carteira prontos para criar/atualizar (vazios viram null). */
  private carteiraPayload(): CarteiraFields {
    return {
      status: this.status(),
      segmento: this.textoOuNull(this.segmento()),
      regime: this.textoOuNull(this.regime()),
      servicos: this.textoOuNull(this.servicos()),
      responsavel: this.textoOuNull(this.responsavel()),
      contato_email: this.textoOuNull(this.contatoEmail()),
      contato_telefone: this.textoOuNull(this.contatoTelefone()),
      data_inicio_contrato: this.dataParaIso(this.dataInicioContrato()),
      data_fim_contrato: this.dataParaIso(this.dataFimContrato()),
      valor_contrato: this.valorContrato(),
      data_proximo_reajuste: this.dataParaIso(this.dataProximoReajuste())
    };
  }

  isFormValid(): boolean {
    if (!this.nome().trim() || !this.cnpj().trim()) return false;
    if (!isValidCnpj(this.cnpj())) return false;
    if (this.certRequired()) {
      if (!this.pfxBase64() || !this.password()) return false;
    }
    if (this.certPairInvalid()) return false;
    return true;
  }

  submit(): void {
    this.submitted.set(true);

    if (!this.isFormValid()) {
      this.toast.warn('Verifique os campos destacados antes de salvar.', 'Formulário inválido');
      return;
    }

    this.saving.set(true);

    if (this.isEdit() && this.companyId() !== null) {
      const updateData: CompanyUpdate = {
        nome: this.nome().trim(),
        ...this.carteiraPayload()
      };
      if (this.idDominio() !== null) updateData.id_dominio = this.idDominio()!;
      if (this.pfxBase64()) updateData.pfx_base64 = this.pfxBase64();
      if (this.password()) updateData.password = this.password();

      this.api.updateCompany(this.companyId()!, updateData).subscribe({
        next: () => {
          this.toast.success('Empresa atualizada com sucesso!', 'Sucesso');
          this.router.navigate(['/companies']);
        },
        error: () => this.saving.set(false)
      });
    } else {
      const createData: CompanyCreate = {
        nome: this.nome().trim(),
        cnpj: this.cnpj(),
        pfx_base64: this.pfxBase64(),
        password: this.password(),
        ...this.carteiraPayload()
      };
      if (this.idDominio() !== null) createData.id_dominio = this.idDominio()!;

      this.api.createCompany(createData).subscribe({
        next: criada => {
          this.saving.set(false);
          this.senhaCopiada.set(false);
          this.acessoCriado.set(criada);
          this.toast.success('Empresa cadastrada com sucesso!', 'Sucesso');
        },
        error: () => this.saving.set(false)
      });
    }
  }
  copiarSenhaAcesso(): void {
    const senha = this.acessoCriado()?.temporary_password;
    if (!senha || !navigator.clipboard) return;
    navigator.clipboard.writeText(senha).then(() => {
      this.senhaCopiada.set(true);
      setTimeout(() => this.senhaCopiada.set(false), 2500);
    }).catch(() => {});
  }

  concluirCadastro(): void {
    this.acessoCriado.set(null);
    this.router.navigate([this.voltarParaCofre() ? '/cofre' : '/companies']);
  }

  fecharAcessoCriado(visivel: boolean): void {
    if (!visivel) this.concluirCadastro();
  }

  // ── Helpers de template ─────────────────────────────────────────
  readonly isValidCnpj = isValidCnpj;
  readonly formatCnpj = formatCnpj;
}
