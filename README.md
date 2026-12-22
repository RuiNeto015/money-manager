# Money

App pessoal para controlar o dinheiro mês a mês, feita para usar no iPhone. Substitui o Excel onde se apontavam todos os gastos.

- **App:** https://ruineto015.github.io/money-manager/ (no iPhone: Safari → Partilhar → Adicionar ao ecrã principal)
- **Custo:** 0 €. GitHub Pages e Supabase no plano gratuito.
- **Histórico de alterações:** [`changelog/`](changelog/README.md)

## O que a app faz

O objetivo é saber **quanto se gastou** em cada mês e confirmar que **as contas batem certo com o banco**.

| Conceito | O que é |
|---|---|
| **Movimento** | Um gasto ou uma entrada do dia a dia: data, motivo, categoria, valor e Fixo/Variável. Pode ter etiquetas. |
| **Gasto do mês** | Soma dos movimentos do mês (como os "Gastos Totais" do Excel). É o número grande da página inicial. |
| **Rendimento** | Salário recebido de uma empresa num mês. Se vier em várias transferências, soma-se: `1500+500`. |
| **Acerto** | Dinheiro que entra ou sai da conta mas **não é gasto**: dívidas (alguém te deve), investimentos, recebidos (prendas, apostas), gastos à parte (ex.: viagem) e ajustes (dinheiro vivo, taxas, transferências entre contas). |
| **Valor atual** | Saldo inicial + rendimentos + movimentos + acertos. Deve bater certo com o banco, e o botão "Conferir com o banco" mostra a diferença. |
| **Saldo inicial** | É o valor atual do mês anterior. Pode ser fixado à mão (ex.: quando se muda de banco). |
| **Etiqueta** | Junta movimentos e acertos de vários meses, ex.: "Natal" (prendas em novembro e dezembro) ou "Paris". Não mexe em valores. |
| **Categoria / Empresa** | Listas que cada pessoa gere nas Definições. |
| **Nota** | Texto simples, sem ligação aos valores. A primeira linha é o título e a nota guarda-se sozinha. |

**Exemplos do que mexe em quê:**
- Apagar um **movimento** muda o gasto do mês e o valor atual.
- Apagar um **acerto** muda o valor atual, mas não o gasto.
- Apagar uma **etiqueta** só a tira dos movimentos, sem mexer em valores.
- Uma alteração no valor atual passa para os meses seguintes, até ao primeiro mês com o saldo inicial fixado.

**Páginas:** Mês · Acertos · Etiquetas · Gráficos · Notas · ⚙ Definições (conta, aspeto, empresas, categorias, cópias de segurança).

Cada conta só vê os seus próprios dados, por isso amigos podem usar a mesma app (ver [Dar acesso a amigos](#dar-acesso-a-amigos)).

## Arquitetura

```
 iPhone / browser                      GitHub                        Supabase (plano gratuito)
┌──────────────────────┐   push   ┌─────────────────────┐        ┌──────────────────────────┐
│ App Angular (PWA)    │◀─────────│ GitHub Pages        │        │ Auth: email + password   │
│ - signals (estado)   │  serve   │ (site estático)     │        │ Postgres + RLS           │
│ - service worker     │          └─────────▲───────────┘        │  categories, sources,    │
│   (abre sem rede)    │                    │ build              │  tags, notes, months,    │
│                      │          ┌─────────┴───────────┐        │  incomes, transactions,  │
│                      │          │ GitHub Actions      │        │  extras                  │
│                      │          │                     │        └────────────▲─────────────┘
│                      │          │ npm ci + ng build   │                     │
│                      │──────────┴─────────────────────┴─────────────────────┘
└──────────────────────┘         supabase-js (HTTPS, chave publishable + sessão do utilizador)
```

- **Frontend:** Angular 22 com componentes standalone, signals e sem zone.js. É uma SPA com endereços em `#` (ex.: `/#/acertos`), para funcionar no GitHub Pages sem configuração extra. É instalável como app (PWA) e o service worker do Angular guarda a app para abrir sem rede.
- **Dados:** o Supabase guarda tudo em Postgres. A app fala diretamente com a base de dados através do `supabase-js`, sem servidor próprio. A segurança está nas regras **RLS** (`user_id = auth.uid()`): cada conta só lê e escreve as suas linhas. Por isso a chave *publishable* pode estar no código.
- **Estado na app:** o `DataService` carrega todos os dados do utilizador uma vez (são poucos milhares de linhas por ano) para *signals*. Tudo o que se vê (saldo de cada mês, totais, gráficos) é calculado com `computed()`. Cada alteração vai ao Supabase e atualiza o signal.
- **Cálculo do saldo** (`DataService.ledger`): para cada mês, desde o primeiro com dados, faz `fecho = inicial + rendimentos + movimentos + acertos`. O inicial é o fecho anterior ou o valor fixado. As dívidas entram no mês em que são criadas e voltam no mês em que são pagas.
- **Modo demonstração:** o build `demo` troca o Supabase por `localStorage`. Serve para testar sem mexer nos dados verdadeiros.
- **Deploy:** cada push para `main` faz o GitHub Actions correr `ng build --base-href /money-manager/` e publicar em GitHub Pages.

### Base de dados

| Tabela | Conteúdo |
|---|---|
| `transactions` | Movimentos: `date`, `description`, `category`, `amount` (negativo = gasto), `expr` (a conta escrita), `kind` (fixo/variavel), `tags[]` |
| `incomes` | Rendimentos: `year`, `month`, `source` (empresa), `amount`, `expr` |
| `extras` | Acertos: `type` (divida, investimento, recebido, grupo, ajuste), `amount`, `group_name` (etiqueta), `settled_date` (dívida paga) |
| `months` | Só para meses com o saldo inicial fixado (`opening_override`) |
| `categories`, `sources`, `tags` | Listas de cada utilizador (nome, ordem, escondida) |
| `notes` | Notas: `content` (texto simples), `updated_at` |

Todas as tabelas têm `user_id` e a mesma regra RLS. O esquema completo está em `supabase/schema.sql`. As alterações posteriores estão em `supabase/updates/`, para correr uma vez no SQL Editor.

### Código

```
src/
├── environments/        URL e chave publishable do Supabase (environment.demo.ts = sem Supabase)
├── styles.css           Todos os estilos (temas claro/escuro e cores de destaque)
└── app/
    ├── app.ts           Estrutura: entrada, separadores, folhas (formulários) e avisos
    ├── app.routes.ts    Páginas
    ├── core/            Lógica sem ecrãs
    │   ├── models.ts        Tipos de dados, tipos de acerto, categorias iniciais
    │   ├── data.service.ts  Estado (signals), cálculo do saldo, todas as alterações, importar/exportar
    │   ├── store.ts         Acesso aos dados: Supabase ou localStorage (modo demonstração)
    │   ├── auth.service.ts  Login, criar conta, mudar palavra-passe
    │   ├── theme.service.ts Tema e cor de destaque (guardados no dispositivo)
    │   ├── ui.service.ts    Avisos e folhas
    │   ├── format.ts        Valores em euros, datas e meses
    │   └── expr.ts          Contas no campo do valor (36,2-24,6)
    ├── shared/          Componentes reutilizáveis: ícones, chips, campo do valor, gráficos, linhas, cabeçalhos
    └── features/        Uma pasta por página, e os formulários
        ├── month/  acertos/  tags/  charts/  notes/  settings/  auth/
        └── forms/           Movimento, acerto, rendimento e folhas pequenas (confirmar, nome, palavra-passe)
supabase/
├── schema.sql           Base de dados completa, para instalações novas
└── updates/             Scripts SQL de cada atualização
changelog/               Uma página por versão
```

## Desenvolver

```bash
npm install
npm run start:demo   # http://localhost:4200, modo demonstração (dados só no browser)
npm start            # http://localhost:4200, ligado ao Supabase verdadeiro
npm run build        # build de produção em dist/money-manager/browser
```

Ao publicar uma versão nova:
1. Acrescenta um ficheiro em `changelog/` e uma linha à tabela em `changelog/README.md`.
2. Se a base de dados mudar, acrescenta o script SQL a `supabase/updates/` e atualiza também `supabase/schema.sql`.

## Dar acesso a amigos
Uma conta nova começa com as categorias padrão, sem empresas e sem etiquetas. Como os registos estão fechados, és tu que crias as contas:
1. No Supabase, vai a **Authentication → Users → Add user → Create new user**.
2. Escreve o email e uma palavra-passe temporária, e marca **Auto Confirm User**.
3. Envia ao teu amigo o link da app e a palavra-passe temporária.
4. Ele muda a palavra-passe em **⚙ Definições → Mudar palavra-passe**.

## Instalação nova (outra cópia da app)
1. **Supabase:** cria um projeto e corre `supabase/schema.sql` no SQL Editor. Copia o Project URL e a chave *publishable* para `src/environments/environment.ts`.
2. **GitHub:** em Settings → Pages, escolhe **Source: GitHub Actions**. Se o repositório não se chamar `money-manager`, muda o `--base-href` em `.github/workflows/deploy.yml`.
3. **Supabase → Authentication → URL Configuration:** põe o endereço do site em **Site URL**.
4. **Supabase → Sign In / Providers:** depois de criares a tua conta, desliga **Allow new users to sign up**.

## Notas
- No plano gratuito, o Supabase pausa o projeto ao fim de 7 dias sem utilização. Se acontecer, reativa-o no painel; os dados não se perdem.
- De vez em quando, faz **⚙ Definições → Exportar cópia de segurança**.
- Não faças commit de ficheiros `.json` com dados: o `.gitignore` já os exclui.
