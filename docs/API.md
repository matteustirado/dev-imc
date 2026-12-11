# API e eventos

[Voltar ao índice](README.md)

## Conexão e sessão

A API usa JSON sobre HTTP sob `/api`. Em desenvolvimento a origem padrão é `http://localhost:3000`. Em produção a interface usa `/api` na própria origem, pelo Nginx. Clientes no navegador precisam enviar cookies. Em chamadas entre origens, a origem da interface deve constar em `FRONTEND_URL`.

| Método e caminho | Uso |
| --- | --- |
| `POST /api/auth/login` | Valida a identificação e a credencial fornecidas e grava um JWT no cookie `token`. O login tem limites de tentativas. |
| `GET /api/auth/me` | Retorna os dados da sessão atual. |
| `POST /api/auth/logout` | Encerra a sessão e limpa o cookie. |
| `GET /api/health/live` | Verifica o processo da API. |
| `GET /api/health/ready` | Consulta o MySQL e responde com HTTP 503 em caso de indisponibilidade. |
| `GET /api/health/speed` | Retorna um payload de diagnóstico para uma sessão autenticada. |

O cookie é HttpOnly e usa `SameSite=Lax` e `Secure` em produção. Rotas protegidas validam a sessão. Quando a rota exige perfil, a API também aplica a permissão específica. Respostas sob `/api` recebem diretivas para evitar cache, com política própria nas rotas de mídia.

Para conferir o contrato localmente, envie `username` e `password` da conta de teste configurada no seed. O PowerShell conserva o cookie na variável de sessão.

```powershell
$body = @{ username = "dev-local"; password = "<senha-local-do-seed>" } | ConvertTo-Json
$origin = "http://localhost:3000"
Invoke-RestMethod "$origin/api/auth/login" -Method Post -ContentType "application/json" -Body $body -SessionVariable localSession
Invoke-RestMethod "$origin/api/auth/me" -WebSession $localSession
Invoke-RestMethod "$origin/api/auth/logout" -Method Post -WebSession $localSession
```

## Mapa de rotas

Todos os prefixos abaixo são relativos a `/api`. Use os arquivos de rota para confirmar método, parâmetros e perfil permitido. Os controllers definem os dados aceitos e o formato retornado.

| Prefixo | Responsabilidade |
| --- | --- |
| `/shifts`, `/close` | Abrir e consultar turno, registrar movimentações e finalizar o caixa. |
| `/checkin`, `/lockers`, `/returns` | Preparar entrada, consultar pulseira e comandas, gerenciar armários e reabrir retornos elegíveis. |
| `/consumption`, `/checkout` | Consultar comanda, lançar pedido, acompanhar filas, registrar entrega, liquidar a conta e bloquear consumo. |
| `/catalog`, `/stock`, `/vouchers` | Gerenciar produtos, disponibilidade, compras, entradas, contagem, perdas e promoções. |
| `/system`, `/team`, `/profile` | Gerenciar configurações da unidade, equipe e preferências da conta. |
| `/operational`, `/reports`, `/printer`, `/lost-found` | Consultar operação, gerar relatórios e recibos e registrar ocorrências de achados e perdidos. |
| `/chat`, `/notifications`, `/support` | Mensagens, notificações e chamados de suporte. |
| `/media` | Servir imagens por categoria, unidade e nome do objeto. |

[Definições de rotas](https://github.com/matteustirado/dev-imc/tree/47caacba53645501314465cfb685cf6c9ddb4989/api/src/routes) · [Controllers](https://github.com/matteustirado/dev-imc/tree/47caacba53645501314465cfb685cf6c9ddb4989/api/src/controllers)

## Erros e mídia

- **400** indica corpo inválido ou falha de validação. **401** indica que a sessão precisa ser refeita. **403** indica acesso ou origem sem permissão.
- **404** pode indicar que um registro não está disponível no escopo da operação. **409** indica conflito com o estado atual. **413** indica que a requisição excedeu o limite.
- O parser JSON aceita até 512 KB nas rotas comuns e até 10 MB nos módulos preparados para mídia. Os campos de imagem aceitam JPEG, PNG, WebP e GIF com até 5 MiB após decodificação.
- `GET /api/media/:folder/:unitId/:filename` usa cache público em `branding`. As demais categorias exigem autenticação e verificam a unidade, com acesso de desenvolvedor tratado pela rota. Sem R2, os módulos que usam o serviço de imagens podem persistir a representação em linha.

## Eventos

Conecte o cliente ao caminho `/socket.io` com a sessão da API. O servidor usa salas por unidade, perfil e usuário. Entre os eventos consumidos pela interface estão `new_checkin`, `checkout_completed`, `bar_queue_updated`, `shift_closed`, `chat_message` e `notification_new`. Use os eventos operacionais para reler os dados quando o estado mudar. Ao reconectar, confira se o cliente voltou a receber atualizações.

[Gerenciador de sockets](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/api/src/sockets/socketManager.js) · [Consumidores na interface](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/web/src/App.jsx)
