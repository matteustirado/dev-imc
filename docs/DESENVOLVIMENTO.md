# Desenvolvimento local

[Voltar ao índice](README.md)

## Pré-requisitos

Instale Git, Node.js 20+ (ou 24) com npm e Docker com Compose. Os comandos abaixo usam PowerShell e `npm.cmd` no Windows. Em Bash, use `npm` e adapte a sintaxe dos comandos HTTP ao seu shell.

Na raiz do checkout, suba o banco de desenvolvimento:

```powershell
git clone [https://github.com/matteustirado/dev-imc.git](https://github.com/matteustirado/dev-imc.git)
cd dev-imc
docker compose up -d db
docker compose ps db
```

O serviço publica MySQL em `127.0.0.1:3306`. Aguarde o estado saudável. Use o volume local e dados fictícios.

Se a porta 3306 já estiver em uso, verifique qual serviço está ativo antes de subir o banco. A conexão da API usa a porta padrão do MySQL; alterar apenas `DATABASE_URL` afeta somente o CLI do Prisma.

## API

Crie `api/.env`. O exemplo abaixo acompanha o banco de desenvolvimento padrão e já inclui as variáveis de integração com o site institucional (`ipanema-rio`):

```dotenv
DB_HOST=127.0.0.1
DB_USER=vortice_app
DB_PASS=vortice_app_dev
DB_NAME=vortice_dev
DATABASE_URL=mysql://vortice_app:vortice_app_dev@127.0.0.1:3306/vortice_dev
PORT=3000
FRONTEND_URL=http://localhost:5173
SITE_URL=http://localhost:5174
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174
PUBLIC_API_URL=http://localhost:3000
JWT_SECRET=segredo-exclusivo-do-ambiente-local-com-32-chars
SEED_ADMIN_USERNAME=dev-local
SEED_ADMIN_PASSWORD=troque-por-uma-senha-local
# Opcionais (tradução automática PT -> EN/ES possui fallback gratuito caso não definidas):
# DEEPL_API_KEY=
# LIBRETRANSLATE_URL=
```

Na pasta `api/`, instale as dependências (incluindo `multer` e `sharp`), gere o Prisma Client, sincronize o schema e crie a conta inicial `DEVELOPER`:

```powershell
npm.cmd ci
node --env-file=.env ./node_modules/prisma/build/index.js generate
node --env-file=.env ./node_modules/prisma/build/index.js migrate deploy
node --env-file=.env ./node_modules/prisma/build/index.js db push
npm.cmd run seed
npm.cmd run dev
```

> O comando `db push` logo após `migrate deploy` garante a criação das tabelas e enums mais recentes do `schema.prisma` (`ClientAccount`, `SiteConfig`, `SitePost`, `CareerApplication`, `CONSUMPTION`, `MARKETING`, etc.) mesmo quando ainda não foram consolidados em uma nova migration versionada.

O seed cria ou atualiza a unidade e a conta `DEVELOPER` definida em `SEED_ADMIN_USERNAME` (reexecutá-lo atualiza a senha). Em desenvolvimento sem credenciais R2, currículos PDF são salvos em `api/.local-storage/` e imagens podem ser armazenadas em base64. [Configuração e seed](https://github.com/matteustirado/dev-imc/tree/main/api/prisma)

Em outro terminal, verifique a saúde e os endpoints públicos:

```powershell
Invoke-RestMethod http://localhost:3000/api/health/live
Invoke-RestMethod http://localhost:3000/api/health/ready
Invoke-RestMethod http://localhost:3000/api/public/occupancy
```

## Frontend

No segundo terminal, a partir da raiz do checkout:

```powershell
cd web
npm.cmd ci
npm.cmd run dev -- --port 5173 --strictPort
```

Abra `http://localhost:5173` e entre com a conta criada pelo seed. A conta `DEVELOPER` acessa diretamente todos os modos (incluindo **Marketing**) sem exigir abertura de caixa.

| Variável opcional em `web/.env.local` | Uso |
| --- | --- |
| `VITE_API_URL` | Origem ou URL base da API. O cliente acrescenta `/api` quando necessário. O padrão local é `http://localhost:3000/api`. |
| `VITE_SOCKET_URL` | Origem Socket.IO separada. Se ausente, usa a origem de `VITE_API_URL`, a API local em desenvolvimento ou a própria origem no build. |

Reinicie o Vite após alterar variáveis `VITE_*`. Se rodar a interface em outra porta, adicione-a a `FRONTEND_URL` ou `CORS_ALLOWED_ORIGINS`.

## Verificações e diagnóstico

- Em `web/`, rode `npm.cmd run lint` e `npm.cmd run build` antes de publicar alterações. Para testar o build estático com `npm.cmd run preview`, adicione `http://localhost:4173` em `CORS_ALLOWED_ORIGINS`.
- Em `api/`, rode `node --env-file=.env ./node_modules/prisma/build/index.js validate` após qualquer alteração no `schema.prisma`.
- Se `live` responder e `ready` falhar, confira `docker compose ps db` e se `DB_*` e `DATABASE_URL` apontam para o mesmo banco.
- Se uma chamada do `ipanema-rio` retornar `403`, verifique se a origem exata (`http://localhost:5174` ou domínio de produção) está em `SITE_URL` ou `CORS_ALLOWED_ORIGINS`.
- Para encerrar o ambiente local, interrompa o Vite e a API (`Ctrl+C`) e rode `docker compose stop db` na raiz.

Para validar todos os perfis e a integração com o site, siga o [roteiro de operação e homologação](OPERACAO.md).