// Notas em texto simples: lista (com pesquisa) e editor que guarda sozinho
import { Component, ElementRef, OnDestroy, computed, inject, input, signal, viewChild, AfterViewInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { Note } from '../../core/models';
import { norm, shortDate } from '../../core/format';
import { PageHeadComponent } from '../../shared/page-head.component';
import { ConfirmSheetComponent } from '../forms/dialogs.component';

/** Título = primeira linha com texto; resumo = o resto */
function split(n: Note) {
  const lines = n.content.split('\n').map((l) => l.trim()).filter(Boolean);
  return { title: lines[0] || 'Nota vazia', preview: lines.slice(1).join(' ') };
}
const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
    : shortDate(iso.slice(0, 10));
};

@Component({
  selector: 'app-notes-page',
  imports: [PageHeadComponent, RouterLink],
  template: `
    <app-page-head title="Notas" />
    @if (data.missing().includes('notes')) {
      <div class="banner">Falta correr a atualização <code>supabase/updates/2026-12-22-notas.sql</code> no Supabase (SQL Editor).</div>
    } @else {
      <section class="card">
        @if (data.notes().length > 3) {
          <input class="search" type="search" placeholder="Procurar" [value]="q()" (input)="q.set($any($event.target).value)">
        }
        @for (n of list(); track n.id) {
          <a class="row" [routerLink]="['/notas', n.id]">
            <div class="row-main"><div class="row-title">{{ n.title }}</div>
              <div class="row-sub">{{ n.when }}@if (n.preview) { · {{ n.preview }} }</div></div>
          </a>
        } @empty { <p class="empty">{{ q() ? 'Nada encontrado.' : 'Ainda não tens notas.' }}</p> }
        <div class="quick"><button class="chip" [disabled]="busy()" (click)="create()">+ Nova nota</button></div>
      </section>
    }
    <div class="spacer"></div>`,
})
export class NotesPage {
  protected data = inject(DataService);
  private router = inject(Router);
  protected q = signal('');
  protected busy = signal(false);
  protected list = computed(() => {
    const q = norm(this.q());
    return this.data.notes()
      .filter((n) => !q || norm(n.content).includes(q))
      .map((n) => ({ id: n.id, ...split(n), when: when(n.updated_at) }));
  });

  async create() {
    this.busy.set(true);
    try {
      const id = await this.data.noteCreate();
      this.router.navigate(['/notas', id]);
    } catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-note-page',
  imports: [RouterLink],
  template: `
    <header class="phead">
      <div class="phead-top">
        <a class="back" routerLink="/notas">‹ Notas</a>
        <span class="muted small">{{ status() }}</span>
        <button class="btn link danger" (click)="remove()">Apagar</button>
      </div>
    </header>
    @if (note()) {
      <textarea #area class="note-editor" placeholder="Escreve aqui…" [value]="note()!.content" (input)="changed(area.value)"></textarea>
    } @else { <p class="empty">Esta nota já não existe.</p> }`,
})
export class NotePage implements AfterViewInit, OnDestroy {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  private router = inject(Router);
  readonly id = input.required<string>();
  protected note = computed(() => this.data.db().notes.find((n) => n.id === this.id()));
  protected status = signal('');
  private area = viewChild<ElementRef<HTMLTextAreaElement>>('area');
  private pending: string | null = null;
  private timer: any;
  private deleted = false;

  // se a app for para segundo plano a meio da escrita, guarda logo
  private onHide = () => { if (document.visibilityState === 'hidden') { clearTimeout(this.timer); this.flush(); } };
  constructor() { document.addEventListener('visibilitychange', this.onHide); }

  ngAfterViewInit() {
    // nota nova (vazia): começa logo a escrever
    if (this.note() && !this.note()!.content) this.area()?.nativeElement.focus();
  }

  changed(text: string) {
    this.pending = text;
    this.status.set('…');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 700);
  }
  private async flush() {
    if (this.pending === null || this.deleted) return;
    const text = this.pending;
    this.pending = null;
    try {
      await this.data.noteSave(this.id(), text);
      if (this.pending === null) this.status.set('Guardado');
    } catch { this.status.set('Erro ao guardar'); }
  }

  remove() {
    this.sheets.open(ConfirmSheetComponent, {
      title: 'Apagar nota', message: 'Apagar esta nota?', confirmLabel: 'Apagar',
      confirm: async () => {
        this.deleted = true;
        clearTimeout(this.timer);
        await this.data.remove('notes', this.id());
        this.toast.show('Nota apagada');
        this.router.navigate(['/notas']);
      },
    });
  }

  ngOnDestroy() {
    document.removeEventListener('visibilitychange', this.onHide);
    clearTimeout(this.timer);
    if (this.deleted) return;
    const text = this.pending ?? this.note()?.content ?? '';
    // uma nota que ficou vazia é apagada ao sair
    if (!text.trim()) { if (this.note()) this.data.remove('notes', this.id()).catch(() => {}); return; }
    if (this.pending !== null) this.flush();
  }
}
