# Painel Agenda (app do iPhone)

App web (PWA) que abre no iPhone a cópia da Agenda gerada pelo **Painel da Área Técnica**. Os dados **não passam
por este site**: o arquivo `agenda.painel` fica no OneDrive de cada pessoa, cifrado com o código pessoal dela, e é
aberto só no próprio iPhone. Este repositório tem só a "casca" do app.

## Publicar no GitHub Pages (uma vez)
1. No GitHub, crie um repositório chamado `painel-agenda` (pode ser **privado** se a sua conta permitir Pages
   em privado; senão, público — ele não contém dados).
2. Envie todos os arquivos desta pasta para o repositório (botão **Add file › Upload files**).
3. Em **Settings › Pages**: *Source* = **Deploy from a branch**, *Branch* = `main` e pasta `/ (root)` › **Save**.
4. Em 1–2 minutos o app fica em `https://SEU-USUARIO.github.io/painel-agenda/`.

## Instalar no iPhone
Abra o endereço no **Safari** › botão **Compartilhar** › **Adicionar à Tela de Início**. Abra pelo ícone
“Painel Agenda” › **Abrir Agenda** › Arquivos › OneDrive › a sua pasta › `agenda.painel` › digite o seu código.

## Publicar uma versão nova do app
Altere a versão **nos três lugares** (o mesmo número):
- `index.html` → `const APP_VER='1.0.1'`
- `sw.js` → `const CACHE = 'painel-agenda-1.0.1'`
- `version.json` → `"versao": "1.0.1"` (e o texto de `novidades`)

Envie os arquivos alterados ao repositório. Os iPhones mostram **“Nova versão do app disponível › Atualizar”**
ao abrir o app (e a cada 30 minutos com ele aberto).

## Segurança
- Só quem o administrador autoriza no Painel (Configurações › Agenda › Agenda no celular) recebe arquivo e código.
- Arquivo e alterações cifrados (AES-256-GCM, chave PBKDF2-SHA256 de 310 mil iterações a partir do código).
- Quem é “somente leitura” não vê valores comerciais e não pode alterar.
- Alterações só entram no banco depois que o administrador revisa e confirma no Painel.
