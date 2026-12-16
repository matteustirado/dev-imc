# Arquitetura

[Voltar ao índice](../README.md)

## Caminho de uma operação

```mermaid
flowchart LR
    B["Navegador · Vórtice (React)"] --> N["Nginx · produção"]
    S["Site institucional · ipanema-rio"] -->|"CORS / Rede interna · /api/public e /api/client-*"| N
    N -->|"/api e /socket.io"| A["Express e Socket.IO"]
    A -->|Prisma| D["MySQL 8"]
    A -->|"Mídia pública e PDFs privados"| R["Cloudflare R2"]
    A -->|"Tradução PT → EN/ES (opcional)"| T["DeepL / LibreTranslate / Fallback"]
    A -->|"Eventos Socket.IO (equipe) + SSE (site)"| N
    N --> B
    N --> S
```

Em desenvolvimento, o Vite serve a interface e o navegador acessa a API local diretamente. Em produção, o Nginx serve o build do Vórtice e encaminha HTTP, SSE e Socket.IO para a API na rede interna Docker. O Cloudflare Tunnel expõe os serviços externamente em HTTPS, atendendo o painel administrativo e o site `ipanema-rio`. [Infraestrutura declarada](https://github.com/matteustirado/dev-imc/blob/main/docker-compose.prod.yml)

## Frontend

O ponto de entrada em `web/src/main.jsx` monta a aplicação. `App.jsx` resolve o perfil efetivo e os modos liberados via `web/src/utils/rbac.js`, mantém o estado da sessão, controla o papel de parede global (incluindo os terminais de bar) e reage a eventos Socket.IO.

* **Modos de operação:** `Dashboard` (administração), `Operational` (recepção), `Consumption` (bar/caixa), `Marketing` (CMS espacial do `ipanema-rio`), além dos terminais dedicados (`CustomerDisplay`/PDV, `SelfService`/Totem e `BarQueue` Soft/Prep).
* **Terminais Barman (`bar_prep`) e Atendente (`bar_soft`):** compartilham o motor de tema Dia/Noite e papel de parede personalizado do operador (`UserPreference`) e oferecem acesso direto ao `SettingsModal` pelo botão de engrenagem no cabeçalho para edição de perfil, senha e plano de fundo.
* **Check-in e Vouchers:** `VoucherForm` permite definir descrição/regras (`rules.description`) e critérios automáticos por cadastro (`BIRTHDAY`, `AGE_RANGE`, `SIGNUP_PERIOD`). No Check-in, `CheckInCanvas` exibe os benefícios elegíveis ao buscar o `@username` e `CheckInCommand` renderiza o balão de descrição expansível/recolhível do voucher aplicado.
* **Modo Marketing espacial:** 4 cards superiores (`Site & Identidade`, `Espaços & Drinks`, `Novidades & Blog`, `Cupons do Site`) e 2 painéis ao vivo (`Contato Geral` e `Pulso do Site`), modais com `useSpatialMorph` + `MarketingQuickNav`, arraste para rolar (`useDragToScroll`), campos multilíngues (`LocalizedInput`) e vínculo opcional entre drinks da carta do site e produtos do Cardápio (`catalogProductId`).
* **Gestão integrada:** `ClientsModal` gerencia contas Nível 0 do portal e `TeamModal` incorpora `TeamRecruitment` para triagem de currículos PDF.
* **Estado e rede:** Axios envia cookies automaticamente; `AuthContext` restaura a sessão e sincroniza saída/troca entre abas; TanStack Query invalida cache via Socket.IO; a tela do cliente (PDV) sincroniza via `BroadcastChannel`.

[Entrada e modos](https://github.com/matteustirado/dev-imc/blob/main/web/src/App.jsx) · [Regras de RBAC](https://github.com/matteustirado/dev-imc/blob/main/web/src/utils/rbac.js) · [Contexto de sessão](https://github.com/matteustirado/dev-imc/blob/main/web/src/contexts/AuthContext.jsx)

## API e dados

O Express monta os módulos em `/api`, separando middlewares de equipe (`authMiddleware.js`) e de portal de clientes (`clientAuthMiddleware.js`). A camada Prisma acessa o MySQL 8 por meio do adaptador MariaDB.

| Domínio | Registros principais |
| --- | --- |
| Unidade, acesso e turnos | `Unit`, `UnitSettings`, `User`, `StaffProfile`, `UserPreference`, `Shift` |
| Entradas e recursos | `Player`, `CheckIn`, `CheckInEvent`, `Wristband`, `Locker`, `LockerTier` |
| Preços, vouchers e pedidos | `AdmissionPriceRule`, `Coupon`, `CouponWeekday`, `CouponBenefitItem`, `CouponRedemption`, `Product`, `ProductIngredient`, `Order`, `OrderItem` |
| Portal do cliente (Nível 0) | `ClientAccount`, `ArchivedClientAccount`, `ClientVoucherClaim` |
| Site institucional e CMS | `SiteConfig`, `SitePost`, `SiteContactMessage` |
| Recrutamento e auditoria | `CareerApplication`, `AuditEvent` |
| Caixa e pagamentos | `Checkout`, `CheckoutAccount`, `CheckoutPayment`, `CashMovement`, `ShiftReconciliation` |
| Estoque | `InventoryItem`, `ProductStockComponent`, `PurchaseOrder`, `StockReceipt`, `StockMovement`, `Supplier` |
| Comunicação e suporte | `ChatConversation`, `ChatMessage`, `Notification`, `SupportTicket`, `LostFoundItem` |

Regras transversais importantes:

* **Fuso horário:** tarifas, lotação, validade de vouchers, aniversariantes e janela de 7 dias operam sempre em `America/Sao_Paulo`.
* **Unicidade global de `@username` e acesso unificado:** `User.username` e `ClientAccount.username` compartilham namespace único, validado em todos os fluxos de cadastro e edição (site, Equipe e Clientes). Contas ativas da equipe autenticam no `ipanema-rio` com a mesma senha, criando/sincronizando automaticamente o registro espelho em `ClientAccount`, com sincronização bidirecional de senha.
* **Sincronização automática com o site:** `GET /api/public/site-data` deriva `pricing` de `UnitSettings` + `AdmissionPriceRule`, `activeCoupons` de `Coupon` (`publishOnSite = true`) e enriquece os drinks de `SiteConfig.spaces` que possuem `catalogProductId` com `ingredients`, `description` e `allergyAlert` do `Product` (sem expor preços).
* **Motor de vouchers no Check-in:** `GET /api/checkin/client/:username` avalia cupons nominais do dia e vouchers automáticos por critério de cadastro (`BIRTHDAY`, `AGE_RANGE`, `SIGNUP_PERIOD`), priorizando VIP e maior desconto. Na confirmação (`POST /api/checkin`), a transação valida novamente o critério, vincula `clientAccountId` e registra `CouponRedemption`.

[Servidor e rotas](https://github.com/matteustirado/dev-imc/blob/main/api/src/server.js) · [Schema e migrações](https://github.com/matteustirado/dev-imc/tree/main/api/prisma)

## Tempo real, mídia e arquivos privados

* **Socket.IO (equipe):** valida a sessão da equipe antes de registrar salas de unidade, perfil e usuário, emitindo eventos para check-in, bar, estoque, equipe, clientes, recrutamento, contatos do site, chat e notificações.
* **SSE (site público):** `GET /api/public/events` notifica o `ipanema-rio` quando `site-data` ou `occupancy` são invalidados no servidor.
* **Armazenamento de objetos (R2):** imagens públicas (`site`, `clients`, `branding`) são servidas sem autenticação em `/api/media/:folder/:unitId/:filename` após reprocessamento em `.webp` (sem EXIF). Currículos enviados por `POST /api/public/careers` são validados e salvos em `private-resumes/<unitId>/<uuid>.pdf`, acessíveis somente via endpoint autenticado de recrutamento.

Veja os [contratos da API](API.md) e a [configuração de implantação](IMPLANTACAO.md).