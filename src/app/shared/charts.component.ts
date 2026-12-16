// Componentes de gráficos: barras verticais, linha e barras horizontais
import { Component, ElementRef, afterRenderEffect, computed, inject, input } from '@angular/core';
import { barChart, lineChart } from './charts-draw';
import { money } from '../core/format';

export interface Series { name: string; color: string; values: number[] }

@Component({ selector: 'app-bar-chart', template: '' })
export class BarChartComponent {
  private el = inject(ElementRef).nativeElement as HTMLElement;
  readonly labels = input.required<string[]>();
  readonly series = input.required<Series[]>();
  constructor() {
    afterRenderEffect(() => barChart(this.el, { labels: this.labels(), series: this.series() }));
  }
}

@Component({ selector: 'app-line-chart', template: '' })
export class LineChartComponent {
  private el = inject(ElementRef).nativeElement as HTMLElement;
  readonly labels = input.required<string[]>();
  readonly values = input.required<number[]>();
  readonly name = input('Saldo');
  constructor() {
    afterRenderEffect(() => lineChart(this.el, { labels: this.labels(), values: this.values(), name: this.name() }));
  }
}

export interface HbarRow { label: string; value: number }

/** Barras horizontais com nome e valor (positivos a verde) */
@Component({
  selector: 'app-hbars',
  template: `
    <div class="hbars">
      @for (r of rows(); track r.label) {
        <div class="hbar">
          <div class="hbar-top"><span>{{ r.label }}</span><span [class.pos]="r.value > 0">{{ fmt(r.value) }}</span></div>
          <div class="hbar-track"><div class="hbar-fill" [class.pos]="r.value > 0" [style.width.%]="(abs(r.value) / max()) * 100"></div></div>
        </div>
      }
    </div>`,
})
export class HbarsComponent {
  readonly rows = input.required<HbarRow[]>();
  protected max = computed(() => Math.max(...this.rows().map((r) => Math.abs(r.value)), 1));
  protected abs = Math.abs;
  protected fmt = (v: number) => money(v, true);
}
