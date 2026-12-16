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
