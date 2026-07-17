# Integração com Google Sheets

Esta integração recebe somente o formulário Netlify `simulacao-concluida` e adiciona uma linha à planilha. Nenhum segredo deve ser salvo no GitHub ou em `js/config.js`.

## 1. Criar a planilha e o Apps Script

1. Crie uma planilha no Google Sheets, por exemplo **Leads Alpha Energia Solar**.
2. Copie o ID da URL da planilha. Em `https://docs.google.com/spreadsheets/d/ID_DA_PLANILHA/edit`, o ID é o trecho entre `/d/` e `/edit`.
3. Na planilha, abra **Extensões > Apps Script**.
4. Apague o conteúdo inicial e cole todo o arquivo `Code.gs` desta pasta.
5. Abra **Configurações do projeto > Propriedades do script** e adicione:
   - `SPREADSHEET_ID`: ID copiado no passo 2.
   - `WEBHOOK_TOKEN`: uma sequência aleatória longa, com pelo menos 32 caracteres.

## 2. Publicar o web app

1. No Apps Script, clique em **Implantar > Nova implantação**.
2. Escolha **App da Web**.
3. Em **Executar como**, selecione **Eu**.
4. Em **Quem pode acessar**, selecione **Qualquer pessoa**.
5. Autorize o acesso solicitado e copie a URL terminada em `/exec`.

Não use a URL de teste terminada em `/dev`.

## 3. Configurar a sincronização segura na Netlify

O Google Apps Script redireciona respostas do `ContentService` para `script.googleusercontent.com`. O projeto inclui uma Netlify Function que acompanha esse redirecionamento e escuta diretamente o evento verificado de envio de formulário, sem depender de notificações HTTP.

1. Na Netlify, abra **Project configuration > Environment variables**.
2. Crie as duas variáveis abaixo, marcando-as como secretas quando essa opção existir:
   - `GOOGLE_SHEETS_WEBHOOK_URL`: URL do Apps Script terminada em `/exec`, sem `?token=`.
   - `GOOGLE_SHEETS_WEBHOOK_TOKEN`: o mesmo valor de `WEBHOOK_TOKEN` salvo nas propriedades do Apps Script.
3. Faça um novo deploy para disponibilizar a função com as variáveis.

## 4. Remover o webhook antigo

1. Na Netlify, abra **Project configuration > Notifications > Emails and webhooks**.
2. Em **Form submission notifications**, abra **Options** no webhook antigo e escolha **Delete notification**.
3. Não crie outro HTTP POST request. A função `google-sheets-sync` é acionada automaticamente quando a Netlify verifica uma submissão.

O evento é autenticado internamente pela Netlify. O token do Google fica somente nas propriedades privadas do Apps Script e nas variáveis protegidas da Netlify.

## 5. Testar

1. Faça uma simulação completa no site publicado.
2. Confirme a submissão em **Netlify > Forms > simulacao-concluida**.
3. Abra a planilha e confirme a nova aba `Simulacoes` e a linha criada.
4. No Apps Script, use **Execuções** para diagnosticar eventuais falhas.
5. Na Netlify, abra **Logs & metrics > Functions** e confirme uma execução da função `google-sheets-sync` com a mensagem de sincronização.

O `simulation_id` impede que uma repetição do mesmo webhook crie linhas duplicadas.

## Atualizações de segurança do script

Sempre que `Code.gs` for alterado no repositório, copie novamente o conteúdo para o Apps Script e publique uma **nova versão** em **Implantar > Gerenciar implantações > Editar**. Salvar o arquivo no editor não atualiza sozinho a versão pública do Web App.
