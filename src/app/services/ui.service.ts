// src/app/services/ui.service.ts
import { Injectable, signal, computed } from '@angular/core';

type Tema = 'dark' | 'light';
const CHAVE_TEMA = '2rs-tema';

/** Estado de UI do layout (sidebar, tema), persistido em localStorage. */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly _sidebarVisible = signal(false);
  private readonly _darkMode = signal(this.temaInicial() === 'dark');

  readonly sidebarVisible = this._sidebarVisible.asReadonly();
  readonly darkMode = this._darkMode.asReadonly();
  readonly themeLabel = computed(() => (this._darkMode() ? 'dark_mode' : 'light_mode'));

  private temaInicial(): Tema {
    const salvo = localStorage.getItem(CHAVE_TEMA);
    if (salvo === 'dark' || salvo === 'light') return salvo;
    return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  toggleSidebar(): void { this._sidebarVisible.update(v => !v); }
  closeSidebar(): void { this._sidebarVisible.set(false); }

  toggleTheme(): void {
    this._darkMode.update(v => !v);
    this.applyTheme();
  }

  /**
   * O PrimeNG 22 lê `color-scheme` e a classe `.dark-theme` no <html>,
   * não no <body>. Aplicar no lugar errado troca só o ícone do botão.
   */
  applyTheme(): void {
    const tema: Tema = this._darkMode() ? 'dark' : 'light';
    const html = document.documentElement;
    html.classList.toggle('dark-theme', tema === 'dark');
    html.classList.toggle('light-theme', tema === 'light');
    html.style.colorScheme = tema;
    document.body.classList.toggle('dark-theme', tema === 'dark');
    document.body.classList.toggle('light-theme', tema === 'light');
    localStorage.setItem(CHAVE_TEMA, tema);
  }
}
