# Operação e homologação

[Voltar ao índice](README.md)

Use um ambiente de teste e contas por perfil. O seed cria a unidade e a conta `DEVELOPER`. Prepare preços, armários, produtos, vouchers e equipe antes de percorrer a homologação completa. [Instalação local](DESENVOLVIMENTO.md)

## Níveis de acesso e modos por perfil (RBAC 0–7)

| Nível | Perfil / Cargo | Modos e áreas liberadas |
| --- | --- | --- |
| **0** | Cliente (`CLIENT`) | Portal externo `ipanema-rio` (conta própria, avatar 1:1, emissão e carteira de cupons nominais). Sem acesso ao Vórtice. |
| **1–2** | Consumo (`CONSUMPTION`, `ATTENDANT`, `BARMAN`) | Roteado automaticamente pelo cargo: **Atendente** entra direto no tablet `bar_soft` e **Barman** no tablet `bar_prep`, sem exigir abertura de caixa. O cargo **Chefe de Bar** recebe permissões equivalentes à Supervisão. |
| **3** | Recepção (`RECEPTION`) | Operacional e PDV (tela do cliente). Não acessa gestão de Clientes do portal, Recrutamento, Relatórios, Sistemas ou Marketing. |
| **4** | Supervisão (`SUPERVISOR` e `Chefe de Bar`) | Administração, Operacional, Consumo, PDV, Autoatendimento, filas de bar, **Clientes** (contas do portal) e **Equipe → Recrutamento**. |
| **5** | Marketing (`MARKETING`) | Acesso exclusivo ao **Modo Marketing** (Site & Identidade, Espaços & Drinks, Novidades & Blog, Cupons do Site e Contato Geral). Sem acesso a caixa, operação de balcão ou telas administrativas. |
| **6** | Administração / Gerência (`ADMIN`) | Todos os módulos operacionais e administrativos, incluindo Clientes, Recrutamento, Relatórios e Sistemas. Sem acesso ao Modo Marketing e ao Console DEV. |
| **7** | Desenvolvimento (`DEVELOPER`) | Acesso total a todos os modos, incluindo **Marketing** e **Suporte DEV**, sem obrigatoriedade de abertura de caixa. |

A API aplica validação de perfil em cada rota. [Regras de RBAC](https://github.com/matteustirado/dev-imc/blob/main/web/src/utils/rbac.js) · [Contratos da API](API.md)

## Preparar a unidade

1. Em **Sistemas**, revise identidade, tabela de preços, janelas de horário e feriados (refletidos automaticamente no `ipanema-rio`) e dados dos recibos.
2. Em **Equipe**, cadastre contas de teste por nível (`CONSUMPTION`, `RECEPTION`, `SUPERVISOR`, `MARKETING`, `ADMIN`).
3. Configure níveis e posições dos armários e separe uma pulseira NFC de teste.
4. Cadastre produtos de consumo com estação de preparo (`SOFT` / `PREP`) e componentes de estoque quando aplicável.
5. Em **Vouchers**, crie campanhas de teste; em **Marketing → Cupons do Site**, publique uma delas para validar o resgate nominal pelo portal.
6. Em **Marketing → Site & Identidade**, revise os textos do Hero, backdrops dos 7 capítulos, redes sociais, localização e visibilidade da lotação ao vivo.

## Validar a jornada operacional

| Etapa | Resultado esperado |
| --- | --- |
| Abrir o turno de teste | O caixa do operador fica aberto (não exigido para `DEVELOPER`, `MARKETING` e tablets de bar). |
| Preparar e confirmar check-in | A tarifa segue a regra configurada. A comanda abre vinculando pulseira e armário. |
| Aplicar cupom nominal do site no check-in | Ao informar o código emitido no portal, a recepção aplica o benefício, vincula a conta do cliente na comanda e marca o cupom como `USED`. |
| Lançar e entregar pedidos | Os itens aparecem na estação correspondente do bar e atualizam em tempo real após entrega. |
| Consultar e liquidar a comanda | O checkout registra pagamentos, devolve armário/pulseira e gera o comprovante. |
| Testar retorno elegível | A recepção localiza a comanda dentro do prazo em minutos e reabre a entrada. |
| Encerrar o caixa | Conferência de valores, sangrias e notas fiscais batem com o relatório gerencial. |

## Validar portal `ipanema-rio`, Clientes, Recrutamento e Marketing

| Fluxo | Resultado esperado |
| --- | --- |
| **Modo Marketing (CMS & Tradução)** | Editar uma frase em Português e sair do campo preenche automaticamente as abas `EN` e `ES`. Enviar uma imagem converte para `.webp` e exibe via `/api/media/site/...`. |
| **Blog & Contato Geral** | Publicar um artigo com blocos aparece em `GET /api/public/posts`. Enviar `POST /api/public/contact` aparece em tempo real no card e modal **Contato Geral** do Marketing. |
| **Recrutamento (`Equipe → Recrutamento`)** | Enviar currículo PDF em `POST /api/public/careers` gera protocolo `CAR-...`, aparece filtrado por área no modal de Equipe e permite download seguro do PDF. PDFs com scripts (`/JavaScript`) são rejeitados com HTTP `422` (`UNSAFE_PDF`). |
| **Gestão de Clientes (`Clientes`)** | Cadastrar cliente em `POST /api/client-auth/register` lista a conta no modal **Clientes**; edição de dados críticos, reset de senha (revoga JWT anterior), bloqueio (`403 ACCOUNT_BLOCKED`) e exclusão/arquivamento (libera e-mail, `@username` e CPF) funcionam com log em `AuditEvent`. |

## Diagnóstico de balcão e integração

- **Sessão encerrada.** Entre novamente e confirme o perfil e a unidade antes de retomar o fluxo.
- **Falha de NFC.** Confira suporte/permissão Web NFC no navegador ou se o leitor USB envia o código seguido de Enter.
- **Tela do cliente (PDV) sem atualização.** Mantenha ambas as abas na mesma origem e no mesmo perfil do navegador.
- **Fila do bar sem atualização.** Verifique a conexão Socket.IO e se o produto pertence à estação aberta (`SOFT` ou `PREP`).
- **Cupom nominal recusado no check-in.** Verifique se o cupom é para a data atual (fuso `America/Sao_Paulo`), se ainda não foi utilizado (`USED`) e se a conta do cliente não está bloqueada.
- **Site `ipanema-rio` recebe HTTP `403` (CORS).** Confirme se a origem consta em `SITE_URL` / `CORS_ALLOWED_ORIGINS` no `.env.prod` e repassada no `docker-compose.prod.yml`.
- **Site ou painel retorna HTTP `502` após recriar a `api`.** Reinicie o container `web` (`docker compose ... restart web`) para o Nginx atualizar o IP interno da API.
- **Currículo recusado com `UNSAFE_PDF`.** O arquivo contém scripts ou anexos embutidos; oriente o candidato a exportar novamente o PDF como documento simples sem conteúdo ativo.