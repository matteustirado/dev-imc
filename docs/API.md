# API e eventos

[Voltar ao índice](../README.md)

## Conexão e sessão

A API usa JSON sobre HTTP sob `/api` (com suporte a `multipart/form-data` para uploads de currículo PDF, avatar de cliente e mídias do site). Em desenvolvimento a origem padrão é `http://localhost:3000`. Em produção a interface administrativa e o site `ipanema-rio` consomem a API pela rota `/api` via Nginx/CORS.

As origens permitidas são compostas pela união de `FRONTEND_URL`, `SITE_URL` e `CORS_ALLOWED_ORIGINS` (separadas por vírgula).

### Autenticação da equipe (Vórtice)

Clientes no navegador da equipe precisam enviar cookies.

| Método e caminho | Uso |
| --- | --- |
| `POST /api/auth/login` | Valida credenciais da equipe (aceita `@username` normalizado) e grava um JWT no cookie `token`. |
| `GET /api/auth/me` | Retorna os dados da sessão atual e o perfil efetivo. |
| `POST /api/auth/logout` | Encerra a sessão e limpa o cookie. |
| `GET /api/health/live` | Verifica o processo da API. |
| `GET /api/health/ready` | Consulta o MySQL e responde com HTTP 503 em caso de indisponibilidade. |
| `GET /api/health/speed` | Retorna um payload de diagnóstico para uma sessão autenticada. |

O cookie é `HttpOnly`, `SameSite=Lax` e `Secure` em produção. Rotas protegidas validam a sessão, a versão da senha (`pwv`) e o perfil exigido.

### Autenticação do portal de clientes (Nível 0 · `ipanema-rio`) e login unificado

Contas de clientes usam JWT via `Authorization: Bearer <token>`, isolado do cookie da equipe. Alteração/reset de senha, bloqueio ou exclusão revogam imediatamente tokens anteriores.

* **Unicidade global de `@username`:** `check-username`, `register`, criação/edição de equipe (`/api/team/fixed`) e edição de clientes (`/api/clients/:id`) consultam ambas as tabelas (`ClientAccount` e `User`) para impedir duplicidade.
* **Acesso unificado da equipe:** `POST /api/client-auth/login` consulta `User` (contas ativas com `role != NONE`) e `ClientAccount`. Colaboradores do Vórtice acessam o portal com o mesmo `@username`/e-mail e senha; o backend cria ou sincroniza automaticamente o espelho `ClientAccount`. Alterações de senha em `/api/profile/password`, `/api/client-account/password`, `/api/team/fixed` ou `/api/clients/:id/reset-password` mantêm as duas tabelas sincronizadas.

| Método e caminho | Uso |
| --- | --- |
| `GET /api/client-auth/check-username?username=...` | Verifica formato, lista reservada e disponibilidade global (`ClientAccount` + `User`). |
| `POST /api/client-auth/register` | Cria conta de cliente (+18, CPF ou estrangeiro) garantindo `@username` único global e retorna `{ token, user }`. |
| `POST /api/client-auth/login` | Autentica cliente ou colaborador ativo do Vórtice por e-mail ou `@username`. |
| `GET /api/client-auth/me` | Restaura os dados da conta autenticada. |

## Mapa de rotas

Todos os prefixos abaixo são relativos a `/api`.

| Prefixo | Acesso | Responsabilidade |
| --- | --- | --- |
| `/public` | Público | Dados do site (`GET /site-data` com preços, cupons e drinks enriquecidos do Cardápio via `catalogData`), eventos SSE (`GET /events`), lotação ao vivo (`GET /occupancy`), blog (`GET /posts`, `GET /posts/:slug`), Contato Geral (`POST /contact`) e Trabalhe Conosco (`POST /careers` com upload PDF). |
| `/client-auth`, `/client-account`, `/client` | Cliente (Nível 0) | Cadastro, login unificado, edição de contato (`PATCH /client-account/profile`), avatar 1:1 (`POST`/`DELETE /client-account/avatar`), senha (`PATCH /client-account/password`), autoexclusão (`DELETE /client-account`), carteira + benefícios automáticos (`GET /client-account/vouchers` retornando `vouchers`, `items` e `autoBenefits`) e emissão nominal na janela de 7 dias (`POST /client/vouchers/claim`). |
| `/marketing` | `MARKETING`, `DEVELOPER` | CMS do site (`GET`/`PUT /site-config`, incluindo `catalogProductId` nos drinks), upload `.webp` (`POST /media`), tradução automática `PT → EN / ES` (`POST /translate`), CRUD de publicações (`/posts`), publicação de cupons (`/coupons`) e caixa de Contato Geral (`/contacts`). |
| `/clients` | `SUPERVISOR`, `ADMIN`, `DEVELOPER` | Gestão de contas Nível 0: listagem, histórico de visitas/cupons, edição de dados críticos (com checagem de `@username` em `User`), reset de senha sincronizado, bloqueio/desbloqueio e exclusão/arquivamento. |
| `/team` | `SUPERVISOR`, `ADMIN`, `DEVELOPER` | Equipe fixa (com checagem de `@username` em `ClientAccount`), freelancers e Recrutamento (`/team/recruitment` e `GET /team/recruitment/:id/resume`). |
| `/shifts`, `/close` | Operação / Gestão | Abrir e consultar turno, registrar movimentações e finalizar o caixa. |
| `/checkin`, `/lockers`, `/returns` | Operação / Gestão | Preparar entrada, validar pulseira, buscar cliente por `@username` (`GET /checkin/client/:username` com `eligibleVouchers` e `autoVoucher`), aplicar vouchers por `code` ou `voucherId`, gerenciar armários e reabrir retornos. |
| `/consumption`, `/checkout` | Operação / Bar | Consultar comanda, lançar pedido, acompanhar filas `SOFT`/`PREP`, registrar entrega, liquidar a conta e bloquear consumo. |
| `/catalog`, `/stock`, `/vouchers` | Operação / Gestão | Gerenciar produtos/ingredientes, compras, estoque e vouchers (com `rules.description`, `rules.clientCriteriaType`, `rules.birthdayWindow`, `rules.minAge`/`maxAge`, `rules.signupStartDate`/`signupEndDate` e `rules.maxUsesPerClient`; `POST /vouchers/validate` aceita `code` ou `voucherId` + `clientAccountId`). |
| `/system`, `/profile` | Gestão / Usuário | Configurações da unidade e perfil/preferências pessoais (`/profile/me`, `/profile/preferences`, `/profile/password`) liberados para todos os níveis autenticados da equipe, incluindo `Barman` e `Atendente`. |
| `/operational`, `/reports`, `/printer`, `/lost-found` | Operação / Gestão | Consultar operação, gerar relatórios e recibos e registrar achados e perdidos. |
| `/chat`, `/notifications`, `/support` | Equipe | Mensagens internas, notificações e chamados de suporte. |
| `/media` | Público ou autenticado | Servir imagens por categoria, unidade e nome do objeto. |

## Erros, limites e mídia

* **400** corpo inválido, falha de validação ou senha atual incorreta em rotas autenticadas de cliente.
* **401** sessão ausente, expirada ou revogada. **403** sem permissão, conta bloqueada (`ACCOUNT_BLOCKED`) ou origem CORS bloqueada.
* **404** recurso inexistente. **409** conflito de estado (`ALREADY_CLAIMED`, `DAILY_LIMIT_REACHED`, `CAMPAIGN_SOLD_OUT`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `CPF_TAKEN`).
* **413** arquivo acima do limite. **422** rejeição na inspeção de segurança (`UNSAFE_PDF`, `INVALID_PDF`, `INVALID_IMAGE_FORMAT`). **429** limite de taxa atingido (`RATE_LIMITED`).
* **Upload e sanitização:** avatares (`2 MB`) e mídias do CMS (`5 MB`) são validados por *magic bytes* e convertidos via Sharp para `.webp` sem EXIF. Currículos PDF (`5 MB`) rejeitam conteúdo ativo e são gravados no prefixo privado `private-resumes/`.

## Eventos

* **Socket.IO (`/socket.io`):** eventos `new_checkin`, `checkout_completed`, `bar_queue_updated`, `shift_closed`, `vouchers_updated`, `clients_updated`, `team_updated`, `catalog_updated`, `recruitment_updated`, `site_contact_updated`, `chat_message` e `notification_new`.
* **SSE (`/api/public/events`):** notifica atualizações de conteúdo do site e lotação em tempo real para o `ipanema-rio`.