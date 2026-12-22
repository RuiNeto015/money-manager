import { Routes } from '@angular/router';
import { MonthPage } from './features/month/month.page';
import { AcertosPage } from './features/acertos/acertos.page';
import { TagsPage, TagPage } from './features/tags/tags.page';
import { ChartsPage } from './features/charts/charts.page';
import { SettingsPage } from './features/settings/settings.page';
import { NotesPage, NotePage } from './features/notes/notes.page';

// Endereços com "#" (ex.: .../money-manager/#/acertos), para funcionarem no GitHub Pages
export const routes: Routes = [
  { path: '', component: MonthPage, title: 'Money' },
  { path: 'acertos', component: AcertosPage, title: 'Acertos · Money' },
  { path: 'etiquetas', component: TagsPage, title: 'Etiquetas · Money' },
  { path: 'etiquetas/:name', component: TagPage, title: 'Etiqueta · Money' },
  { path: 'graficos', component: ChartsPage, title: 'Gráficos · Money' },
  { path: 'notas', component: NotesPage, title: 'Notas · Money' },
  { path: 'notas/:id', component: NotePage, title: 'Nota · Money' },
  { path: 'definicoes', component: SettingsPage, title: 'Definições · Money' },
  // endereços da versão antiga
  { path: 'aparte', redirectTo: 'acertos' },
  { path: 'mais', redirectTo: 'definicoes' },
  { path: '**', redirectTo: '' },
];
