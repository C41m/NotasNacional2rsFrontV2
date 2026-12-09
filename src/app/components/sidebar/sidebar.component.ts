// src/app/components/sidebar/sidebar.component.ts
import { Component, HostListener, OnDestroy, OnInit, computed, inject, output, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { BadgeModule } from 'primeng/badge';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';

export interface NavItem {
  label: string;
  path: string;
  icon: string;
  /** Item visível apenas para admin; o backend também exige o papel. */
  adminOnly?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const GRUPOS_INTERNOS: NavGroup[] = [
  {
    label: 'Notas',
    items: [
      { label: 'Visão Geral', path: '/notas/visao-geral', icon: 'pi pi-chart-bar' },
      { label: 'Notas Salvas', path: '/notas', icon: 'pi pi-file' },
      { label: 'Empresas', path: '/companies', icon: 'pi pi-building' },
      { label: 'Download NFSe', path: '/download', icon: 'pi pi-download' },
      { label: 'Downloads Ativos', path: '/batches', icon: 'pi pi-sync' }
    ]
  },
  {
    label: 'Documentos',
    items: [
      { label: 'Cofre de documentos', path: '/cofre', icon: 'pi pi-box', adminOnly: true }
    ]
  },
  {
    label: 'Análises',
    items: [
      { label: 'Análise por empresa', path: '/analise/empresa', icon: 'pi pi-chart-line' }
    ]
  },
  {
    label: 'Atendimento',
    items: [{ label: 'Solicitações', path: '/solicitacoes', icon: 'pi pi-inbox' }]
  },
  {
    label: 'Administração',
    items: [
      { label: 'Usuários', path: '/usuarios', icon: 'pi pi-users' },
      { label: 'Configurações', path: '/configuracoes', icon: 'pi pi-cog', adminOnly: true }
    ]
  }
];

const GRUPOS_EMPRESA: NavGroup[] = [
  {
    label: 'Empresa',
    items: [
      { label: 'Painel', path: '/painel', icon: 'pi pi-home' },
      { label: 'Solicitações', path: '/solicitacoes', icon: 'pi pi-inbox' }
    ]
  }
];

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, BadgeModule],
  templateUrl: './sidebar.component.html'
})
export class SidebarComponent implements OnInit, OnDestroy {
  /** Emitido ao navegar — o shell fecha a sidebar no mobile. */
  readonly navigate = output<void>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly tickets = inject(TicketService);
  readonly naoLidas = this.tickets.naoLidas;
  readonly envLabel = environment.production ? 'Produção' : 'Desenvolvimento';

  private contadorTimer: ReturnType<typeof setInterval> | null = null;
  private readonly urlAtual = signal(this.router.url.split('?')[0]);

  private readonly openGroups = signal<Set<string>>(
    new Set(['Notas', 'Auditoria', 'Análises', 'Atendimento', 'Administração', 'Empresa'])
  );

  readonly groups = computed(() => {
    const role = this.auth.currentUser()?.role;
    if (role === 'empresa') return GRUPOS_EMPRESA;
    if (role === 'admin' || role === 'funcionario') {
      return GRUPOS_INTERNOS.map(grupo => ({
        ...grupo,
        items: grupo.items.filter(item => !item.adminOnly || role === 'admin')
      })).filter(grupo => grupo.items.length > 0);
    }
    // Sem usuário carregado ainda (antes do /auth/me), não vaza menu interno.
    return [];
  });

  ngOnInit(): void {
    this.atualizarContador();
    this.router.events
      .pipe(filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd))
      .subscribe(evento => {
        this.urlAtual.set(evento.urlAfterRedirects.split('?')[0]);
        this.atualizarContador();
      });
    // Polling leve: a contagem muda quando a outra parte responde, sem push.
    this.contadorTimer = setInterval(() => this.atualizarContador(), 60_000);
  }

  ngOnDestroy(): void {
    if (this.contadorTimer) clearInterval(this.contadorTimer);
  }

  @HostListener('window:focus')
  onFocus(): void {
    this.atualizarContador();
  }

  private atualizarContador(): void {
    if (this.auth.currentUser()) this.tickets.atualizarContadorNaoLidas();
  }

  ehSolicitacoes(path: string): boolean {
    return path === '/solicitacoes';
  }

  /** O acompanhamento de lote vive em /download/:id, mas pertence a "Downloads Ativos". */
  isItemActive(path: string): boolean {
    const url = this.urlAtual();
    if (path === '/batches') return url === '/batches' || url.startsWith('/download/');
    if (path === '/download') return url === '/download';
    if (path === '/companies') {
      return url === '/companies' || url === '/companies/new' || /^\/companies\/\d+\/edit$/.test(url);
    }
    if (path === '/solicitacoes') return url === '/solicitacoes' || /^\/solicitacoes\/[^/]+$/.test(url);
    return url === path;
  }

  badgeValor(total: number): string {
    return total > 99 ? '99+' : String(total);
  }

  rotuloContador(total: number): string {
    return total === 1 ? '1 solicitação não lida' : `${total} solicitações não lidas`;
  }

  isGroupOpen(label: string): boolean {
    return this.openGroups().has(label);
  }

  toggleGroup(label: string): void {
    const next = new Set(this.openGroups());
    if (next.has(label)) {
      next.delete(label);
    } else {
      next.add(label);
    }
    this.openGroups.set(next);
  }
}
