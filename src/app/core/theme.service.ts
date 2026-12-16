// Tema da app (automático/claro/escuro) e cor de destaque. Fica guardado neste dispositivo.
import { Injectable, signal, effect } from '@angular/core';

export type ThemeMode = 'auto' | 'light' | 'dark';
export const ACCENTS = [
  { id: 'verde', label: 'Verde', color: '#0d8a5f' },
  { id: 'azul', label: 'Azul', color: '#0a64d8' },
  { id: 'roxo', label: 'Roxo', color: '#6a4ce2' },
  { id: 'laranja', label: 'Laranja', color: '#d4570b' },
  { id: 'rosa', label: 'Rosa', color: '#cc2f6b' },
] as const;
export type AccentId = (typeof ACCENTS)[number]['id'];

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly mode = signal<ThemeMode>((localStorage.getItem('theme-mode') as ThemeMode) || 'auto');
  readonly accent = signal<AccentId>((localStorage.getItem('theme-accent') as AccentId) || 'verde');
  private media = window.matchMedia('(prefers-color-scheme: dark)');
  private systemDark = signal(this.media.matches);

  constructor() {
    this.media.addEventListener('change', (e) => this.systemDark.set(e.matches));
    effect(() => {
      const mode = this.mode();
      const dark = mode === 'dark' || (mode === 'auto' && this.systemDark());
      const root = document.documentElement;
      root.dataset['theme'] = dark ? 'dark' : 'light';
      root.dataset['accent'] = this.accent();
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
      localStorage.setItem('theme-mode', mode);
      localStorage.setItem('theme-accent', this.accent());
    });
  }
}
