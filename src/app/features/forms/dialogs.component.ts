// Folhas pequenas e genéricas: escrever um nome, confirmar (com escolha opcional) e mudar a palavra-passe
import { Component, ElementRef, inject, input, signal, viewChild, AfterViewInit } from '@angular/core';
import { SheetService, ToastService } from '../../core/ui.service';
import { AuthService } from '../../core/auth.service';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';

/** Pede um nome (criar ou mudar o nome de algo). submit devolve uma mensagem de erro, ou null se correu bem. */
@Component({
  selector: 'app-name-sheet',
  imports: [SheetFrameComponent],
  template: `
    <app-sheet-frame [title]="title()" [busy]="busy()" (save)="save()">
      <label class="field"><span>{{ label() }}</span>
        <input #inp autocomplete="off" [placeholder]="placeholder()" [value]="initial()" (keydown.enter)="$event.preventDefault(); save()"></label>
      @if (hint()) { <p class="muted small">{{ hint() }}</p> }
    </app-sheet-frame>`,
})
export class NameSheetComponent implements AfterViewInit {
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  readonly title = input.required<string>();
  readonly label = input('Nome');
  readonly placeholder = input('');
  readonly initial = input('');
  readonly hint = input('');
  readonly submit = input.required<(name: string) => Promise<string | null>>();
  private inp = viewChild.required<ElementRef<HTMLInputElement>>('inp');
  protected busy = signal(false);

  ngAfterViewInit() { this.inp().nativeElement.focus(); }
  async save() {
    const name = this.inp().nativeElement.value.trim();
    if (!name) return this.toast.show('Escreve um nome', true);
    if (name === this.initial()) return this.sheets.close();
    this.busy.set(true);
    try {
      const err = await this.submit()(name);
      if (err) this.toast.show(err, true); else this.sheets.close();
    } catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }
}

export interface Choice { value: string; label: string }

/** Confirmação. Com `choices`, pede também uma escolha (ex.: para onde passar os movimentos). */
@Component({
  selector: 'app-confirm-sheet',
  imports: [SheetFrameComponent],
  template: `
    <app-sheet-frame [title]="title()" [saveLabel]="null">
      <p class="confirm-msg">{{ message() }}</p>
      @if (choices().length) {
        <label class="field"><span>{{ choiceLabel() }}</span>
          <select class="select" [value]="choice()" (change)="choice.set($any($event.target).value)">
            @for (c of choices(); track c.value) { <option [value]="c.value">{{ c.label }}</option> }
          </select></label>
      }
      <button type="button" class="btn block" [class.danger-solid]="danger()" [class.primary]="!danger()" [disabled]="busy()" (click)="ok()">{{ confirmLabel() }}</button>
      <button type="button" class="btn link block" (click)="sheets.close()">Cancelar</button>
    </app-sheet-frame>`,
})
export class ConfirmSheetComponent {
  protected sheets = inject(SheetService);
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirmar');
  readonly danger = input(true);
  readonly choices = input<Choice[]>([]);
  readonly choiceLabel = input('');
  readonly confirm = input.required<(choice: string | null) => Promise<void>>();
  protected choice = signal<string>('');
  protected busy = signal(false);

  ngOnInit() { if (this.choices().length) this.choice.set(this.choices()[0].value); }
  async ok() {
    this.busy.set(true);
    try { await this.confirm()(this.choices().length ? this.choice() : null); this.sheets.closeAll(); }
    catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-password-sheet',
  imports: [SheetFrameComponent],
  template: `
    <app-sheet-frame title="Mudar palavra-passe" [busy]="busy()" (save)="save()">
      <label class="field"><span>Nova palavra-passe</span><input #pw type="password" autocomplete="new-password" minlength="6"></label>
      <label class="field"><span>Repete</span><input #pw2 type="password" autocomplete="new-password" minlength="6"></label>
    </app-sheet-frame>`,
})
export class PasswordSheetComponent {
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private pw = viewChild.required<ElementRef<HTMLInputElement>>('pw');
  private pw2 = viewChild.required<ElementRef<HTMLInputElement>>('pw2');
  protected busy = signal(false);

  async save() {
    const a = this.pw().nativeElement.value, b = this.pw2().nativeElement.value;
    if (a.length < 6) return this.toast.show('Mínimo de 6 caracteres', true);
    if (a !== b) return this.toast.show('As palavras-passe não são iguais', true);
    this.busy.set(true);
    const err = await this.auth.updatePassword(a);
    this.busy.set(false);
    if (err) return this.toast.show(err, true);
    this.toast.show('Palavra-passe alterada');
    this.sheets.close();
  }
}
