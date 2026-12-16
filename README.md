# Money

App web (PWA) para registar gastos mensais, feita para o iPhone. Custo: 0 €.
Usa GitHub Pages para o site e Supabase para a base de dados e o login.

## Publicar (cerca de 15 minutos, só uma vez)

### 1. Supabase (base de dados)
1. Em [supabase.com](https://supabase.com), cria um projeto novo (**New project**). Para ficar perto de Portugal, escolhe a região *West EU (Paris)* ou *Central EU (Frankfurt)*.
2. Abre **SQL Editor → New query**, cola o conteúdo de `supabase/schema.sql` e carrega em **Run**.
3. Em **Project Settings → API** (ou no botão **Connect**), copia o **Project URL** e a chave **anon / publishable**.
4. Cola os dois valores em `config.js`.
   A chave anon pode ser pública: as regras de segurança (RLS) do schema garantem que cada conta só vê os seus próprios dados.

### 2. GitHub Pages (site)
1. Cria um repositório novo e **público** (ex.: `money`). Num plano gratuito, o GitHub Pages só funciona com repositórios públicos. O repositório só tem código; os teus dados ficam no Supabase.
2. Envia todos os ficheiros desta pasta (no site do GitHub: **Add file → Upload files**, e arrasta a pasta toda).
3. Vai a **Settings → Pages → Build and deployment**: em *Source* escolhe **Deploy from a branch**, depois a branch **main**, a pasta **/ (root)**, e carrega em **Save**.
4. Passado 1 minuto, a app fica em `https://<o-teu-utilizador>.github.io/money/`.

### 3. Ligar as duas partes
1. No Supabase, vai a **Authentication → URL Configuration** e põe esse endereço em **Site URL**.
2. No iPhone, abre o endereço no Safari e toca em **Partilhar → Adicionar ao ecrã principal**.
3. Abre a app a partir do ícone, toca em **Primeira vez? Criar conta** e confirma o email.
   Se preferires não ter de confirmar o email: Authentication → Sign In / Providers → Email → desliga *Confirm email*.
4. **Importante:** depois de criares a tua conta, vai a **Authentication → Sign In / Providers** e desliga **Allow new users to sign up**. Assim mais ninguém consegue criar conta na tua app.

### 4. Importar o histórico de 2026
Guarda o `historico-2026.json` no iCloud Drive (ou abre a app no Mac). Depois, na app, vai a **Mais → Importar ficheiro .json**.

## Como funciona
- **Valor atual** = saldo inicial + rendimentos + gastos e recebimentos + à parte.
- O **saldo inicial** passa sozinho do fecho do mês anterior. Para o fixar à mão, toca em "Saldo inicial".
- **À parte** são movimentos que mexem no saldo mas não contam como gasto:
  - dívidas: quando te pagam, marcas como paga e o dinheiro volta ao saldo nesse mês;
  - investimentos;
  - recebidos (prendas, apostas);
  - grupos (ex.: viagem a Paris);
  - ajustes.
- **Etiquetas** (ex.: Natal) agrupam gastos normais sem mexer no saldo. Grupos e etiquetas com o mesmo nome aparecem juntos no mesmo total.
- No campo do valor podes fazer contas: `36,2-24,6`.
- **Conferir com o banco**: escreves o saldo do banco e a app diz-te se bate certo.

## Notas
- No plano gratuito, o Supabase pausa o projeto ao fim de 7 dias sem utilização. Se acontecer, reativa-o no painel; os dados não se perdem.
- De vez em quando, faz **Mais → Exportar cópia de segurança**.
- Sem `config.js` preenchido, a app abre em modo demonstração, com os dados guardados só nesse dispositivo.
