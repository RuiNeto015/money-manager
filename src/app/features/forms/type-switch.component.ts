// Separador no topo dos formulários novos: Movimento / Acerto / Rendimento
import { Component, inject, input } from '@angular/core';
import { FormKind, SheetService } from '../../core/ui.service';

@Component({
  selector: 'app-type-switch',
  template: `
    <div class="seg type-switch">
      @for (o of options; track o.kind) {
        <button type="button" [class.on]="o.kind === current()" (click)="o.kind !== current() && sheets.openForm(o.kind)">{{ o.label }}</button>
      }
    </div>`,
})
export class TypeSwitchComponent {
  protected sheets = inject(SheetService);
  readonly current = input.required<FormKind>();
  protected options: { kind: FormKind; label: string }[] = [
    { kind: 'mov', label: 'Movimento' }, { kind: 'extra', label: 'Acerto' }, { kind: 'income', label: 'Rendimento' },
  ];
}
