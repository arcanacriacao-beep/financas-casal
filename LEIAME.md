# Finanças do casal

App web para o celular (instala na tela de início), com login da Jéssie e da Sônia e os mesmos dados nos dois aparelhos.

- Página: GitHub Pages (grátis). Esta pasta (`app`) não tem nenhum dado de vocês e pode ir para um repositório público.
- Dados e login: Supabase (grátis). Só os dois e-mails liberados entram.
- A pasta `privado` (planejamento, e-mails, testes) fica com vocês e **não** vai para o GitHub.
- Sem integração bancária: as faturas e extratos entram por arquivo CSV ou OFX.

## Colocar no ar (uma vez, ~10 minutos)

1. **Supabase**: crie uma conta em supabase.com e um projeto novo (região São Paulo).
   - Abra **SQL Editor › New query**, cole todo o arquivo `privado/setup.sql` e clique em **Run**.
   - Em **Authentication › Sign In / Providers › Email**, deixe "Confirm email" ligado (recomendado).
   - Em **Authentication › URL Configuration**, ponha em *Site URL* o endereço do GitHub Pages (passo 2).
   - Em **Project Settings › API**, copie *Project URL* e a chave *anon public*.
2. **GitHub**: crie um repositório (pode ser público: não há dados nele), envie os arquivos da pasta `app` e ligue
   **Settings › Pages › Deploy from a branch › main / root**. O endereço fica `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.
3. Edite `js/config.js` e cole a URL e a chave do passo 1. Envie de novo.
4. No celular, abra o endereço, toque em **Primeiro acesso: criar senha**, confirme o e-mail e entre.
   - iPhone: Safari › Compartilhar › **Adicionar à Tela de Início**.
   - Android: Chrome › menu › **Instalar app**.
5. Na primeira vez, escolha o arquivo `privado/dados-iniciais.json` (mande por WhatsApp/Drive para o celular). O app mostra o que vai entrar; confira e toque em **Gravar e começar**. Só uma de vocês faz isso: a outra já entra com tudo.

Sem o passo 3 o app funciona em "modo local" (dados só naquele aparelho), útil para testar.

## Rotina

- Lançar na hora: valor, categoria, cartão ou Pix, responsável.
- Contas fixas e salário aparecem como previstos: toque e confirme quando acontecerem.
- Uma vez por mês: importar a fatura (CSV) em **Mais › Importar** e registrar o pagamento em **Planejar › Cartões**.
- Backup mensal em **Mais › Exportar e backup**.

## Regras financeiras

Seguem a especificação do casal. Os testes de aceitação estão em `privado/tests/core.test.mjs` (rodar com `node --test privado/tests/core.test.mjs`).

## Arquivos

- `js/core.js`: regras (orçamento, faturas, parcelas, caixa, metas, importação). Sem tela, testável.
- `js/store.js`: cache local + sincronização com o Supabase (tempo real, funciona offline).
- `js/app.js`, `js/ui.js`, `styles.css`: telas.
- `privado/dados-iniciais.json`: planejamento 2027 + enxoval do Notion, para carregar no primeiro uso.
- `privado/seed.js`, `privado/enxoval.tsv`, `privado/gerar-dados.mjs`: de onde o JSON é gerado.
- `privado/setup.sql`: banco, segurança por linha (RLS), histórico de alterações e e-mails liberados.
