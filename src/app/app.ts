// src/app/app.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { ConfirmDialogAriaDirective } from './shared/confirm-dialog-aria.directive';
import { UiService } from './services/ui.service';
import { AuthService } from './services/auth.service';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TooltipModule } from 'primeng/tooltip';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    ButtonModule,
    DrawerModule,
    ToastModule,
    ConfirmDialogModule,
    ConfirmDialogAriaDirective,
    TooltipModule
  ],
  templateUrl: './app.html'
})
export class App implements OnInit {
  private readonly router = inject(Router);
  readonly ui = inject(UiService);
  readonly auth = inject(AuthService);

  /** Rótulo da rota atual, exibido no breadcrumb da topbar. */
  readonly pageTitle = signal('Empresas');
  readonly authPage = signal(false);

  private readonly routeLabels: Record<string, string> = {
    '/carteira': 'Carteira de clientes',
    '/companies': 'Empresas',
    '/companies/new': 'Empresas / Nova Empresa',
    '/notas/visao-geral': 'Notas / Visão Geral',
    '/notas': 'Notas / Notas Salvas',
    '/auditoria': 'Auditoria',
    '/documentos-fiscais': 'Documentos Fiscais',
    '/download': 'Empresas / Download NFSe',
    '/batches': 'Downloads Ativos',
    '/solicitacoes': 'Atendimento / Solicitações',
    '/usuarios': 'Administração / Usuários',
    '/painel': 'Empresa / Painel'
  };

  readonly breadcrumbVisible = computed(() => this.pageTitle() !== 'Empresas');

  ngOnInit(): void {
    // O tema precisa estar aplicado antes do primeiro paint dos tokens.
    this.ui.applyTheme();

    this.authPage.set(this.isAuthUrl(this.router.url));

    this.router.events.subscribe(() => {
      const url = this.router.url.split('?')[0];
      this.authPage.set(this.isAuthUrl(url));
      this.pageTitle.set(this.routeLabels[url] ?? this.resolveDynamicLabel(url));
      this.ui.closeSidebar();
    });
  }

  private isAuthUrl(url: string): boolean {
    const caminho = url.split('?')[0];
    return caminho === '/login' || caminho === '/login-interno' || caminho === '/trocar-senha';
  }

  /** Rótulos para rotas com parâmetro (ex.: /companies/12/edit, /download/<id>). */
  private resolveDynamicLabel(url: string): string {
    if (url.startsWith('/companies/') && url.endsWith('/edit')) return 'Empresas / Editar Empresa';
    if (url.startsWith('/download/')) return 'Downloads Ativos / Acompanhamento';
    if (url.startsWith('/solicitacoes/')) return 'Atendimento / Solicitação';
    return this.routeLabels['/companies'];
  }

  toggleTheme(): void {
    this.ui.toggleTheme();
  }

  logout(): void {
    this.auth.logout().subscribe(() => this.router.navigate(['/login']));
  }
}
