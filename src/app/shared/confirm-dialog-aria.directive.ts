import { AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/**
 * O host do p-confirm-dialog nasce no DOM fechado, com role="alertdialog" e
 * sem aria-label/aria-labelledby. O header só é renderizado quando abre, então
 * o Lighthouse acusa o diálogo dormente como sem nome acessível.
 */
@Directive({
  selector: 'p-confirm-dialog[appConfirmDialogAria]',
  standalone: true
})
export class ConfirmDialogAriaDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.host.nativeElement
      .querySelector('[role="alertdialog"]')
      ?.setAttribute('aria-label', 'Confirmação');
  }
}
