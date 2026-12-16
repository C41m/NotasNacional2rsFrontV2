// src/app/components/sidebar/sidebar.component.ts
import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  output,
  signal,
  viewChild,
  viewChildren
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { BadgeModule } from 'primeng/badge';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../services/api.service';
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
    label: 'Principal',
    items: [
      { label: 'Visão geral', path: '/notas/visao-geral', icon: 'pi pi-chart-bar' },
      { label: 'Notas salvas', path: '/notas', icon: 'pi pi-file' },
      { label: 'Análise fiscal', path: '/analise/empresa', icon: 'pi pi-chart-line' }
    ]
  },
  {
    label: 'Downloads',
    items: [
      { label: 'Baixar NFSe', path: '/download', icon: 'pi pi-download' },
      { label: 'Em andamento', path: '/batches', icon: 'pi pi-sync' }
    ]
  },
  {
    label: 'Atendimento',
    items: [{ label: 'Solicitações', path: '/solicitacoes', icon: 'pi pi-inbox' }]
  },
  {
    label: 'Documentos',
    items: [
      { label: 'Cofre', path: '/cofre', icon: 'pi pi-box', adminOnly: true }
    ]
  },
  {
    label: 'Administração',
    items: [
      { label: 'Carteira', path: '/carteira', icon: 'pi pi-briefcase' },
      { label: 'Empresas', path: '/companies', icon: 'pi pi-building' },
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
export class SidebarComponent implements OnInit, OnDestroy, AfterViewInit {
  /** Emitido ao navegar — o shell fecha a sidebar no mobile. */
  readonly navigate = output<void>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly tickets = inject(TicketService);
  private readonly api = inject(ApiService);
  readonly naoLidas = this.tickets.naoLidas;
  readonly downloadsAtivos = signal(0);
  readonly envLabel = environment.production ? 'Produção' : 'Desenvolvimento';

  private contadorTimer: ReturnType<typeof setInterval> | null = null;
  private readonly urlAtual = signal(this.router.url.split('?')[0]);

  private readonly navEl = viewChild<ElementRef<HTMLElement>>('nav');
  private readonly navLinks = viewChildren<ElementRef<HTMLAnchorElement>>('navLink');
  readonly pillY = signal(0);
  readonly pillH = signal(0);
  readonly pillVisible = signal(false);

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

  readonly activePath = computed(() => {
    for (const group of this.groups()) {
      for (const item of group.items) {
        if (this.isItemActive(item.path)) return item.path;
      }
    }
    return null;
  });

  ngOnInit(): void {
    this.atualizarContadores();
    this.router.events
      .pipe(filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd))
      .subscribe(evento => {
        this.urlAtual.set(evento.urlAfterRedirects.split('?')[0]);
        this.atualizarContadores();
        setTimeout(() => this.posicionarPill(), 0);
      });
    // Polling leve: a contagem muda quando a outra parte responde, sem push.
    this.contadorTimer = setInterval(() => this.atualizarContadores(), 60_000);
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.posicionarPill(), 0);
  }

  ngOnDestroy(): void {
    if (this.contadorTimer) clearInterval(this.contadorTimer);
  }

  @HostListener('window:focus')
  onFocus(): void {
    this.atualizarContadores();
  }

  @HostListener('window:resize')
  onResize(): void {
    this.posicionarPill();
  }

  private atualizarContadores(): void {
    if (!this.auth.currentUser()) return;
    this.tickets.atualizarContadorNaoLidas();
    this.atualizarDownloads();
  }

  private atualizarDownloads(): void {
    // Download em lote é área interna; o portal do cliente não tem esse badge.
    const role = this.auth.currentUser()?.role;
    if (role !== 'admin' && role !== 'funcionario') {
      this.downloadsAtivos.set(0);
      return;
    }
    this.api.listActiveBatches().subscribe({
      next: batches => {
        const ativos = Object.values(batches).filter(batch => {
          const status = String(batch?.['status'] ?? '');
          return status === 'queued' || status === 'processing' || status === 'cancelling';
        }).length;
        this.downloadsAtivos.set(ativos);
      },
      error: () => this.downloadsAtivos.set(0)
    });
  }

  /** Posiciona o pill do item ativo; a transição CSS cuida do deslize. */
  private posicionarPill(): void {
    const nav = this.navEl()?.nativeElement;
    const path = this.activePath();
    if (!nav || !path) {
      this.pillVisible.set(false);
      return;
    }

    const link = this.navLinks()
      .map(ref => ref.nativeElement)
      .find(el => el.dataset['path'] === path);
    if (!link) {
      this.pillVisible.set(false);
      return;
    }

    const navRect = nav.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    if (linkRect.height === 0) return;

    this.pillY.set(linkRect.top - navRect.top + nav.scrollTop);
    this.pillH.set(linkRect.height);
    this.pillVisible.set(true);
  }

  ehSolicitacoes(path: string): boolean {
    return path === '/solicitacoes';
  }

  /** O acompanhamento de lote vive em /download/:id, mas pertence a "Em andamento". */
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

  rotuloDownloads(total: number): string {
    return total === 1 ? '1 download em andamento' : `${total} downloads em andamento`;
  }

  /** Rótulo acessível do item; null remove o atributo e deixa o texto visível. */
  rotuloItem(item: NavItem): string | null {
    if (this.ehSolicitacoes(item.path) && this.naoLidas() > 0) {
      return `Solicitações, ${this.rotuloContador(this.naoLidas())}`;
    }
    if (item.path === '/batches' && this.downloadsAtivos() > 0) {
      return `Em andamento, ${this.rotuloDownloads(this.downloadsAtivos())}`;
    }
    return null;
  }
}
