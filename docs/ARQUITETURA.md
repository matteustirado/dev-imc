# Arquitetura

[Voltar ao índice](README.md)

## Caminho de uma operação

```mermaid
flowchart LR
    B["Navegador · Vórtice (React)"] --> N["Nginx · produção"]
    S["Site institucional · ipanema-rio"] -->|"CORS · /api/public e /api/client-*"| N
    N -->|"/api e /socket.io"| A["Express e Socket.IO"]
    A -->|Prisma| D["MySQL 8"]
    A -->|"Mídia pública e PDFs privados"| R["Cloudflare R2"]
    A -->|"Tradução PT → EN/ES (opcional)"| T["DeepL / LibreTranslate / Fallback"]
    A -->|"Eventos por socket"| N
    N --> B
```

Em desenvolvimento, o Vite serve a interface e o navegador acessa a API local diretamente. Em produção, o Nginx serve o build do Vórtice e encaminha HTTP e Socket.IO para a API na rede interna Docker. O Cloudflare Tunnel expõe o serviço externamente em HTTPS, atendendo tanto o painel administrativo quanto as chamadas cross-origin do `ipanema-rio`. [Infraestrutura declarada](https://github.com/matteustirado/dev-imc/blob/main/docker-compose.prod.yml)

## Frontend

O ponto de entrada em `web/src/main.jsx` monta a aplicação. `App.jsx` resolve o perfil efetivo e os modos liberados via `web/src/utils/rbac.js`, mantém o estado da sessão e reage a eventos Socket.IO.

- **Modos de operação:** `Dashboard` (administração), `Operational` (recepção), `Consumption` (bar/caixa), `Marketing` (CMS espacial do `ipanema-rio`), além dos terminais dedicados (`CustomerDisplay`/PDV, `SelfService`/Totem e `BarQueue` Soft/Prep).
- **Modo Marketing espacial:** segue a mesma linguagem visual do Dashboard e do Operacional, com 4 cards superiores de atalho (`Site & Identidade`, `Espaços & Drinks`, `Novidades & Blog`, `Cupons do Site`), 2 painéis ao vivo (`Contato Geral` e `Pulso do Site`), modais com `useSpatialMorph` + barra lateral `MarketingQuickNav`, arraste para rolar (`useDragToScroll`) e campos multilíngues (`LocalizedInput`) com tradução automática `PT → EN / ES`.
- **Gestão integrada no painel administrativo:** `ClientsModal` gerencia contas Nível 0 do portal e `TeamModal` incorpora a subárea `TeamRecruitment` para triagem de currículos PDF recebidos pelo site.
- **Estado e rede:** o cliente Axios envia cookies automaticamente; o contexto `AuthContext` restaura a sessão e sincroniza saída/troca entre abas; o TanStack Query mantém o cache invalidado em tempo real pelos eventos do Socket.IO.
- **Tela do cliente (PDV):** recebe atualizações de check-in, retorno e checkout via `BroadcastChannel` na mesma origem e perfil do navegador.

[Entrada e modos](https://github.com/matteustirado/dev-imc/blob/main/web/src/App.jsx) · [Regras de RBAC](https://github.com/matteustirado/dev-imc/blob/main/web/src/utils/rbac.js) · [Contexto de sessão](https://github.com/matteustirado/dev-imc/blob/main/web/src/contexts/AuthContext.jsx)

## API e dados

O Express monta os módulos em `/api`, separando middlewares de equipe (`authMiddleware.js`) e de portal de clientes (`clientAuthMiddleware.js`). A camada Prisma acessa o MySQL 8 por meio do adaptador MariaDB.

| Domínio | Registros principais |
| --- | --- |
| Unidade, acesso e turnos | `Unit`, `UnitSettings`, `User`, `StaffProfile`, `UserPreference`, `Shift` |
| Entradas e recursos | `Player`, `CheckIn`, `CheckInEvent`, `Wristband`, `Locker`, `LockerTier` |
| Preços, vouchers e pedidos | `AdmissionPriceRule`, `Coupon`, `CouponWeekday`, `CouponBenefitItem`, `CouponRedemption`, `Product`, `Order`, `OrderItem` |
| Portal do cliente (Nível 0) | `ClientAccount`, `ArchivedClientAccount`, `ClientVoucherClaim` |
| Site institucional e CMS | `SiteConfig`, `SitePost`, `SiteContactMessage` |
| Recrutamento e auditoria | `CareerApplication`, `AuditEvent` |
| Caixa e pagamentos | `Checkout`, `CheckoutAccount`, `CheckoutPayment`, `CashMovement`, `ShiftReconciliation` |
| Estoque | `InventoryItem`, `ProductStockComponent`, `PurchaseOrder`, `StockReceipt`, `StockMovement`, `Supplier` |
| Comunicação e suporte | `ChatConversation`, `ChatMessage`, `Notification`, `SupportTicket`, `LostFoundItem` |

Regras transversais importantes:
- **Fuso horário:** cálculo de tarifas, lotação, validade de vouchers e janela fixa de 7 dias para emissão de cupons nominais operam sempre em `America/Sao_Paulo`.
- **Sincronização automática com o site:** `GET /api/public/site-data` deriva `pricing` diretamente de `UnitSettings` + `AdmissionPriceRule` e `activeCoupons` diretamente dos vouchers com `publishOnSite = true`.
- **Ponte cupom nominal → check-in:** ao aplicar um código nominal gerado pelo portal no check-in da recepção, a transação Prisma valida se a conta não está bloqueada, vincula `clientAccountId` à comanda e atualiza `ClientVoucherClaim.status` para `USED`.

[Servidor e rotas](https://github.com/matteustirado/dev-imc/blob/main/api/src/server.js) · [Schema e migrações](https://github.com/matteustirado/dev-imc/tree/main/api/prisma)

## Tempo real, mídia e arquivos privados

- **Socket.IO:** valida a sessão da equipe antes de registrar salas de unidade, perfil e usuário, emitindo eventos para check-in, bar, estoque, equipe, clientes, recrutamento, contatos do site, chat e notificações.
- **Armazenamento de objetos (R2):** imagens públicas do site (`site`), avatares (`clients`) e identidade (`branding`) são servidas sem autenticação em `/api/media/:folder/:unitId/:filename` após reprocessamento em `.webp` (sem EXIF). Currículos enviados por `POST /api/public/careers` passam por validação de assinatura e tokens PDF proibidos e são gravados em `private-resumes/<unitId>/<uuid>.pdf`, acessíveis somente via endpoint autenticado de recrutamento. Em desenvolvimento sem R2, PDFs privados usam `.local-storage/` na pasta da API.

Veja os [contratos da API](API.md) e a [configuração de implantação](IMPLANTACAO.md).