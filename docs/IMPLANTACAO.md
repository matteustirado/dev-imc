# Implantação

[Voltar ao índice](README.md)

## Topologia

O Compose de produção (`docker-compose.prod.yml`) define quatro serviços na rede `vortice_net`:

- `db`: MySQL 8 com persistência no volume `mysql_prod_data`.
- `api`: Express e Socket.IO na porta interna `3000` (imagem `node:20-bookworm-slim` com `sharp` e Prisma Client pré-gerado no build).
- `web`: build React servido pelo Nginx na porta interna `80`, fazendo proxy de `/api/` e `/socket.io/` para `api`.
- `tunnel`: Cloudflare Tunnel via token, conectando o hostname HTTPS (`https://app.ipanemamensclub.rio`) a `http://web:80`.

Nenhum serviço expõe portas diretamente no host pelo Compose. [Compose de produção](https://github.com/matteustirado/dev-imc/blob/main/docker-compose.prod.yml) · [Proxy Nginx](https://github.com/matteustirado/dev-imc/blob/main/web/nginx.conf)

## Configuração

Mantenha o arquivo `.env.prod` fora do versionamento Git com permissões restritas. Todas as variáveis abaixo devem existir no `.env.prod` e ser repassadas no bloco `environment:` do serviço `api` no `docker-compose.prod.yml`.

| Variável | Uso |
| --- | --- |
| `MYSQL_ROOT_PASSWORD` | Senha administrativa do MySQL. |
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Banco e credencial da aplicação. Prefira valor longo em hexadecimal para evitar caracteres reservados na `DATABASE_URL`. |
| `JWT_SECRET` | Segredo de assinatura JWT (equipe e clientes). A API exige no mínimo 32 caracteres em produção. |
| `FRONTEND_URL` | Origem HTTPS do painel Vórtice (ex.: `https://app.ipanemamensclub.rio`). |
| `SITE_URL` | Origem HTTPS principal do site institucional (ex.: `https://ipanemamensclub.rio`). |
| `CORS_ALLOWED_ORIGINS` | Lista adicional de origens permitidas separadas por vírgula (ex.: `https://ipanemamensclub.rio,https://www.ipanemamensclub.rio`). |
| `PUBLIC_API_URL` | URL pública base da API usada para montar URLs absolutas de `/api/media/...` entregues ao `ipanema-rio` (ex.: `https://app.ipanemamensclub.rio`). |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token do túnel apontado para `http://web:80`. |
| `R2_ACCOUNT_ID`, `R2_MEDIA_ACCESS_KEY_ID`, `R2_MEDIA_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET` | Credenciais do Cloudflare R2 (obrigatório em produção para upload seguro de currículos PDF privados e recomendado para mídias do site/avatares). |
| `PUBLIC_UNIT_ID` *(opcional)* | ID explícito da unidade atendida pelas rotas `/api/public/*`. Se omitido, usa a primeira unidade ativa cadastrada. |
| `DEEPL_API_KEY` / `LIBRETRANSLATE_URL` *(opcionais)* | Provedores prioritários para tradução automática `PT → EN / ES` no Modo Marketing. Se ausentes, a API utiliza fallback gratuito com cache em memória. |

## Primeira publicação

No servidor Linux (SSH), a partir da pasta do projeto (`/opt/vortice/dev-imc`):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod config --quiet
docker compose -f docker-compose.prod.yml --env-file .env.prod build api web
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --wait db
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps api npx prisma migrate deploy
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps api npx prisma db push
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --wait
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
```

Se o banco estiver vazio, provisione a unidade e a conta `DEVELOPER` inicial (o script exige `ALLOW_PRODUCTION_SEED=true` e senha com pelo menos 8 caracteres):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps \
  -e ALLOW_PRODUCTION_SEED=true \
  -e SEED_ADMIN_USERNAME=matteustirado \
  -e SEED_ADMIN_PASSWORD='<senha-forte>' \
  -e SEED_UNIT_NAME="Ipanema Men's Club" \
  api node prisma/seed.js
```

## Atualização em produção

1. Faça backup do banco (e garanta consistência com o bucket R2) antes de alterações de schema.
2. Atualize o código e reconstrua apenas os serviços alterados:
   - Alterações somente no frontend:
     ```bash
     git pull
     docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build web
     ```
   - Alterações na API ou no `schema.prisma`:
     ```bash
     git pull
     docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build api web
     docker compose -f docker-compose.prod.yml --env-file .env.prod exec api npx prisma migrate deploy
     docker compose -f docker-compose.prod.yml --env-file .env.prod exec api npx prisma db push
     ```
3. **Atenção ao Nginx (`web`) após recriar a `api`:** sempre que o container `api` for recriado isoladamente (`up -d api`), ele recebe um novo IP interno na rede Docker. Reinicie o container `web` para atualizar o upstream e evitar HTTP `502`:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod restart web
   ```

## Reset limpo de ambiente (pré-produção / homologação)

Sempre **pare o container `api` antes** de recriar o banco, evitando que requisições ou reconexões Socket.IO gravem registros órfãos em `AuditEvent` durante a execução das migrations (o que causa erro MySQL `1452`):

```bash
cd /opt/vortice/dev-imc

docker compose -f docker-compose.prod.yml --env-file .env.prod stop api

docker exec vortice_mysql_prod sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -e "DROP DATABASE IF EXISTS $MYSQL_DATABASE; CREATE DATABASE $MYSQL_DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"'

docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps api npx prisma migrate deploy
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps api npx prisma db push

docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps \
  -e ALLOW_PRODUCTION_SEED=true \
  -e SEED_ADMIN_USERNAME=matteustirado \
  -e SEED_ADMIN_PASSWORD='<senha-forte>' \
  -e SEED_UNIT_NAME="Ipanema Men's Club" \
  api node prisma/seed.js

docker compose -f docker-compose.prod.yml --env-file .env.prod start api
docker compose -f docker-compose.prod.yml --env-file .env.prod restart web
```

## Verificação pós-deploy

Confirme saúde interna, tabelas e CORS externo para o `ipanema-rio`:

```bash
# Saúde do banco dentro do container
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api curl -fsS [http://127.0.0.1:3000/api/health/ready](http://127.0.0.1:3000/api/health/ready)

# Teste público + cabeçalho CORS externo (esperado: HTTP/2 200 e access-control-allow-origin)
curl -i -s -H "Origin: [https://ipanemamensclub.rio](https://ipanemamensclub.rio)" [https://app.ipanemamensclub.rio/api/public/occupancy](https://app.ipanemamensclub.rio/api/public/occupancy)
```

Se houver falha, consulte `docker compose -f docker-compose.prod.yml --env-file .env.prod logs --tail=100 api web tunnel`.