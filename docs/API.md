# API e eventos

[Voltar ao índice](README.md)

## Conexão e sessão

A API usa JSON sobre HTTP sob `/api` (com suporte a `multipart/form-data` para uploads de currículo PDF, avatar de cliente e mídias do site). Em desenvolvimento a origem padrão é `http://localhost:3000`. Em produção a interface administrativa usa `/api` na própria origem, pelo Nginx, enquanto o site institucional (`ipanema-rio`) consome a API via CORS.

As origens permitidas são compostas pela união de `FRONTEND_URL`, `SITE_URL` e `CORS_ALLOWED_ORIGINS` (separadas por vírgula).

### Autenticação da equipe (Vórtice)

Clientes no navegador da equipe precisam enviar cookies.

| Método e caminho | Uso |
| --- | --- |
| `POST /api/auth/login` | Valida credenciais da equipe e grava um JWT no cookie `token`. Possui limites de tentativas por conta e por IP. |
| `GET /api/auth/me` | Retorna os dados da sessão atual e o perfil efetivo. |
| `POST /api/auth/logout` | Encerra a sessão e limpa o cookie. |
| `GET /api/health/live` | Verifica o processo da API. |
| `GET /api/health/ready` | Consulta o MySQL e responde com HTTP 503 em caso de indisponibilidade. |
| `GET /api/health/speed` | Retorna um payload de diagnóstico para uma sessão autenticada. |

O cookie é `HttpOnly` e usa `SameSite=Lax` e `Secure` em produção. Rotas protegidas validam a sessão e o perfil exigido. Respostas sob `/api` recebem diretivas `no-store`, com política própria de cache nas rotas de mídia pública.

```powershell
$body = @{ username = "dev-local"; password = "<senha-local-do-seed>" } | ConvertTo-Json
$origin = "http://localhost:3000"
Invoke-RestMethod "$origin/api/auth/login" -Method Post -ContentType "application/json" -Body $body -SessionVariable localSession
Invoke-RestMethod "$origin/api/auth/me" -WebSession $localSession
Invoke-RestMethod "$origin/api/auth/logout" -Method Post -WebSession $localSession
```

### Autenticação do portal de clientes (Nível 0 · `ipanema-rio`)

Contas de clientes usam JWT via cabeçalho `Authorization: Bearer <token>`, isolado da sessão de operadores. Alteração/reset de senha, bloqueio ou exclusão da conta revogam imediatamente tokens anteriores.

| Método e caminho | Uso |
| --- | --- |
| `GET /api/client-auth/check-username?username=...` | Verifica disponibilidade e formato de `@username`. |
| `POST /api/client-auth/register` | Cria conta de cliente (validação +18, CPF ou flag estrangeiro) e retorna `{ token, user }`. |
| `POST /api/client-auth/login` | Autentica por e-mail ou `@username`. Bloqueados recebem HTTP `403` (`ACCOUNT_BLOCKED`). |
| `GET /api/client-auth/me` | Restaura os dados da conta do cliente autenticado. |

## Mapa de rotas

Todos os prefixos abaixo são relativos a `/api`.

| Prefixo | Acesso | Responsabilidade |
| --- | --- | --- |
| `/public` | Público | Dados do site (`GET /site-data` com preços e cupons sincronizados), lotação ao vivo (`GET /occupancy`), blog (`GET /posts`, `GET /posts/:slug`), Contato Geral (`POST /contact`) e Trabalhe Conosco (`POST /careers` com upload PDF). |
| `/client-auth`, `/client-account`, `/client` | Cliente (Nível 0) | Cadastro, login, edição de contato (`PATCH /client-account/profile`), avatar 1:1 (`POST`/`DELETE /client-account/avatar`), senha (`PATCH /client-account/password`), autoexclusão (`DELETE /client-account`), carteira (`GET /client-account/vouchers`) e emissão de cupom nominal na janela de 7 dias (`POST /client/vouchers/claim`). |
| `/marketing` | `MARKETING`, `DEVELOPER` | CMS do site (`GET`/`PUT /site-config`), upload `.webp` (`POST /media`), tradução automática `PT → EN / ES` (`POST /translate`), CRUD de publicações (`/posts`), publicação de cupons no site (`/coupons`) e caixa de Contato Geral (`/contacts`). |
| `/clients` | `SUPERVISOR`, `ADMIN`, `DEVELOPER` | Gestão administrativa de contas Nível 0: listagem, histórico de visitas/cupons, edição de dados críticos, reset de senha com revogação imediata, bloqueio/desbloqueio e exclusão/arquivamento. |
| `/team` | `SUPERVISOR`, `ADMIN`, `DEVELOPER` | Equipe fixa, freelancers e área de Recrutamento (`/team/recruitment` e download seguro de currículos PDF em `GET /team/recruitment/:id/resume`). |
| `/shifts`, `/close` | Operação / Gestão | Abrir e consultar turno, registrar movimentações e finalizar o caixa. |
| `/checkin`, `/lockers`, `/returns` | Operação / Gestão | Preparar entrada, validar pulseira, vincular cupons nominais do portal (`ClientVoucherClaim`), gerenciar armários e reabrir retornos elegíveis. |
| `/consumption`, `/checkout` | Operação / Bar | Consultar comanda, lançar pedido, acompanhar filas, registrar entrega, liquidar a conta e bloquear consumo. |
| `/catalog`, `/stock`, `/vouchers` | Operação / Gestão | Gerenciar produtos, disponibilidade, compras, entradas, contagem, perdas e regras de vouchers. |
| `/system`, `/profile` | Gestão / Usuário | Configurações da unidade (incluindo tabela de preços e feriados refletidos no site) e preferências da conta. |
| `/operational`, `/reports`, `/printer`, `/lost-found` | Operação / Gestão | Consultar operação, gerar relatórios e recibos e registrar achados e perdidos. |
| `/chat`, `/notifications`, `/support` | Equipe | Mensagens internas, notificações e chamados de suporte. |
| `/media` | Público ou autenticado | Servir imagens por categoria, unidade e nome do objeto. |

[Definições de rotas](https://github.com/matteustirado/dev-imc/tree/main/api/src/routes) · [Controllers](https://github.com/matteustirado/dev-imc/tree/main/api/src/controllers)

## Erros, limites e mídia

- **400** indica corpo inválido ou falha de validação (também usado para senha atual incorreta em endpoints autenticados de cliente, evitando derrubar a sessão no frontend).
- **401** indica sessão ausente, expirada ou revogada. **403** indica acesso, conta bloqueada ou origem CORS sem permissão.
- **404** indica recurso inexistente no escopo da operação. **409** indica conflito de estado (ex.: `ALREADY_CLAIMED`, `DAILY_LIMIT_REACHED`, `CAMPAIGN_SOLD_OUT`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `CPF_TAKEN`).
- **413** indica payload ou arquivo acima do limite. **422** indica arquivo rejeitado na inspeção de segurança (`UNSAFE_PDF`, `INVALID_PDF`, `INVALID_IMAGE_FORMAT`). **429** indica limite de requisições atingido (`RATE_LIMITED`).
- **Rate limits públicos:** leitura pública (`180 req / min` por IP), Contato Geral (`5 req / 15 min` por IP), Trabalhe Conosco (`5 req / 15 min` por IP) e autenticação de clientes (`20 tentativas falhas / 15 min` por IP).
- **Upload e sanitização de imagens:** avatares de cliente (até `2 MB`) e mídias do CMS (até `5 MB`) têm *magic bytes* validados (`JPEG`, `PNG` ou `WebP`) e são reprocessados via **Sharp** para `.webp` sem metadados EXIF/GPS (`256×256` em 1:1 para avatar; até `1920px` de largura para o site). O parser JSON aceita até `512 KB` nas rotas comuns, `5 MB` em `/api/marketing` e `10 MB` nos módulos legados de mídia base64.
- **Currículos PDF:** aceitam até `5 MB`, exigem assinatura `%PDF-` + marcador `%%EOF` e rejeitam conteúdo ativo (`/JavaScript`, `/JS`, `/Launch`, `/RichMedia`, `/XFA`, `/EmbeddedFile`). São gravados no prefixo privado `private-resumes/<unitId>/<uuid>.pdf` (fora de `/api/media`) e baixados exclusivamente por `SUPERVISOR`, `ADMIN` e `DEVELOPER` via `GET /api/team/recruitment/:id/resume` com `Content-Disposition: attachment` e `Cache-Control: private, no-store`.
- **Serviço `/api/media/:folder/:unitId/:filename`:** as pastas `branding`, `site` e `clients` são públicas com cache imutável (`public, max-age=31536000, immutable`). As demais categorias (`catalog`, `stock`, `team`, `lost-found`, `support`, `wallpapers`) exigem autenticação e validação de unidade. Quando `PUBLIC_API_URL` está configurada, as rotas públicas e de clientes devolvem URLs absolutas para consumo externo pelo site.

## Eventos

Conecte o cliente da equipe ao caminho `/socket.io` com a sessão da API. O servidor usa salas por unidade, perfil e usuário. Entre os eventos consumidos pela interface estão `new_checkin`, `checkout_completed`, `bar_queue_updated`, `shift_closed`, `vouchers_updated`, `clients_updated`, `recruitment_updated`, `site_contact_updated`, `chat_message` e `notification_new`.

Use os eventos operacionais para invalidar o cache no TanStack Query quando o estado mudar. Alterações em `UnitSettings`, `AdmissionPriceRule`, `SiteConfig`, `SitePost` ou `Coupon` também invalidam imediatamente o cache interno da API pública (`/api/public/site-data` e `/api/public/occupancy`).

[Gerenciador de sockets](https://github.com/matteustirado/dev-imc/blob/main/api/src/sockets/socketManager.js) · [Consumidores na interface](https://github.com/matteustirado/dev-imc/blob/main/web/src/App.jsx)