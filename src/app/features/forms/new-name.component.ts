// Botão "+ Nova …" que abre um pequeno campo de texto ali mesmo (ex.: nova etiqueta num formulário)
import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-new-name',
  template: `
    @if (!open()) {
      <button type="button" class="chip ghost" (click)="start()">{{ label() }}</button>
    } @else {
      <div class="new-name">
        <input #inp [placeholder]="placeholder()" autocomplete="off" (keydown.enter)="$event.preventDefault(); add(inp.value)">
        <button type="button" class="btn small" (click)="add(inp.value)">Adicionar</button>
        <button type="button" class="btn link" (click)="open.set(false)">Cancelar</button>
      </div>
    }`,
})
export class NewNameComponent {
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly added = output<string>();
  protected open = signal(false);
  private inp = viewChild<ElementRef<HTMLInputElement>>('inp');

  start() {
    this.open.set(true);
    setTimeout(() => this.inp()?.nativeElement.focus());
  }
  add(v: string) {
    const name = v.trim();
    if (!name) return;
    this.added.emit(name);
    this.open.set(false);
  }
}
