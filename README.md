# Money

App web (PWA) para registar gastos mensais, feita para o iPhone. Custo: 0 €.
Usa GitHub Pages para o site e Supabase para a base de dados e o login.

- **App:** https://ruineto015.github.io/money-manager/
- **Código:** HTML, CSS e JavaScript simples, sem frameworks nem passo de build. Para publicar, basta fazer push para `main`.

## Estrutura

| Ficheiro | O que tem |
|---|---|
| `index.html` | Página única da app |
| `config.js` | URL e chave publishable do Supabase |
| `css/app.css` | Estilos (modo claro e escuro) |
| `js/app.js` | Ecrãs, formulários, cálculo do saldo e ações |
| `js/store.js` | Acesso aos dados: Supabase, ou o browser no modo demonstração |
| `js/charts.js` | Gráficos em SVG, sem dependências |
| `js/expr.js` | Contas no campo do valor (`36,2-24,6`) |
| `sw.js` | Service worker: a app abre mesmo sem rede |
| `supabase/schema.sql` | Base de dados completa, para instalações novas |
| `supabase/updates/` | Atualizações à base de dados, por data, para correr uma vez no SQL Editor |

## Como funciona
- **Gasto do mês:** a soma dos movimentos do mês, como os "Gastos Totais" do Excel. É o número grande da página inicial.
- **Valor atual** = saldo inicial + rendimentos + gastos e recebimentos + à parte. Serve para conferir com o banco.
- **Saldo inicial:** passa sozinho do fecho do mês anterior. Para o fixar à mão, toca em "Saldo inicial".
- **Meses:** só podes navegar entre o primeiro mês com dados e o mês atual.
- **À parte:** movimentos que mexem no saldo mas não contam como gasto. Há cinco tipos:
  - **Dívida:** quando te pagam, marcas como paga e o dinheiro volta ao saldo nesse mês;
  - **Investimento**;
  - **Recebido:** prendas, apostas, reembolsos;
  - **Gasto à parte:** por exemplo, uma viagem;
  - **Ajuste:** dinheiro vivo, taxas, transferências entre contas (ex.: mudança de banco).
- **Etiquetas** (ex.: Natal, Paris): juntam movimentos e à parte de vários meses, e têm um separador próprio. Podem ser criadas, renomeadas e apagadas. Apagar uma etiqueta não apaga os movimentos.
- **Empresas e categorias:** cada pessoa gere as suas em ⚙ Definições.
- **Valor:** podes escrever contas, como `36,2-24,6`.

## Dar acesso a amigos
Cada conta só vê os seus próprios dados, porque as regras de segurança (RLS) ficam na base de dados. Uma conta nova começa com as categorias padrão, sem empresas e sem etiquetas.

Como os registos estão fechados (*Allow new users to sign up* desligado), és tu que crias as contas:
1. No Supabase, vai a **Authentication → Users → Add user → Create new user**.
2. Escreve o email e uma palavra-passe temporária, e marca **Auto Confirm User**.
3. Envia ao teu amigo o link da app e a palavra-passe temporária.
4. Ele entra e muda a palavra-passe em **⚙ Definições → Mudar palavra-passe**.

Também podes usar **Send invitation**: o amigo recebe um email, entra pelo link e define a palavra-passe em ⚙ Definições. No plano gratuito, o Supabase envia poucos emails por hora, por isso o primeiro método é mais fiável.

## Publicar uma instalação nova
1. **Supabase:** cria um projeto, corre `supabase/schema.sql` no SQL Editor e copia o Project URL e a chave *publishable* para `config.js`.
2. **GitHub:** vai a Settings → Pages → *Deploy from a branch* → `main` → `/ (root)`.
3. **Supabase → Authentication → URL Configuration:** põe o endereço do site em **Site URL**.
4. **Supabase → Authentication → Sign In / Providers:** depois de criares a tua conta, desliga **Allow new users to sign up**.
5. **iPhone:** abre o site no Safari e escolhe Partilhar → Adicionar ao ecrã principal.

## Notas
- No plano gratuito, o Supabase pausa o projeto ao fim de 7 dias sem utilização. Se acontecer, reativa-o no painel; os dados não se perdem.
- De vez em quando, faz **⚙ Definições → Exportar cópia de segurança**.
- Sem `config.js` preenchido, a app abre em modo demonstração, com os dados guardados só nesse dispositivo.
- Não faças commit de ficheiros `.json` com dados: o `.gitignore` já os exclui.

## Histórico de alterações

### 16/12/2026: v2
**Requer correr `supabase/updates/2026-12-16-empresas-etiquetas.sql` no SQL Editor.**
- Página inicial: o número grande passa a ser o **gasto do mês**, com a divisão Fixo/Variável. O valor atual aparece logo abaixo.
- Navegação entre meses limitada ao primeiro mês com dados e ao mês atual. Também não é possível registar datas em meses futuros.
- Novo separador **Etiquetas**: total de cada etiqueta somando todos os meses, com divisão por mês. Permite criar, renomear e apagar etiquetas.
- As etiquetas deixaram de aparecer por mês na página inicial.
- No à parte, o campo "Grupo" passou a ser **Etiqueta**, a mesma usada nos movimentos. O tipo "Grupo" chama-se agora **Gasto à parte**.
- Página **À parte**: dívidas por pagar no topo, depois uma lista por tipo para o ano escolhido. Saiu o total investido e saíram os emojis.
- **Empresas geríveis** (criar, renomear, ordenar, esconder) em ⚙ Definições. Cada pessoa tem as suas.
- "Mais" passou para **⚙ Definições** (botão no canto superior direito). Novo: **Mudar palavra-passe**.
- Contas de amigos: cada conta começa sem empresas e com as categorias padrão.
- Os 14 599,23 € de agosto deixam de contar como investimento: passam a Ajuste "Mudança de banco".
- Correções:
  - deixa de haver zoom ao tocar duas vezes seguidas num botão;
  - a lista de movimentos já não mostra o total por dia;
  - o campo de descrição do à parte já não tem texto de exemplo;
  - o exemplo dos rendimentos passou a `1500+500`.
- Cópias de segurança passam a incluir empresas e etiquetas (versão 2 do ficheiro).

### 16/12/2026: v1
- Primeira versão: meses, rendimentos, movimentos com categorias e Fixo/Variável, à parte, conferir com o banco, gráficos, importação do histórico de 2026 do Excel, login com Supabase.
- O link de confirmação do email de registo volta sempre para a app.
