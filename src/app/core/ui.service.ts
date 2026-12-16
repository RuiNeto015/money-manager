// Avisos (toasts) e folhas (formulários que sobem do fundo do ecrã)
import { Injectable, signal, Type } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly current = signal<{ text: string; error: boolean; id: number } | null>(null);
  private timer: any;
  show(text: string, error = false) {
    clearTimeout(this.timer);
    this.current.set({ text, error, id: Date.now() });
    this.timer = setTimeout(() => this.current.set(null), 2800);
  }
}

export interface OpenSheet {
  id: number;
  component: Type<unknown>;
  inputs: Record<string, unknown>;
  /** a animação de saída corre enquanto isto é true */
  closing: boolean;
}

export type FormKind = 'mov' | 'extra' | 'income';

/** Folhas abertas. Normalmente só há uma; uma confirmação pode abrir por cima de um formulário (stack). */
@Injectable({ providedIn: 'root' })
export class SheetService {
  readonly stack = signal<OpenSheet[]>([]);
  /** Os formulários registam-se aqui (em app.ts) para se poderem abrir uns aos outros sem imports circulares */
  readonly forms: Partial<Record<FormKind, Type<unknown>>> = {};
  private nextId = 1;

  open(component: Type<unknown>, inputs: Record<string, unknown> = {}, { stack = false } = {}) {
    const item: OpenSheet = { id: this.nextId++, component, inputs, closing: false };
    this.stack.update((s) => (stack ? [...s, item] : [item]));
  }
  openForm(kind: FormKind, inputs: Record<string, unknown> = {}) {
    this.open(this.forms[kind]!, inputs);
  }
  /** Fecha a folha de cima */
  close() {
    const top = this.stack().at(-1);
    if (!top || top.closing) return;
    this.stack.update((s) => s.map((x) => (x === top ? { ...x, closing: true } : x)));
    setTimeout(() => this.stack.update((s) => s.filter((x) => x.id !== top.id)), 220);
  }
  closeAll() {
    this.stack.update((s) => s.map((x) => ({ ...x, closing: true })));
    setTimeout(() => this.stack.set([]), 220);
  }
}
