# Implantação

[Voltar ao índice](README.md)

## Topologia

O Compose de produção define quatro serviços na rede `vortice_net`. `db` é o MySQL 8 e persiste os dados no volume `mysql_prod_data`. `api` serve Express e Socket.IO na porta interna 3000. `web` serve o build pelo Nginx na porta interna 80 e encaminha `/api/` e `/socket.io/` para a API. `tunnel` executa o Cloudflare Tunnel com token. Os serviços de produção não publicam portas no host pelo Compose.

Configure no painel do túnel a origem `http://web:80` para o hostname da aplicação. O frontend usa a API pela própria origem. Confirme HTTPS e a passagem de WebSocket. As regras de DNS e de acesso do Cloudflare são configuradas fora do checkout. [Compose de produção](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/docker-compose.prod.yml) · [Proxy Nginx](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/web/nginx.conf)

## Configuração

Na raiz do checkout, use `.env.prod.example` como modelo. Guarde o arquivo real fora do repositório e mantenha o acesso restrito. O exemplo abaixo usa um arquivo ao lado da pasta do checkout. Preserve o mesmo nome de projeto Compose e volume durante atualizações.

```powershell
$envFile = "../dev-imc.prod.env"
if (-not (Test-Path $envFile)) { Copy-Item .env.prod.example $envFile }
```

| Variável | Uso |
| --- | --- |
| `MYSQL_ROOT_PASSWORD` | Senha administrativa do MySQL. |
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Banco e credencial da aplicação. Use uma senha forte compatível com a interpolação na URL MySQL do Compose. Como a senha entra diretamente em `DATABASE_URL`, um valor longo em hexadecimal evita caracteres reservados na URL. |
| `JWT_SECRET` | Segredo de sessão. O processo exige pelo menos 32 caracteres em produção. |
| `FRONTEND_URL` | Lista de origens HTTPS permitidas, separadas por vírgulas. Inclua a origem efetivamente usada pelo navegador. |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token do túnel cujo hostname aponta para o frontend. |
| `R2_ACCOUNT_ID`, `R2_MEDIA_ACCESS_KEY_ID`, `R2_MEDIA_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET` | Configuração opcional do R2. O Compose usa `vortice-media` como nome padrão do bucket. Configure as quatro variáveis para usar armazenamento por objeto. |

## Primeira publicação

Na mesma sessão PowerShell em que definiu `$envFile`, valide as configurações e execute os comandos em ordem. Pare se algum comando falhar.

```powershell
$stack = @("--env-file", $envFile, "-f", "docker-compose.prod.yml")
docker compose @stack config --quiet
docker compose @stack build api web
docker compose @stack up -d --wait db
docker compose @stack run --rm --no-deps api npx prisma migrate deploy
docker compose @stack up -d --wait
docker compose @stack ps
```

O Dockerfile gera o cliente Prisma durante o build. O comando de migração é explícito. O healthcheck da API no Compose verifica apenas `live`, então confirme `ready` pelo hostname HTTPS antes de liberar a operação.

Se o banco estiver vazio, provisione a primeira conta somente durante a inicialização. Disponibilize `SEED_ADMIN_USERNAME` e `SEED_ADMIN_PASSWORD` na sessão do host por um meio protegido. O script exige `ALLOW_PRODUCTION_SEED=true` e rejeita senhas com menos de oito caracteres em produção.

```powershell
docker compose @stack run --rm --no-deps -e ALLOW_PRODUCTION_SEED=true -e SEED_ADMIN_USERNAME -e SEED_ADMIN_PASSWORD api node prisma/seed.js
```

O seed atualiza a senha da conta indicada e atribui o perfil `DEVELOPER`. Depois do bootstrap, use as funções de equipe para preparar as contas operacionais.

## Atualização e recuperação

1. Registre a revisão implantada e preserve as imagens usadas pelo serviço atual. Faça uma cópia recuperável do banco antes de aplicar alterações de schema. Se usar R2, mantenha uma cópia ou política de recuperação coerente com os registros do banco.
2. Em homologação, gere as imagens, aplique as migrações e percorra o [roteiro de operação](OPERACAO.md). Planeje uma janela de manutenção quando a migração exigir interromper o tráfego ou tiver incompatibilidade com a versão anterior.
3. No ambiente de destino, use a sequência de build e migração da primeira publicação. Confirme `docker compose @stack ps`, `/api/health/live`, `/api/health/ready`, login, recarga da sessão e atualização via Socket.IO.
4. Se uma versão falhar, consulte `docker compose @stack logs --tail=100 api web tunnel`. Retome a imagem anterior somente se o schema continuar compatível. Quando houver ruptura de compatibilidade, siga o procedimento de restauração ensaiado e preserve o volume atual para investigação.

Para consultar a saúde do banco de dentro do serviço, rode `docker compose @stack exec api curl -fsS http://127.0.0.1:3000/api/health/ready`. Se o acesso externo falhar com a API saudável, confira o destino do túnel, o hostname e as rotas de proxy do Nginx.
