# Deploy do Agendei

Produção = **um servidor Linux com Docker**. O `compose.yml` sobe cinco serviços: `db` (Postgres 17), `migrate` (aplica as migrations e sai), `app` (o Next.js), `worker` (a fila de jobs e os e-mails) e `caddy` (HTTPS automático na frente). Só o Caddy publica portas (80 e 443); o banco não é acessível de fora.

Não há segredo no repositório: tudo fica no arquivo `.env` do servidor, que você cria a partir de `.env.production.example`.

---

## 1. Requisitos do servidor

- **Docker Engine + plugin compose** (v2.24 ou mais novo). Confira com `docker compose version`.
- **Portas 80 e 443** liberadas no firewall e no painel do provedor. O 443 também em **UDP** (HTTP/3).
- **DNS:** um registro **A** (e **AAAA**, se o servidor tiver IPv6) do seu domínio apontando para o IP do servidor. O Caddy só consegue o certificado depois que o DNS propagou. Confira com `dig +short seu-dominio.com.br`.
- Recursos: 1 vCPU e 2 GB de RAM atendem bem o MVP. Garanta espaço para o volume do banco (`db_data`).

---

## 2. Primeira subida

```bash
git clone https://github.com/Andraad3/agendei.git agendei   # repositório privado: use deploy key ou token
cd agendei
cp .env.production.example .env
chmod 600 .env
```

Preencha o `.env` (cada variável está comentada no próprio arquivo). Obrigatórias: `DOMAIN`, `APP_URL`, `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `BOOKING_TOKEN_SECRET`.

### Gerar os segredos

```bash
openssl rand -hex 32      # POSTGRES_PASSWORD (repita para APP_DB_PASSWORD)
openssl rand -base64 32   # BOOKING_TOKEN_SECRET
```

As senhas do banco usam `hex`: elas entram numa URL de conexão, e `hex` não tem caracteres que quebram a URL. O `BOOKING_TOKEN_SECRET` pode ser `base64`. Trocar `BOOKING_TOKEN_SECRET` depois invalida os links de cancelar/remarcar que já foram enviados.

Se faltar uma obrigatória, o compose recusa a subir e diz qual é (`defina ... no .env`).

### Subir

```bash
docker compose up -d
```

A ordem é: `db` fica saudável → `migrate` aplica as migrations e sai com código 0 → `app` e `worker` sobem → `caddy` pega o certificado e começa a servir.

---

## 3. Conferir

```bash
docker compose ps
```

Esperado: `db`, `app`, `worker` e `caddy` em *running* (`app` e `db` como *healthy*), e `migrate` com *exited (0)*. Um `migrate` com código diferente de 0 quer dizer migration com erro: veja `docker compose logs migrate`.

```bash
docker compose logs -f app worker caddy
curl -s https://seu-dominio.com.br/api/health     # {"ok":true}
```

`/api/health` responde 200 quando o app consegue falar com o banco, e 503 quando não consegue. Abra `https://seu-dominio.com.br/cadastro` no navegador para criar a primeira conta.

---

## 4. Demonstração (opcional)

A conta de demonstração mostra um negócio preenchido, com reservas nos próximos dias úteis. Para ligar:

1. No `.env`, preencha `DEMO_OWNER_EMAIL` e `DEMO_OWNER_PASSWORD`.
2. Rode o seed (é idempotente: pode repetir sem duplicar nada):
   ```bash
   docker compose --profile demo run --rm seed-demo
   ```
3. Recrie o `app` para ele ler as variáveis (o botão de demonstração só aparece em `/login` com as duas variáveis definidas):
   ```bash
   docker compose up -d app
   ```

O seed cria o negócio `barbearia-do-ze`, com dois profissionais, três serviços e reservas dos próximos dias úteis. Ele nunca apaga reservas reais: só remove as reservas de demonstração (cliente `@demo.agendei.app`) antes de criar as novas.

---

## 5. Atualizar

```bash
git pull
docker compose up -d --build
```

As migrations rodam sozinhas: o serviço `migrate` é recriado com a imagem nova, aplica o que estiver pendente e só então `app` e `worker` são recriados. Não precisa rodar nada à mão. Uma migration já aplicada não roda de novo; se uma migration mudou depois de aplicada, o migrador recusa (é uma regra do projeto: quem muda o banco cria uma migration nova).

Durante a troca do `app` há uma interrupção de poucos segundos.

---

## 6. Backup e restauração

Backup de um banco inteiro, em formato custom (comprimido, restaurável com `pg_restore`):

```bash
docker compose exec -T db pg_dump -U postgres -d agendei -Fc > agendei-$(date +%F).dump
```

### Backup diário com cron

Exemplo para o usuário que roda o compose, com retenção de 14 dias. No `crontab -e` (o `%` precisa de barra invertida no cron):

```cron
15 3 * * * cd /home/deploy/agendei && mkdir -p /home/deploy/backups && docker compose exec -T db pg_dump -U postgres -d agendei -Fc > /home/deploy/backups/agendei-$(date +\%F).dump && find /home/deploy/backups -name 'agendei-*.dump' -mtime +14 -delete
```

Copie a pasta `/home/deploy/backups` para outro lugar (outro servidor, armazenamento de objetos). Backup que fica só no mesmo disco não protege de perda do servidor.

### Restaurar

Restaurar **substitui** o conteúdo do banco. Confirme que é isso que você quer.

No mesmo servidor, com o banco já existente:

```bash
docker compose stop app worker caddy        # ninguém escreve durante a restauração
docker compose exec -T db pg_restore -U postgres -d agendei --clean --if-exists < agendei-2026-11-10.dump
docker compose up -d
```

Em um servidor novo, primeiro crie os papéis e o schema com o migrador, e só depois restaure (o dump não inclui os papéis do cluster):

```bash
docker compose up -d db
docker compose run --rm migrate
docker compose exec -T db pg_restore -U postgres -d agendei --clean --if-exists < agendei-2026-11-10.dump
docker compose up -d
```

Teste a restauração de tempos em tempos num servidor de teste. Backup que nunca foi restaurado não está comprovado.

---

## 7. Como ligar o Resend (e-mail de verdade)

Sem `RESEND_API_KEY`, o worker só registra os e-mails no log (`[email] para=... assunto=...`). Para enviar de verdade:

1. Crie uma conta no [Resend](https://resend.com) e verifique o domínio de envio (os registros SPF e DKIM são criados no DNS do seu domínio).
2. Crie uma API key e preencha no `.env`:
   ```
   RESEND_API_KEY=re_...
   EMAIL_FROM=Agendei <contato@seu-dominio.com.br>
   ```
   `EMAIL_FROM` é obrigatório junto com a chave: sem ele, o worker nem sobe.
3. Recrie o worker: `docker compose up -d worker`.

Confirme com `docker compose logs -f worker`. Um envio que falha aparece como `[worker] erro em job send_confirmation ...`; o job volta para a fila com backoff (até 5 tentativas), então uma falha passageira não perde o e-mail.

---

## 8. Problemas comuns

**O certificado não sai (Caddy mostra erro de ACME, o site não abre por HTTPS).** Quase sempre é DNS: o domínio ainda não aponta para este servidor, ou aponta para outro IP. Confira com `dig +short seu-dominio.com.br` e compare com o IP do servidor. Também confira que as portas 80 e 443 estão abertas (o desafio do Let's Encrypt usa a 80). Depois que o DNS estiver certo, o Caddy tenta de novo sozinho; não reinicie em loop, porque o Let's Encrypt limita as tentativas falhas. Veja `docker compose logs caddy`.

**A agenda não atualiza sozinha (precisa recarregar).** O tempo real usa Server-Sent Events, e um proxy que segura a resposta quebra o stream. O Caddy já vem com `flush_interval -1`. Se você colocar outro proxy ou CDN na frente, desligue o buffering para `/api/painel/agenda/stream` (no nginx: `proxy_buffering off;`). No Cloudflare, use o registro em modo *DNS only* (nuvem cinza) ou confirme que o streaming passa.

**`app` fica *unhealthy*.** O healthcheck chama `/api/health`, que depende do banco. Veja `docker compose logs app`. Se o banco está saudável e o app não, confira o `APP_DB_PASSWORD`: ele precisa ser o mesmo para o `migrate` (que define a senha do papel) e para o `app`/`worker` (que conectam com ela).

**`docker compose up` recusa e fala em `defina ... no .env`.** Falta uma variável obrigatória. O aviso diz qual. Confira o `.env` (o arquivo certo é `.env` na raiz, não `.env.production.example`).

**O `migrate` falhou.** Veja `docker compose logs migrate`. O migrador roda cada migration numa transação, então uma falha não deixa o banco pela metade. Corrija a causa e rode `docker compose up -d` de novo.

**O botão de demonstração não aparece em `/login`.** As duas variáveis `DEMO_OWNER_*` precisam estar no `.env` e o `app` precisa ser recriado (`docker compose up -d app`).

**Mais de uma réplica do app.** Não é testado no MVP. Cada processo mantém o seu `LISTEN`; como o `NOTIFY` chega a todas as conexões que escutam, as réplicas recebem as mesmas notificações. Mas o hub e os streams vivem na memória de cada processo, e o `NOTIFY` não é guardado: um evento que acontece enquanto a conexão do `LISTEN` está caindo se perde. A agenda se ressincroniza ao reconectar, o que cobre a tela, mas isso precisa ser validado antes de escalar.

---

## 9. Comandos do dia a dia

```bash
docker compose ps                       # estado dos serviços
docker compose logs -f app worker       # logs ao vivo
docker compose restart app              # reinicia um serviço
docker compose down                     # para e remove os contêineres (mantém os volumes e o banco)
docker compose down -v                  # APAGA também os volumes: o banco inteiro vai embora
```

Nunca rode `down -v` em produção sem backup recente.
