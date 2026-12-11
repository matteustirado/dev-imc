# Arquitetura

[Voltar ao índice](README.md)

## Caminho de uma operação

```mermaid
flowchart LR
    B["Navegador · React"] --> N["Nginx · produção"]
    N -->|"/api e /socket.io"| A["Express e Socket.IO"]
    A -->|Prisma| D["MySQL 8"]
    A -->|"Mídia opcional"| R["Cloudflare R2"]
    A -->|"Eventos por socket"| N
    N --> B
```

Em desenvolvimento, o Vite serve a interface e o navegador acessa a API local diretamente. Em produção, o Nginx serve o build e encaminha HTTP e Socket.IO na mesma origem. O Cloudflare Tunnel conecta os serviços Docker ao acesso externo. [Infraestrutura declarada](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/docker-compose.prod.yml)

## Frontend

O ponto de entrada em `web/src/main.jsx` monta a aplicação. `App.jsx` seleciona modos por perfil, mantém o estado da sessão e reage a eventos do servidor. As páginas reúnem os modos do operador. Os componentes e hooks de domínio concentram a interação de check-in, caixa, bar, cardápio, armários e outros módulos.

- O cliente Axios envia cookies. O contexto de autenticação restaura a sessão e sincroniza alterações de acesso entre abas.
- TanStack Query mantém os dados remotos em cache. Eventos como `new_checkin`, `checkout_completed` e `catalog_updated` invalidam consultas. A API continua sendo a fonte dos dados operacionais.
- A tela do cliente recebe informações de check-in, retorno e checkout pelo `BroadcastChannel` do navegador. Abra as telas na mesma origem e no mesmo perfil do navegador para testar essa sincronização.
- A aplicação oferece manifesto e ícones para uso em janela independente. O código auditado depende da conexão com a API para operar.

[Entrada e modos](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/web/src/App.jsx) · [Contexto de sessão](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/web/src/contexts/AuthContext.jsx)

## API e dados

O Express monta os módulos em `/api`. As rotas selecionam os controllers e aplicam autenticação e permissões. Os controllers consultam a unidade e executam as regras. A camada Prisma acessa o MySQL por meio do adaptador MariaDB.

| Domínio | Registros principais |
| --- | --- |
| Unidade, acesso e turnos | `Unit`, `User`, `UserPreference`, `Shift` |
| Entradas e recursos | `Player`, `CheckIn`, `CheckInEvent`, `Wristband`, `Locker` |
| Preços, vouchers e pedidos | `AdmissionPriceRule`, `Coupon`, `CouponRedemption`, `Product`, `Order`, `OrderItem` |
| Caixa e pagamentos | `Checkout`, `CheckoutAccount`, `CheckoutPayment`, `CashMovement`, `ShiftReconciliation` |
| Estoque | `InventoryItem`, `ProductStockComponent`, `PurchaseOrder`, `StockReceipt`, `StockMovement` |
| Comunicação e suporte | `ChatConversation`, `Notification`, `SupportTicket`, `LostFoundItem` |

O check-in usa o motor de preços e a lógica de vouchers da API. Operações como registrar consumo e fechar caixa usam transações Prisma. Ao alterar um fluxo, confira o hook que envia a solicitação, a rota e o controller, os modelos afetados e os eventos que atualizam a interface.

[Servidor e rotas](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/api/src/server.js) · [Schema e migrações](https://github.com/matteustirado/dev-imc/tree/47caacba53645501314465cfb685cf6c9ddb4989/api/prisma)

## Tempo real e mídia

O servidor valida a sessão Socket.IO antes de colocar a conexão em salas de unidade, perfil e usuário. Mensagens diretas e notificações usam a identidade do destinatário. A disponibilidade de imagens carregadas depende da configuração de mídia. Em R2, a API serve os objetos pelas rotas de mídia, com regras de acesso e cache por categoria. Veja os [contratos da API](API.md) e a [configuração de implantação](IMPLANTACAO.md).
