// Definições: conta, aspeto, empresas, categorias e dados
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService, ListKind } from '../../core/data.service';
import { AuthService } from '../../core/auth.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { ACCENTS, ThemeService } from '../../core/theme.service';
import { todayISO } from '../../core/format';
import { PageHeadComponent } from '../../shared/page-head.component';
import { IconComponent } from '../../shared/icon.component';
import { ChipsComponent } from '../../shared/chips.component';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';
import { ConfirmSheetComponent, NameSheetComponent, PasswordSheetComponent, Choice } from '../forms/dialogs.component';
import { Category, Source } from '../../core/models';

const LABELS: Record<ListKind, { one: string; usage: [string, string]; gender: 'a' | 'o' }> = {
  categories: { one: 'categoria', usage: ['movimento', 'movimentos'], gender: 'a' },
  sources: { one: 'empresa', usage: ['rendimento', 'rendimentos'], gender: 'a' },
};

/** Ações de uma categoria ou empresa: mudar o nome, esconder/mostrar e apagar */
@Component({
  selector: 'app-list-item-sheet',
  imports: [SheetFrameComponent, IconComponent],
  template: `
    <app-sheet-frame [title]="item().name" [saveLabel]="null">
      <p class="muted">{{ usageText() }}</p>
      <section class="card flush">
        <button class="row" (click)="rename()"><app-icon name="pencil" /><div class="row-main"><div class="row-title">Mudar o nome</div></div></button>
        <button class="row" (click)="archive()"><app-icon [name]="item().archived ? 'eye' : 'eyeoff'" />
          <div class="row-main"><div class="row-title">{{ item().archived ? 'Mostrar nos formulários' : 'Esconder dos formulários' }}</div>
          <div class="row-sub">{{ item().archived ? 'Volta a aparecer quando registas' : 'Deixa de aparecer, mas o histórico fica igual' }}</div></div></button>
        <button class="row" (click)="remove()"><app-icon name="trash" class="danger" /><div class="row-main"><div class="row-title danger">Apagar</div></div></button>
      </section>
    </app-sheet-frame>`,
})
export class ListItemSheetComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  readonly kind = input.required<ListKind>();
  readonly id = input.required<string>();
  protected item = computed(() => this.data.listItems(this.kind()).find((x) => x.id === this.id()) ?? { id: '', name: '', position: 0, archived: false });
  protected count = computed(() => this.data.usageCount(this.kind(), this.item().name));
  protected usageText = computed(() => { const n = this.count(), u = LABELS[this.kind()].usage; return `${n} ${n === 1 ? u[0] : u[1]}`; });

  rename() {
    const kind = this.kind(), item = this.item();
    this.sheets.open(NameSheetComponent, {
      title: 'Mudar o nome', initial: item.name,
      hint: this.count() ? `Os ${this.usageText()} passam a ter o nome novo.` : '',
      submit: async (name: string) => {
        if (this.data.listItems(kind).some((x) => x.name === name)) return 'Já existe com esse nome';
        await this.data.listRename(kind, item.id, name);
        this.sheets.closeAll();
        return null;
      },
    }, { stack: true });
  }
  async archive() {
    await this.data.listArchive(this.kind(), this.id());
    this.sheets.close();
  }
  remove() {
    const kind = this.kind(), item = this.item(), n = this.count(), L = LABELS[kind];
    const others = this.data.listItems(kind).filter((x) => x.id !== item.id);
    const choices: Choice[] = n ? others.map((o) => ({ value: o.name, label: `Passar para ${o.name}` })) : [];
    if (n && kind === 'sources') choices.push({ value: '__delete__', label: `Apagar também os ${this.usageText()}` });
    if (n && !choices.length) return this.toast.show(`Cria primeiro outra ${L.one} para onde passar os ${L.usage[1]}`, true);
    this.sheets.open(ConfirmSheetComponent, {
      title: `Apagar ${L.one}`, confirmLabel: 'Apagar',
      message: n ? `"${item.name}" tem ${this.usageText()}. O que lhes acontece?` : `Apagar "${item.name}"?`,
      choices, choiceLabel: L.usage[1].charAt(0).toUpperCase() + L.usage[1].slice(1),
      confirm: async (choice: string | null) => {
        await this.data.listDelete(kind, item.id, choice === '__delete__' ? null : choice);
        this.toast.show('Apagada');
      },
    }, { stack: true });
  }
}

@Component({
  selector: 'app-settings-page',
  imports: [PageHeadComponent, IconComponent, ChipsComponent, RouterLink],
  template: `
    <app-page-head title="Definições" [settings]="false" back="/" />
    @if (data.missing().includes('sources') || data.missing().includes('tags')) {
      <div class="banner">Falta correr a atualização <code>supabase/updates/2026-12-16-empresas-etiquetas.sql</code> no Supabase. Até lá não dá para gerir empresas nem etiquetas.</div>
    }
    @if (data.missing().includes('notes')) {
      <div class="banner">Falta correr a atualização <code>supabase/updates/2026-12-22-notas.sql</code> no Supabase para usar as notas.</div>
    }
    <section class="card">
      <div class="card-head"><h2>Conta</h2></div>
      <div class="row"><div class="row-main"><div class="row-title">{{ data.demo ? 'Modo demonstração' : auth.user()?.email }}</div>
        <div class="row-sub">{{ data.demo ? 'Dados guardados só neste dispositivo' : 'Sincronizado com o Supabase' }}</div></div></div>
      @if (!data.demo) { <button class="row" (click)="sheets.open(passwordSheet)"><div class="row-main"><div class="row-title">Mudar palavra-passe</div></div></button> }
      <button class="row" (click)="logout()"><div class="row-main"><div class="row-title danger">{{ data.demo ? 'Sair do modo demonstração' : 'Terminar sessão' }}</div></div></button>
    </section>

    <section class="card">
      <div class="card-head"><h2>Aspeto</h2></div>
      <div class="field"><span>Tema</span>
        <app-chips [options]="modes" [value]="theme.mode()" (valueChange)="theme.mode.set($any($event) || 'auto')" /></div>
      <div class="field"><span>Cor</span>
        <div class="chips">
          @for (a of accents; track a.id) {
            <button type="button" class="chip swatch" [class.on]="theme.accent() === a.id" (click)="theme.accent.set(a.id)">
              <i [style.background]="a.color"></i>{{ a.label }}</button>
          }
        </div></div>
      <p class="muted small">O tema fica guardado neste dispositivo.</p>
    </section>

    @for (k of kinds; track k.kind) {
      <section class="card">
        <div class="card-head"><h2>{{ k.title }}</h2><button class="btn small" (click)="add(k.kind)">+ Nova</button></div>
        @for (c of items(k.kind); track c.id; let i = $index, last = $last) {
          <div class="row cat-row" [class.archived]="c.archived">
            <button class="row-main plain" (click)="open(k.kind, c)">
              <div class="row-title">{{ c.name }}</div>
              <div class="row-sub">{{ usage(k.kind, c.name) }}{{ c.archived ? ' · escondida' : '' }}</div></button>
            <button class="icon-btn sm" aria-label="Subir" [disabled]="i === 0" (click)="data.listMove(k.kind, c.id, -1)"><app-icon name="up" /></button>
            <button class="icon-btn sm" aria-label="Descer" [disabled]="last" (click)="data.listMove(k.kind, c.id, 1)"><app-icon name="down" /></button>
          </div>
        } @empty { <p class="empty">{{ k.empty }}</p> }
        <p class="muted small">Toca no nome para o mudar, esconder ou apagar.</p>
      </section>
    }

    <section class="card">
      <div class="card-head"><h2>Etiquetas</h2></div>
      <a class="row" routerLink="/etiquetas"><div class="row-main"><div class="row-title">Gerir etiquetas</div>
        <div class="row-sub">Criar, mudar o nome e apagar, no separador Etiquetas (botão Editar)</div></div></a>
    </section>

    <section class="card">
      <div class="card-head"><h2>Dados</h2></div>
      <button class="row" (click)="exportData()"><div class="row-main"><div class="row-title">Exportar cópia de segurança</div><div class="row-sub">Descarrega tudo num ficheiro .json</div></div></button>
      <label class="row"><div class="row-main"><div class="row-title">Importar ficheiro .json</div><div class="row-sub">Junta os dados de uma cópia de segurança ou de um histórico</div></div>
        <input type="file" accept=".json,application/json" hidden (change)="importFile($any($event.target))"></label>
      <button class="row" (click)="refresh()"><div class="row-main"><div class="row-title">Atualizar dados</div><div class="row-sub">Volta a ler tudo da base de dados</div></div></button>
    </section>
    <p class="muted small center">Money · {{ data.db().transactions.length }} movimentos guardados</p>
    <div class="spacer"></div>`,
})
export class SettingsPage {
  protected data = inject(DataService);
  protected auth = inject(AuthService);
  protected sheets = inject(SheetService);
  protected theme = inject(ThemeService);
  private toast = inject(ToastService);
  protected passwordSheet = PasswordSheetComponent;
  protected accents = ACCENTS;
  protected modes = [{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }];
  protected kinds: { kind: ListKind; title: string; empty: string }[] = [
    { kind: 'sources', title: 'Empresas', empty: 'Ainda não tens empresas. Adiciona as empresas onde trabalhas para registares os rendimentos.' },
    { kind: 'categories', title: 'Categorias', empty: 'Sem categorias.' },
  ];

  protected items(kind: ListKind) { return this.data.listItems(kind); }
  protected usage(kind: ListKind, name: string) {
    const n = this.data.usageCount(kind, name), u = LABELS[kind].usage;
    return `${n} ${n === 1 ? u[0] : u[1]}`;
  }
  open(kind: ListKind, c: Category | Source) { this.sheets.open(ListItemSheetComponent, { kind, id: c.id }); }
  add(kind: ListKind) {
    if (kind === 'sources' && this.data.missing().includes('sources')) return this.toast.show('Corre primeiro a atualização do Supabase', true);
    this.sheets.open(NameSheetComponent, {
      title: `Nova ${LABELS[kind].one}`,
      submit: async (name: string) => {
        if (this.data.listItems(kind).some((x) => x.name === name)) return 'Já existe com esse nome';
        await this.data.listAdd(kind, name);
        return null;
      },
    });
  }

  async logout() {
    if (this.data.demo) {
      this.sheets.open(ConfirmSheetComponent, {
        title: 'Sair do modo demonstração', confirmLabel: 'Sair', danger: false,
        message: 'Os dados de demonstração ficam guardados neste dispositivo.',
        confirm: async () => { localStorage.removeItem('money-demo-on'); location.hash = ''; location.reload(); },
      });
      return;
    }
    await this.auth.signOut();
    location.hash = '';
    location.reload();
  }
  exportData() {
    const blob = new Blob([this.data.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `money-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async importFile(el: HTMLInputElement) {
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    let json: any;
    try { json = JSON.parse(await file.text()); } catch { return this.toast.show('Ficheiro inválido', true); }
    const info = this.data.inspectImport(json);
    if (!info) return this.toast.show('O ficheiro não tem meses', true);
    this.sheets.open(ConfirmSheetComponent, {
      title: 'Importar', confirmLabel: 'Importar', danger: false,
      message: `${info.nMonths} meses (${info.first} a ${info.last}), com ${info.nTx} movimentos.`
        + (info.overlap ? ' Atenção: já tens movimentos nestes meses. Importar outra vez vai duplicá-los.' : ''),
      confirm: async () => {
        this.toast.show('A importar…');
        await this.data.importJSON(json);
        this.toast.show(`Importados ${info.nTx} movimentos`);
      },
    });
  }
  async refresh() {
    await this.data.reload();
    await this.data.syncNames();
    this.toast.show('Atualizado');
  }
}
