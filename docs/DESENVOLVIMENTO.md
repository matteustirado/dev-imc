# Desenvolvimento local

[Voltar ao índice](README.md)

## Pré-requisitos

Instale Git, Node.js 24 com npm e Docker com Compose. Os comandos usam PowerShell e `npm.cmd` no Windows. Em Bash, use `npm` e adapte a navegação, a criação de arquivos e os comandos HTTP ao seu shell.

Na raiz do checkout, suba o banco de desenvolvimento.

```powershell
git clone https://github.com/matteustirado/dev-imc.git
cd dev-imc
docker compose up -d db
docker compose ps db
```

O serviço publica MySQL em `127.0.0.1:3306`. Aguarde o estado saudável. Use o volume local e dados fictícios. O Compose usa `MYSQL_DATABASE`, `MYSQL_USER` e `MYSQL_PASSWORD` da configuração local ou seus valores padrão.

Se a porta 3306 já estiver em uso, confira qual serviço está ativo antes de subir o banco. A conexão de execução da API usa a porta padrão do MySQL. Mudar apenas a porta em `DATABASE_URL` afeta o CLI do Prisma.

## API

Crie `api/.env`. O exemplo abaixo acompanha o banco de desenvolvimento padrão. Se você alterou o Compose, mantenha as duas configurações coerentes, inclusive a URL usada pelo Prisma.

```dotenv
DB_HOST=127.0.0.1
DB_USER=vortice_app
DB_PASS=vortice_app_dev
DB_NAME=vortice_dev
DATABASE_URL=mysql://vortice_app:vortice_app_dev@127.0.0.1:3306/vortice_dev
PORT=3000
FRONTEND_URL=http://localhost:5173
JWT_SECRET=segredo-exclusivo-do-ambiente-local
SEED_ADMIN_USERNAME=dev-local
SEED_ADMIN_PASSWORD=troque-por-uma-senha-local
```

Na pasta `api/`, instale as dependências, gere o cliente, aplique as migrações e prepare uma conta de desenvolvimento.

```powershell
npm.cmd ci
node --env-file=.env ./node_modules/prisma/build/index.js generate
node --env-file=.env ./node_modules/prisma/build/index.js migrate deploy
npm.cmd run seed
npm.cmd run dev
```

O seed cria ou atualiza a unidade e uma conta `DEVELOPER` identificada por `SEED_ADMIN_USERNAME`. Reexecutá-lo redefine a senha dessa conta. `SEED_UNIT_NAME` permite definir o nome da unidade. O script `npm.cmd start` inicia a API sem observação de arquivos. [Configuração e seed](https://github.com/matteustirado/dev-imc/tree/47caacba53645501314465cfb685cf6c9ddb4989/api/prisma)

Em outro terminal, verifique o processo e o acesso ao banco.

```powershell
Invoke-RestMethod http://localhost:3000/api/health/live
Invoke-RestMethod http://localhost:3000/api/health/ready
```

## Frontend

No segundo terminal, a partir da raiz do checkout, execute os comandos abaixo. Abra `http://localhost:5173` e entre com a conta criada pelo seed. Use `localhost` tanto para a interface quanto para a API no navegador, de forma consistente com a origem permitida.

```powershell
cd web
npm.cmd ci
npm.cmd run dev -- --port 5173 --strictPort
```

| Variável opcional em `web/.env.local` | Uso |
| --- | --- |
| `VITE_API_URL` | Origem ou URL base da API. O cliente acrescenta `/api` quando necessário. O padrão local é `http://localhost:3000/api`. |
| `VITE_SOCKET_URL` | Origem Socket.IO separada. Se ausente, usa uma origem absoluta definida em `VITE_API_URL`, a API local em desenvolvimento ou a origem da interface no build. |

As variáveis `VITE_*` entram no código cliente. Reinicie o Vite após alterá-las. Se usar outra porta na interface, atualize `FRONTEND_URL` na API.

## Verificações e diagnóstico

- Em `web/`, rode `npm.cmd run lint` e `npm.cmd run build`. O build gera `web/dist/`. Para conferir apenas a entrega estática, use `npm.cmd run preview`. Para testar login via preview, defina `VITE_API_URL=http://localhost:3000` antes do build e adicione `http://localhost:4173` à lista `FRONTEND_URL` da API.
- Em `api/`, rode `node --env-file=.env ./node_modules/prisma/build/index.js validate` para validar o schema. Para verificar uma alteração em dados, aplique as migrações em um banco descartável.
- Se `live` responder e `ready` falhar, confira `docker compose ps db`, as credenciais e se `DB_*` e `DATABASE_URL` apontam para o mesmo banco.
- Se o login falhar por origem, compare a URL mostrada no navegador com `FRONTEND_URL`. A API aceita uma lista de origens separadas por vírgula.
- Para finalizar, interrompa o Vite e a API com Ctrl+C. Na raiz, execute `docker compose stop db` para parar o banco e preservar o volume.

Para testar a operação completa, siga o [roteiro de homologação](OPERACAO.md).
