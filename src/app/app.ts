// Estrutura da app: entrada, páginas, barra de separadores, folhas e avisos
import { Component, inject, signal } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { SwUpdate } from '@angular/service-worker';
import { AuthService } from './core/auth.service';
import { DataService } from './core/data.service';
import { SheetService, ToastService } from './core/ui.service';
import { ThemeService } from './core/theme.service';
import { LocalStore, SupaStore } from './core/store';
import { IconComponent } from './shared/icon.component';
import { LoginComponent, SetupMissingComponent } from './features/auth/login.component';
import { TxFormComponent } from './features/forms/tx-form.component';
import { ExtraFormComponent } from './features/forms/extra-form.component';
import { IncomeFormComponent } from './features/forms/income-form.component';

type Phase = 'loading' | 'setup' | 'login' | 'ready';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgComponentOutlet, IconComponent, LoginComponent, SetupMissingComponent],
  template: `
    @switch (phase()) {
      @case ('loading') { <div class="loading">A carregar…</div> }
      @case ('setup') { <app-setup-missing (demo)="startDemo()" /> }
      @case ('login') { <app-login (loggedIn)="startSupabase()" /> }
      @case ('ready') {
        @if (!data.loaded()) { <div class="loading">A carregar…</div> }
        @else { <main id="view"><router-outlet /></main> }
        @if (!onNotes()) { <button class="fab" aria-label="Adicionar movimento" (click)="sheets.openForm('mov')">+</button> }
        <nav class="tabbar">
          <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }"><app-icon name="mes" /><span>Mês</span></a>
          <a routerLink="/acertos" routerLinkActive="on"><app-icon name="acertos" /><span>Acertos</span></a>
          <a routerLink="/etiquetas" routerLinkActive="on"><app-icon name="etiquetas" /><span>Etiquetas</span></a>
          <a routerLink="/graficos" routerLinkActive="on"><app-icon name="graficos" /><span>Gráficos</span></a>
          <a routerLink="/notas" routerLinkActive="on"><app-icon name="notas" /><span>Notas</span></a>
        </nav>
      }
    }
    @for (s of sheets.stack(); track s.id) {
      <div class="sheet-wrap" [class.closing]="s.closing">
        <div class="sheet-bg" (click)="sheets.close()"></div>
        <div class="sheet"><ng-container *ngComponentOutlet="s.component; inputs: s.inputs" /></div>
      </div>
    }
    @if (toast.current(); as t) { <div class="toast" [class.err]="t.error" role="status">{{ t.text }}</div> }`,
})
export class App {
  private auth = inject(AuthService);
  protected data = inject(DataService);
  protected sheets = inject(SheetService);
  protected toast = inject(ToastService);
  private theme = inject(ThemeService); // aplica o tema logo ao arrancar
  private swUpdate = inject(SwUpdate);
  protected phase = signal<Phase>('loading');
  private router = inject(Router);
  /** nas notas não aparece o botão + (é para movimentos) */
  protected onNotes = toSignal(this.router.events.pipe(
    filter((e) => e instanceof NavigationEnd), map(() => this.router.url.startsWith('/notas'))), { initialValue: false });

  constructor() {
    this.sheets.forms.mov = TxFormComponent;
    this.sheets.forms.extra = ExtraFormComponent;
    this.sheets.forms.income = IncomeFormComponent;
    this.boot();
    // Ao voltar à app (ex.: depois de registar algo no Mac), volta a ler os dados
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.phase() === 'ready' && !this.sheets.stack().length) this.data.reload();
    });
    // Quando há uma versão nova da app publicada, atualiza
    if (this.swUpdate.isEnabled) {
      this.swUpdate.versionUpdates.subscribe((e) => {
        if (e.type === 'VERSION_READY' && !this.sheets.stack().length) document.location.reload();
      });
    }
  }

  private async boot() {
    if (!this.auth.configured) {
      if (localStorage.getItem('money-demo-on')) return this.startDemo();
      return this.phase.set('setup');
    }
    const user = await this.auth.currentUser();
    if (!user) return this.phase.set('login');
    this.startSupabase();
  }
  startDemo() {
    localStorage.setItem('money-demo-on', '1');
    this.phase.set('ready');
    this.data.init(new LocalStore(), true);
  }
  startSupabase() {
    this.phase.set('ready');
    this.data.init(new SupaStore(this.auth.client!, this.auth.user()!.id), false);
  }
}
