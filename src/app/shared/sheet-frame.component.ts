// Moldura das folhas: cabeçalho com Cancelar / título / Guardar e corpo com scroll
import { Component, inject, input, output } from '@angular/core';
import { SheetService } from '../core/ui.service';

@Component({
  selector: 'app-sheet-frame',
  template: `
    <form class="sheet-inner" (submit)="$event.preventDefault(); save.emit()" novalidate>
      <div class="sheet-head">
        <button type="button" class="btn link" (click)="sheets.close()">Cancelar</button>
        <h3>{{ title() }}</h3>
        @if (saveLabel()) {
          <button type="submit" class="btn link strong" [disabled]="busy()">{{ saveLabel() }}</button>
        } @else { <span></span> }
      </div>
      <div class="sheet-body"><ng-content /></div>
    </form>`,
})
export class SheetFrameComponent {
  protected sheets = inject(SheetService);
  readonly title = input.required<string>();
  readonly saveLabel = input<string | null>('Guardar');
  readonly busy = input(false);
  readonly save = output<void>();
}
