# Money

App web (PWA) para registar gastos mensais, feita para o iPhone. Custo: 0 €.
Usa **Angular 22**, **Supabase** (base de dados e login) e **GitHub Pages** (site).

- **App:** https://ruineto015.github.io/money-manager/
- **Publicar:** cada push para `main` publica a app automaticamente, através do GitHub Actions (`.github/workflows/deploy.yml`).

## Desenvolver

```bash
npm install
npm run start:demo   # http://localhost:4200, modo demonstração (dados só no browser)
npm start            # http://localhost:4200, ligado ao Supabase verdadeiro
npm run build        # build de produção em dist/money-manager/browser
```

## Estrutura

```
src/
├── environments/        URL e chave publishable do Supabase (environment.demo.ts = sem Supabase)
├── styles.css           Todos os estilos (temas claro/escuro e cores de destaque)
└── app/
    ├── app.ts           Estrutura: entrada, separadores, folhas (formulários) e avisos
    ├── app.routes.ts    Páginas (endereços com #, ex.: /#/acertos)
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
    └── features/        Páginas e formulários
        ├── month/           Página inicial (um mês)
        ├── acertos/         Acertos
        ├── tags/            Etiquetas (lista e detalhe)
        ├── charts/          Gráficos
        ├── settings/        Definições (conta, aspeto, empresas, categorias, dados)
        ├── auth/            Entrada
        └── forms/           Formulários (movimento, acerto, rendimento) e folhas pequenas
supabase/
├── schema.sql           Base de dados completa, para instalações novas
└── updates/             Atualizações à base de dados, por data, para correr uma vez no SQL Editor
```

## Como funciona
- **Gasto do mês:** a soma dos movimentos do mês, como os "Gastos Totais" do Excel. É o número grande da página inicial.
- **Valor atual** = saldo inicial + rendimentos + gastos e recebimentos + acertos. Serve para conferir com o banco.
- **Saldo inicial:** passa sozinho do fecho do mês anterior. Para o fixar à mão, toca em "Saldo inicial".
- **Meses:** só podes navegar entre o primeiro mês com dados e o mês atual.
- **Acertos:** mexem no saldo mas não contam como gasto. Há cinco tipos:
  - **Dívida:** volta ao saldo quando marcares como paga;
  - **Investimento**;
  - **Recebido:** prendas, apostas, reembolsos;
  - **Gasto à parte:** por exemplo, uma viagem;
  - **Ajuste:** dinheiro vivo, taxas, transferências entre contas.
- **Etiquetas** (ex.: Natal, Paris): juntam movimentos e acertos de vários meses. Para criar, mudar o nome ou apagar, usa o separador Etiquetas (botão Editar). Apagar uma etiqueta não apaga os movimentos.
- **Empresas e categorias** (⚙ Definições): criar, ordenar, mudar o nome, esconder e apagar. Ao apagar uma que está a ser usada, escolhes para onde passam os movimentos. No caso das empresas, também podes apagar os rendimentos.
- **Aspeto** (⚙ Definições): tema automático, claro ou escuro, e cor de destaque. Fica guardado no dispositivo.

## Dar acesso a amigos
Cada conta só vê os seus próprios dados, porque as regras de segurança (RLS) ficam na base de dados. Uma conta nova começa com as categorias padrão, sem empresas e sem etiquetas.

Como os registos estão fechados, és tu que crias as contas:
1. No Supabase, vai a **Authentication → Users → Add user → Create new user**.
2. Escreve o email e uma palavra-passe temporária, e marca **Auto Confirm User**.
3. Envia ao teu amigo o link da app e a palavra-passe temporária.
4. Ele muda a palavra-passe em **⚙ Definições → Mudar palavra-passe**.

## Publicar uma instalação nova
1. **Supabase:** cria um projeto e corre `supabase/schema.sql` no SQL Editor. Copia o Project URL e a chave *publishable* para `src/environments/environment.ts`.
2. **GitHub:** em Settings → Pages → *Build and deployment*, escolhe **Source: GitHub Actions**.
3. **Base href:** se o repositório não se chamar `money-manager`, muda `--base-href` em `.github/workflows/deploy.yml`.
4. **Supabase → Authentication → URL Configuration:** põe o endereço do site em **Site URL**.
5. **Supabase → Sign In / Providers:** depois de criares a tua conta, desliga **Allow new users to sign up**.
6. **iPhone:** abre o site no Safari e escolhe Partilhar → Adicionar ao ecrã principal.

## Notas
- No plano gratuito, o Supabase pausa o projeto ao fim de 7 dias sem utilização. Se acontecer, reativa-o no painel; os dados não se perdem.
- De vez em quando, faz **⚙ Definições → Exportar cópia de segurança**.
- Não faças commit de ficheiros `.json` com dados: o `.gitignore` já os exclui.

## Histórico de alterações

### 16/12/2026: v3 (Angular)
**Requer mudar o GitHub Pages para "Source: GitHub Actions"** (Settings → Pages).
- A app foi migrada para **Angular 22**: componentes, signals, TypeScript e service worker do Angular. O deploy passa a ser automático, pelo GitHub Actions.
- "À parte" passou a chamar-se **Acertos**.
- A página Acertos já não mostra as dívidas pagas.
- **Empresas e categorias** podem ser apagadas: escolhes para onde passam os movimentos, ou, nas empresas, apagas também os rendimentos.
- Tocar numa empresa ou categoria abre as opções: mudar o nome, esconder/mostrar e apagar.
- **Etiquetas:** botão **Editar** no separador, para mudar o nome e apagar diretamente da lista.
- Ícone das definições trocado por uma roda dentada.
- **Aspeto** nas Definições: tema automático, claro ou escuro, e cor de destaque (verde, azul, roxo, laranja, rosa).
- Lista de movimentos:
  - o separador já não mostra o número de movimentos;
  - as datas aparecem como "15 dez, terça".
- As confirmações e os nomes novos passaram a usar folhas da própria app, em vez das janelas do browser.
- Criar uma etiqueta ou empresa dentro de um formulário já não abre uma janela: aparece um campo ali mesmo.

### 16/12/2026: v2
**Requer correr `supabase/updates/2026-12-16-empresas-etiquetas.sql` no SQL Editor.**
- O número grande da página inicial passa a ser o gasto do mês, com Fixo/Variável. O valor atual aparece logo abaixo.
- Navegação limitada ao primeiro mês com dados e ao mês atual. Também deixa de ser possível registar datas futuras.
- Novo separador Etiquetas, com totais de todos os meses e divisão por mês.
- Empresas geríveis e cada pessoa tem as suas. Contas de amigos.
- Os 14 599,23 € de agosto deixam de contar como investimento: passam a Ajuste "Mudança de banco".
- Correções:
  - sem zoom ao tocar duas vezes num botão;
  - sem total por dia na lista;
  - sem texto de exemplo na descrição;
  - o exemplo dos rendimentos passou a `1500+500`.

### 16/12/2026: v1
- Primeira versão (HTML/CSS/JS): meses, rendimentos, movimentos, acertos, conferir com o banco, gráficos, importação do histórico de 2026 do Excel e login com Supabase.
