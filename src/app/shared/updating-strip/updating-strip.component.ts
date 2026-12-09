import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Faixa única de atualização para telas que já têm dados visíveis.
 * Na primeira carga, as telas devem usar skeleton — não esta faixa.
 */
@Component({
  selector: 'app-updating-strip',
  standalone: true,
  template: `
    <div class="updating-strip" role="status" aria-live="polite" aria-busy="true">
      <i class="pi pi-spin pi-spinner updating-spin" aria-hidden="true"></i>
      <div class="updating-text">
        <strong>{{ titulo() }}</strong>
        <span>{{ detalhe() }}</span>
      </div>
      <span class="updating-bar" aria-hidden="true"></span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UpdatingStripComponent {
  readonly titulo = input('Atualizando dados…');
  readonly detalhe = input('Aguarde — os filtros ficam travados durante a consulta.');
}
