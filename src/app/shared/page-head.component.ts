// Cabeçalho das páginas: voltar (opcional), roda dentada das definições, título e subtítulo
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-page-head',
  imports: [RouterLink, IconComponent],
  template: `
    <header class="phead">
      <div class="phead-top">
        @if (back()) { <a class="back" [routerLink]="back()">‹ Voltar</a> } @else { <span></span> }
        @if (settings()) { <a class="icon-btn gear" routerLink="/definicoes" aria-label="Definições"><app-icon name="gear" /></a> }
      </div>
      <h1>{{ title() }}</h1>
      @if (sub()) { <p class="muted">{{ sub() }}</p> }
    </header>`,
})
export class PageHeadComponent {
  readonly title = input.required<string>();
  readonly sub = input('');
  readonly back = input<string | null>(null);
  readonly settings = input(true);
}
