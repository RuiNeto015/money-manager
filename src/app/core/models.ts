// Tipos dos dados guardados no Supabase (ver supabase/schema.sql)

export interface Category {
  id: string;
  name: string;
  position: number;
  archived: boolean;
}

/** Empresa / origem de rendimento */
export interface Source {
  id: string;
  name: string;
  position: number;
  archived: boolean;
}

export interface Tag {
  id: string;
  name: string;
}

/** Só existe para meses com o saldo inicial fixado à mão */
export interface MonthRow {
  year: number;
  month: number;
  opening_override: number | null;
  notes?: string | null;
}

export interface Income {
  id: string;
  year: number;
  month: number;
  source: string;
  amount: number;
  expr: string | null;
  created_at?: string;
}

export type Kind = 'fixo' | 'variavel';

/** Movimento da tabela principal (negativo = gasto) */
export interface Tx {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
  expr: string | null;
  kind: Kind;
  tags: string[];
  created_at?: string;
}

export type ExtraType = 'divida' | 'investimento' | 'recebido' | 'grupo' | 'ajuste';

/** Acerto: mexe no saldo, mas não conta como gasto (tabela "extras") */
export interface Extra {
  id: string;
  date: string;
  type: ExtraType;
  description: string;
  amount: number;
  expr: string | null;
  /** etiqueta opcional */
  group_name: string | null;
  /** só para dívidas: quando foi paga */
  settled_date: string | null;
  created_at?: string;
}

/** Nota em texto simples: a primeira linha serve de título */
export interface Note {
  id: string;
  content: string;
  created_at?: string;
  updated_at: string;
}

export interface DB {
  categories: Category[];
  sources: Source[];
  tags: Tag[];
  months: MonthRow[];
  incomes: Income[];
  transactions: Tx[];
  extras: Extra[];
  notes: Note[];
  /** tabelas que ainda não existem no Supabase (atualização por correr) */
  _missing: string[];
}

export type Table = Exclude<keyof DB, '_missing'>;

export const EMPTY_DB: DB = {
  categories: [], sources: [], tags: [], months: [], incomes: [], transactions: [], extras: [], notes: [], _missing: [],
};

// A ordem aqui é a ordem das secções na página Acertos
export const EXTRA_TYPES: Record<ExtraType, { label: string; plural: string; hint: string; sign: 1 | -1 }> = {
  divida: { label: 'Dívida', plural: 'Dívidas por pagar', hint: 'Alguém me deve. Volta ao saldo quando marcares como paga.', sign: -1 },
  investimento: { label: 'Investimento', plural: 'Investimentos', hint: 'Trade Republic, PPR, ações…', sign: -1 },
  recebido: { label: 'Recebido', plural: 'Recebidos', hint: 'Prendas, apostas, reembolsos', sign: 1 },
  grupo: { label: 'Gasto à parte', plural: 'Gastos à parte', hint: 'Gastos que não queres contar no mês (ex.: viagem)', sign: -1 },
  ajuste: { label: 'Ajuste', plural: 'Ajustes', hint: 'Dinheiro vivo, taxas, transferências entre contas', sign: -1 },
};

/** Categorias com que cada conta nova começa */
export const DEFAULT_CATEGORIES = ['Almoço/Jantar', 'Café', 'Carro', 'Diversão', 'Fitness', 'Outros', 'Prendas', 'Recebimentos',
  'Roupa', 'Subscrições', 'Telemóvel', 'Levantamentos', 'Saúde', 'Investimentos', 'Desperdício', 'Necessidades', 'Viagens'];
