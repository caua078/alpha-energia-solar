# Alpha Energia Solar — simulador

Landing page estática, responsiva e pronta para publicação na Netlify. O simulador capta o lead na primeira etapa, calcula a estimativa no navegador e registra a simulação completa na terceira etapa.

## Estrutura

```text
.
├── index.html                    # landing page e formulários estáticos Netlify
├── politica-de-privacidade.html # modelo básico de política (requer preenchimento)
├── assets/solar-background.webp # imagem de fundo da seção principal
├── assets/alpha-logo.webp       # logo exibida nos cabeçalhos
├── css/styles.css                # identidade visual e responsividade
├── js/config.js                  # configurações editáveis
├── js/app.js                     # máscaras, validação, cálculo e envios
├── netlify/functions/            # ponte segura e confiável para o Apps Script
├── google-apps-script/           # webhook opcional para Google Sheets
└── netlify.toml                  # publicação, cabeçalhos e rota amigável
```

## Executar localmente

Como o projeto não usa build, basta servir a pasta por HTTP:

```bash
python3 -m http.server 8080
```

Abra `http://localhost:8080`. O fluxo e os cálculos funcionarão. Os envios do Netlify Forms só são processados corretamente depois de um deploy na Netlify; localmente, erros de envio aparecem no console e não impedem o avanço.

## Alterar configurações

Edite `js/config.js`. Ali ficam nome da empresa, WhatsApp com DDI/DDD, região, percentual estimado, período de projeção, conta mínima, URL da API de localidades, cores e textos principais. O WhatsApp deve conter apenas números (exemplo: `5511999999999`). Não coloque tokens, senhas ou chaves nesse arquivo: tudo no frontend é público.

As cidades são carregadas da API pública de Localidades do IBGE após a seleção do estado. A integração não usa chave. Em caso de indisponibilidade da API, o formulário informa o problema e permite uma nova tentativa ao selecionar o estado novamente.

## Publicar na Netlify

1. Envie esta pasta para um repositório Git ou arraste-a para o Netlify Drop.
2. No painel da Netlify, escolha **Add new site > Import an existing project** e conecte o repositório.
3. Não é necessário comando de build. O `netlify.toml` já define a pasta publicada como `.`.
4. Faça o primeiro deploy. A Netlify detectará os formulários `lead-iniciado` e `simulacao-concluida` presentes estaticamente no `index.html`.

Se a detecção de formulários estiver desativada no projeto, abra **Forms** no painel, habilite a detecção e faça um novo deploy completo. Não remova os dois formulários ocultos do final do HTML.

## Leads e notificações

No painel do site, abra **Forms** e selecione o formulário desejado. `lead-iniciado` mostra quem concluiu a primeira etapa; `simulacao-concluida` contém os dados, cálculos e rastreamento completos. O `simulation_id` permite relacionar as duas submissões.

Em **Project configuration > Notifications > Form submission notifications**, adicione notificações por e-mail, Slack ou webhook e selecione os formulários. Os nomes de menus podem variar conforme atualizações do painel.

## Enviar leads para o Google Sheets

O diretório `google-apps-script/` contém o código que adiciona uma linha ao Google Sheets. A função `netlify/functions/google-sheets-sync.mjs` escuta diretamente os envios de formulário verificados pela Netlify, acompanha o redirecionamento obrigatório do Google e faz até três tentativas. Siga `google-apps-script/CONFIGURACAO.md`. URLs e tokens devem ficar somente nas variáveis protegidas da Netlify e nas propriedades privadas do Apps Script — nunca no frontend ou no GitHub.

## Trocar logo e imagens

O fundo principal está em `assets/solar-background.webp` e a logo em `assets/alpha-logo.webp`. Para trocar os arquivos:

1. Substitua `assets/solar-background.webp` por outro WebP mantendo o mesmo nome ou atualize a URL em `css/styles.css`.
2. Para trocar a logo sem alterar o HTML, substitua `assets/alpha-logo.webp` por outro WebP mantendo o mesmo nome e ajuste suas dimensões em `index.html` se necessário.
3. Comprima imagens antes do deploy para preservar o carregamento rápido.

## Conectar domínio

No painel da Netlify, abra **Domain management > Add a domain**, informe o domínio e siga as instruções de DNS. Use Netlify DNS ou aponte os registros indicados pelo painel. Após a propagação, confirme que o HTTPS automático está ativo.

## Testar o formulário

1. Publique um deploy de teste.
2. Teste nome curto, WhatsApp sem DDD, estado/cidade vazios e conta igual a zero.
3. Selecione diferentes estados e confirme que a lista de cidades é atualizada antes de avançar.
4. Confirme a máscara de telefone e moeda, avanço/retorno e uso da tecla Enter.
5. Conclua a simulação e confira os dois registros em **Forms**.
6. Verifique se os registros compartilham o mesmo `simulation_id` e se UTMs aparecem ao acessar uma URL como `/?utm_source=teste&utm_medium=cpc&utm_campaign=solar`.
7. Clique no botão final e confira destinatário, valor da conta e economia na mensagem do WhatsApp.
8. Use DevTools para conferir o console e testar as larguras 320, 375, 768 e 1024 px.

## Antes de publicar oficialmente

- Troque o WhatsApp fictício e `REGIÃO` em `js/config.js`.
- Adicione a logo e imagens oficiais.
- Preencha todos os trechos destacados na política de privacidade (razão social, CNPJ, e-mail, endereço, retenção e canal de exclusão).
- Revise o percentual de economia com a equipe técnica/comercial.
- Faça submissões reais em um deploy de teste e configure notificações.
