# Jeito fácil (não precisa instalar nada)

Dois cliques em `Iniciar-Mac.command` (Mac) ou `Iniciar-Windows.bat` (Windows).
Ele baixa o Node.js sozinho (sem pedir senha de administrador), instala os
componentes, cria o seu acesso de administrador, liga o site e abre o navegador.
Passo a passo para leigos: `COMECE-AQUI.txt`.

Sem `DATABASE_URL` no `.env`, o site usa um banco local automático (pasta `.dados`),
ótimo para testar. Para usar o Neon, cole a connection string no `.env`.

---

# Jeito manual (Node.js + Neon)

# Rodar o Start Smart (Node.js + Neon)

1. Instale o Node.js 22 ou mais novo (nodejs.org).
2. Crie um projeto em neon.com e copie a connection string (botão Connect).
3. Na pasta do projeto:

       npm install
       cp -n .env.example .env
       open -e .env          # cole a connection string em DATABASE_URL
       npm run criar-admin -- seu@email.com "Seu Nome"
       npm start

4. Admin: http://localhost:3000/admin.html
   Aluno: http://localhost:3000/alunos.html (use uma janela anônima)

As tabelas são criadas sozinhas (prefixo ss_).

## Publicar
Use uma hospedagem que rode Node (GitHub Pages não serve). Configure as variáveis
do .env no painel, com NODE_ENV=production e URL_LOGIN com o endereço real.
Comando de instalação: npm install. Comando de início: npm start.
Para o envio de e-mails (alunos e teste de nivelamento), preencha as variáveis SMTP_*
e confirme que a hospedagem permite conexões SMTP.

A pasta Podcasts_privados não vai para o Git (.gitignore). Envie-a à hospedagem
separadamente, na raiz do projeto, ou os áudios não aparecerão.

## Corretor LanguageTool próprio
O site envia as frases para `/api/corrigir`, e o servidor repassa ao seu LanguageTool.
Sem ele, o site funciona, mas sem essa camada de correção.

1. Instale o Docker (docker.com). Reserve cerca de 1,5 GB de memória livre.
2. Na pasta do projeto: `docker compose up -d`
3. Teste: `curl -d "language=en-US" -d "text=This is an test." http://localhost:8010/v2/check`

Na hospedagem, rode o LanguageTool em um serviço ou máquina que aceite Docker e
preencha `LANGUAGETOOL_URL`. Não deixe essa porta aberta para a internet.
