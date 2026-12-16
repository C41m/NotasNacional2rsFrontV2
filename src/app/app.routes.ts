import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./components/login/login.component').then(m => m.LoginComponent),
    canActivate: [authGuard],
    data: { publicOnly: true }
  },
  {
    path: 'login-interno',
    loadComponent: () =>
      import('./components/login/login.component').then(m => m.LoginComponent),
    canActivate: [authGuard],
    data: { publicOnly: true, interno: true }
  },
  {
    path: 'trocar-senha',
    loadComponent: () =>
      import('./components/trocar-senha/trocar-senha.component').then(
        m => m.TrocarSenhaComponent
      ),
    canActivate: [authGuard],
    data: { mustChange: true }
  },
  {
    path: 'painel',
    loadComponent: () =>
      import('./components/painel-empresa/painel-empresa.component').then(
        m => m.PainelEmpresaComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['empresa'] }
  },
  {
    path: 'solicitacoes',
    loadComponent: () =>
      import('./components/solicitacoes-list/solicitacoes-list.component').then(
        m => m.SolicitacoesListComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['admin', 'funcionario', 'empresa'] }
  },
  {
    path: 'solicitacoes/:publicId',
    loadComponent: () =>
      import('./components/solicitacao-detalhe/solicitacao-detalhe.component').then(
        m => m.SolicitacaoDetalheComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['admin', 'funcionario', 'empresa'] }
  },
  {
    path: '',
    canActivate: [authGuard],
    data: { roles: ['admin', 'funcionario'] },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'companies' },
      {
        path: 'carteira',
        loadComponent: () =>
          import('./components/carteira/carteira.component').then(m => m.CarteiraComponent)
      },
      {
        path: 'companies',
        loadComponent: () =>
          import('./components/company-list/company-list.component').then(m => m.CompanyListComponent)
      },
      {
        path: 'companies/new',
        canActivate: [authGuard],
        data: { roles: ['admin'] },
        loadComponent: () =>
          import('./components/company-form/company-form.component').then(m => m.CompanyFormComponent)
      },
      {
        path: 'companies/:id/edit',
        canActivate: [authGuard],
        data: { roles: ['admin'] },
        loadComponent: () =>
          import('./components/company-form/company-form.component').then(m => m.CompanyFormComponent)
      },
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./components/usuario-list/usuario-list.component').then(m => m.UsuarioListComponent)
      },
      // Desabilitada por enquanto. O componente e a API continuam no projeto.
      // {
      //   path: 'auditoria',
      //   loadComponent: () =>
      //     import('./components/auditoria/auditoria.component').then(m => m.AuditoriaComponent)
      // },
      {
        path: 'documentos-fiscais',
        loadComponent: () =>
          import('./components/documentos-fiscais/documentos-fiscais.component').then(
            m => m.DocumentosFiscaisComponent
          )
      },
      {
        path: 'notas/visao-geral',
        loadComponent: () =>
          import('./components/notas-dashboard/notas-dashboard.component').then(m => m.NotasDashboardComponent)
      },
      {
        path: 'notas',
        loadComponent: () =>
          import('./components/notas-list/notas-list.component').then(m => m.NotasListComponent)
      },
      {
        path: 'analise/empresa',
        loadComponent: () =>
          import('./components/analise-empresa/analise-empresa.component').then(m => m.AnaliseEmpresaComponent)
      },
      {
        path: 'download',
        loadComponent: () =>
          import('./components/download-form/download-form.component').then(m => m.DownloadFormComponent)
      },
      {
        path: 'download/:batchId',
        loadComponent: () => import('./components/progress/progress.component').then(m => m.ProgressComponent)
      },
      {
        path: 'batches',
        loadComponent: () =>
          import('./components/batch-list/batch-list.component').then(m => m.BatchListComponent)
      },
      {
        path: 'configuracoes',
        loadComponent: () =>
          import('./components/configuracoes/configuracoes.component').then(
            m => m.ConfiguracoesComponent
          ),
        canActivate: [authGuard],
        data: { roles: ['admin'] }
      },
      {
        path: 'cofre',
        loadComponent: () =>
          import('./components/cofre/cofre.component').then(m => m.CofreComponent),
        canActivate: [authGuard],
        data: { roles: ['admin'] }
      }
    ]
  },
  { path: '**', redirectTo: 'companies' }
];
