# Sólides — integração de leitura (primeira etapa)

Esta etapa disponibiliza consultas autenticadas e não altera registros na Sólides ou na base Vórtice. A presença de uma credencial configurada não prova a conexão, a cobertura do contrato ou a disponibilidade das APIs. O ponto em tempo real ainda não está habilitado.

## Configuração de servidor

Em uma instalação controlada pelo administrador, fornecer no ambiente **da API**, nunca no navegador ou em variáveis `VITE_*`:

| Variável | Finalidade |
| --- | --- |
| `SOLIDES_UNIT_ID` | ID interno exato da unidade Vórtice autorizada para o conector. |
| `SOLIDES_GESTAO_UNIT_NAME` | Nome exato da unidade retornado em `unity.name` na Gestão. Obrigatório para o acesso ao diretório Gestão. |
| `SOLIDES_GESTAO_TOKEN` | Token de integração da Sólides Gestão. |
| `SOLIDES_DP_TOKEN` | Token de integração independente do DP (Tangerino). |

Valores vazios desabilitam o provedor. Nunca incluir valores reais em commits, logs, documentação, prints, respostas HTTP ou arquivos do frontend. O arquivo de exemplo contém apenas placeholders vazios. O compose de produção transporta essas variáveis exclusivamente ao serviço API.

A versão atual é deliberadamente de uma unidade Vórtice por instalação/conector. Antes de configurar, confirme a empresa e a unidade autorizada no provedor e a correspondência exata de `unity.name`; a aplicação ignora colaboradores sem essa correspondência. A credencial DP deve pertencer ao empregador autorizado. Seus catálogos são dados organizacionais, não cadastros individuais. A futura extensão multiunidade exigirá vínculo persistido de tenant/unidade e credenciais segregadas; não configurar uma mesma credencial em todas as unidades por conveniência.

## Rotas internas

Prefixo `/api/solides`. Todas são GET, autenticadas, sem cache. As rotas administrativas exigem Gerência ou DEV; terminais de sistema não ganham permissão DEV. A unidade deriva da sessão autenticada — não é recebida por query.

- `GET /status`: `{gestao:{status,configured},dp:{status,configured},readOnly:true,livePunchSupported:false}`. Status indica apenas configuração local (configured/unconfigured), sem chamar o provedor.
- `GET /gestao/connection`: testa leitura documentada de um registro de Gestão; sem retornar dados.
- `GET /dp/connection`: testa endpoint oficial `/test`, sem devolver dados do empregador.
- `GET /gestao/collaborators?page=1&pageSize=25`: diretório limitado à unidade vinculada, retornando ID externo, nome, matrícula, cargo, departamento, gestor e atividade; exclui CPF, documentos, e-mail pessoal, salário, PIN e outros campos não necessários. A filtragem por unidade ocorre sobre a página do provedor: uma página vazia pode indicar apenas que seus registros pertencem a outra unidade; `hasMore` reflete a paginação do provedor, não um total de colaboradores.
- `GET /dp/job-roles`, `/dp/workplaces`, `/dp/work-schedules`, `/dp/adjustment-reasons`: catálogos documentados do empregador, sem dados de ponto, documentos ou outros dados pessoais de empregados. Mesma paginação.
- `GET /me`: sessão própria de colaborador (sem terminais), indicando `unconfigured` ou `link_required`. Nenhuma consulta externa, identificação de empregado, informação de outro usuário ou comprovação de marcação.

Listagens retornam `{items,page,pageSize,hasMore}`; páginas do Vórtice começam em 1, traduzidas em 0 para catálogos DP. A página é limitada a 100 registros. Status de conexão `connected` só após resposta efetivamente válida do provedor, com horário ISO. Erros retornam `{code,error}` sem conteúdo de resposta externa (401/403 do provedor viram erro de credencial sanitizado, 429 vira indisponibilidade temporária, timeout é 504). Limites de consultas, timeout de oito segundos, tamanho máximo da resposta e bloqueio de redirects evitam consultas ilimitadas, circulação de credenciais e resposta inesperada.

## Validação antes de habilitar

1. Rodar `node --test api/src/services/solides.service.test.js`; os testes são isolados e não acessam a rede.
2. Em homologação autorizada, confirmar status desabilitado sem credenciais e sem requisições.
3. Configurar somente credenciais oficialmente fornecidas à unidade; verificar `/status`, repetir conexão de cada provedor e verificar falhas explícitas se token inválido.
4. Testar permissões: colaborador comum não pode acessar diretório/admin; terminal não pode acessar dados de RH; gerente de outra unidade não consegue consultar provedor. Confirmar não haver respostas com CPF, PIN, documentos, token ou registros de outras unidades.
5. Conferir paginação Gestão, nomes e vínculo de unidade com o RH; conferir catálogos DP com o setor autorizado. Conferir indisponibilidade/limite do fornecedor sem alterar nenhuma informação.
6. Validar conexão real, documentar contrato/escopo de cada API e revisar registros de acesso. Somente após isso autorizar mapeamento persistido por IDs externos estáveis e sincronização, inicialmente sem sobrescrever informações locais.

## Etapas ainda não habilitadas

- Vínculos individuais e consulta da própria escala/marcações/folha de ponto (DP) precisam de mapeamento de colaborador validado e verificação de autorização na origem.
- O lançamento retroativo documentado em DP não é uma marcação ao vivo. O registro ao vivo com câmera/PIN precisa de método oficial e validação de finalidade, autorização, retenção e sessão individual. Não guardar PIN/biometria na prévia, não automatizar login da interface web externa, não simular sucesso.
- Demais operações de RH/DP (escritas, documentos, folha, benefícios, férias, webhooks, auditoria persistente) só devem ser ativadas após respectivas permissões e validações do fornecedor, testes de isolamento e idempotência. Não foi executada migração nem chamada a dados reais.

Referências oficiais: [API Gestão](https://gestaoapidocs.solides.com.br/), [API DP](https://docs.tangerino.com.br/), [registro de ponto oficial](https://ajuda.solides.com.br/hc/pt-br/articles/25327971456525-Como-bater-ponto-na-S%C3%B3lides).

## Vínculo individual Gestão — segunda etapa, desativada por padrão

O arquivo de migração `20261223055000_add_solides_gestao_links/migration.sql` acrescenta exclusivamente a tabela `SolidesGestaoLink`, com FKs locais e unicidade por unidade, usuário e ID externo. Não foi aplicado ao banco. Depois de aprovação específica, aplicar a migração e gerar o Prisma Client em ambiente de teste. Somente após validação e autorização, configurar `SOLIDES_GESTAO_LINKS_ENABLED=true` no ambiente API; por padrão permanece `false`. Enquanto desligada, as rotas de vínculo não consultam a nova tabela nem o provedor.

- `GET /links?page=1&pageSize=25`: Gerência e DEV não terminal consultam apenas vínculos da própria unidade; `enabled` indica se Gerência pode aprovar e `canRevoke` se pode revogar. Status de cada item indica vínculo local ou necessidade de revalidação, não disponibilidade de DP. A assinatura interna de configuração nunca é retornada.
- `POST /links`: somente usuário com papel ADMIN da unidade. Corpo estrito: `{userId,gestaoExternalId,confirmed:true,reason}`. IDs são escolhidos individualmente; exige justificativa de 8–500 caracteres. O solicitante deve confirmar a correspondência manual de identidade em sua atribuição de RH. O servidor verifica funcionário ativo da mesma unidade (exclui todos os perfis DEVELOPER, inclusive terminais), busca o ID exato via `GET /colaboradores/{id}` e confirma mesma unidade da Gestão e vínculo ativo. Ausência/ambiguidade do status, resposta inesperada, ID/unidade divergentes ou fornecedor indisponível bloqueiam o registro. A unidade é vinculada pelo nome exato e deve ser única no empregador autorizado; não habilitar quando houver ambiguidades. Nenhum CPF, PIN ou campo privado é usado para associação nem persistido.
- Criação em transação com evento de auditoria; conflitos não sobrescrevem vínculos existentes. Não concede papel/permissão operacional, não cria usuário nem registra nada na Sólides.
- `DELETE /links/:id`: somente ADMIN, restrito à própria unidade, exige `{confirmed:true,reason}`; remoção da associação local e evento de auditoria em transação, preservando colaboradores e registros externos. Rotação da credencial invalida o vínculo para futuras consultas e exige revogação/reaprovação explícita.
- `GET /me`: acrescenta `gestaoLinked` booleano referente apenas à associação local da própria sessão ativa, sem ID externo nem dados pessoais. Não indica vínculo DP nem comprovação da presença ou marcação.

Validação: além dos testes anteriores, executar `node --test api/src/services/solidesLink.service.test.js`. Verificar concorrência, duplicidade, autorização de Gerência, rejeição de IDs de outras unidades, revogação, rotação e auditoria. Não usar token real antes de autorização e configuração de homologação. Nenhum endpoint pessoal que retorne registros externos foi habilitado: antes de cada futura leitura sensível, a aplicação precisará revalidar vínculo ativo e unidade do colaborador no provedor e usar estritamente o ID persistido (nunca um ID enviado pelo cliente).

**Bloqueio documental DP:** o guia público descreve consulta de pontos com filtro de empregado e folha de ponto PDF, mas não foi possível confirmar publicamente os schemas de detalhe do empregado, pertencimento exato à unidade/empregador e resposta isolada da folha (Swagger externo indisponível). Não foi criado vínculo DP nem leitura de pontos/folhas, e a aplicação continua informando que precisa de vínculo oficial. Solicitar ao fornecedor especificação e autorização formais, inclusive da autenticação individual para ponto ao vivo.

## Gestão em duas direções: revisão de edição de perfil (terceira etapa)

A Sólides é a fonte dos dados de nome, cargo e departamento. As rotas de catálogo `GET /gestao/cargos` e `GET /gestao/departamentos` retornam somente IDs externos e nomes. O diretório inclui IDs de cargo/departamento, data da consulta e metadados de vínculo local, sem dados privados adicionais. Se a camada de vínculo não estiver habilitada, `linksAvailable=false` indica que a informação de vínculo não foi consultada.

### Edição proposta / revisada

`GET /gestao/links/:id/profile` (somente ADMIN) retorna versão opaca do registro e nome/cargo/departamento/unidade, além de `writeAvailable` e `blockedReason`. A leitura usa o vínculo persistido da mesma unidade e revalida a origem (ID, unidade e ativo).

`PATCH /gestao/links/:id/profile` exige papel ADMIN ativo, o mesmo vínculo ainda válido, `{version,changes,confirmed:true,reason}`, versão retornada pela leitura, motivo entre 8 e 500 caracteres e mudanças limitadas a `name`, `positionId`, `departmentId` (IDs existentes no catálogo). Não aceita CPF, e-mail, credencial, cargo de acesso, papel, unidade, salário ou outros campos do cliente. Não altera registros User/StaffProfile do Vórtice, nem credenciais ou permissões operacionais. A tentativa e seu resultado são auditados sem campos pessoais de origem ou segredos.

A API documental Gestão exige `name`, `email` e `cpf` no `PUT /colaboradores/{id}`; nome não alterado e os demais campos obrigatórios são reaproveitados da resposta oficial somente no servidor, enviados à própria Sólides, nunca ao navegador ou log. O fornecedor não esclarece a semântica de preservação dos campos omitidos nem garantias de versão condicional. Não se pode presumir que um PUT é PATCH ou que o servidor respeita If-Match.

Por isso permanecem obrigatoriamente **desativadas até homologação formal** as flags `SOLIDES_GESTAO_PROFILE_WRITE_ENABLED` e `SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED` (ambas false por padrão). Antes de habilitá-las, obter confirmação oficial da Sólides de que campos omitidos são preservados e validar em ambiente autorizado, com dados sintéticos, que a resposta GET fornece ETag forte, PUT com If-Match desatualizado é recusado e os campos restantes não são modificados. Se ETag forte faltar, campo obrigatório estiver ausente/ambíguo ou flags estiverem desligadas, nenhuma atualização é enviada. `gestao.writeAvailable` em status representa apenas prontidão de configuração; o registro individual precisa passar todas as verificações.

A implementação preparada usa PUT oficial com If-Match e versão HMAC de todo o snapshot, sem reenvio automático (nem em falha, conflito ou timeout). Uma releitura documentada valida os campos aprovados e preservação do restante. Conflitos exigem nova revisão. Se o estado final não puder ser confirmado ou houver alteração inesperada, retorna `verification_required`: não repetir, conferir manualmente. A ação só retorna `applied` se o estado de origem for observado e verificado; se os dados já forem iguais, informa `unchanged:true` e não envia PUT.

### Sincronização e ocorrências

O sincronizador de leitura separado pode consumir snapshot estrito e paginado via `snapshotPage`, sem inferir demissão/ausência de páginas inválidas. O webhook opcional `/api/solides-sync/webhook` usa cabeçalho fixo `X-Vortice-Solides-Webhook` com segredo aleatório de 32–256 caracteres imprimíveis sem whitespace, aceitando somente eventos novo_colaborador, edicao_colaborador e demissao_colaborador; payload serve apenas como sinal de atualização, não como fonte de dados. Pull estrito em duas passagens, consulta inicial e atualização periódica a cada 12 horas, nenhuma alteração em User. Flags de sync/webhook/poll desabilitadas por padrão. A primeira sincronização não deve ser ativada antes da autorização da migração e validação do escopo.

`POST /ocorrencias` consta no [documento Gestão](https://gestaoapidocs.solides.com.br/), mas usa CPF e não documenta mecanismo de idempotência. O único GET listado para todas as ocorrências recupera a empresa inteira, sem filtro individual documentado. Ocorrências colaborador não foram habilitadas na integração de escrita: confirmar com fornecedor filtro/escopo e contrato idempotente; não usar publicação automática ou retry em ações disciplinares. DP segue separado e pendente.

## Consultas gerenciais e homologação de escrita (23/12/2026)

- Cadastro, cargos e setores: leitura oficial. QA de cargo e setor externos temporários: criação, edição, exclusão e catálogo original preservado. A interface de gravação de catálogo ainda não está habilitada.
- Atualização cadastral: duas tentativas explicitamente autorizadas, somente nome e depois nome com CPF/e-mail originais, receberam HTTP 422. Nenhuma alteração observável. Manter flags de escrita desligadas e indicador amarelo.
- Endpoint somente leitura /solides/gestao/insights: paginação oficial, ADMIN/DEVELOPER na unidade configurada, projeção mínima (nunca CPF, e-mail, salário individual ou ano de nascimento). Organo­grama não infere chefia; aniversários usam somente dia/mês; desligamentos não são inferidos de ausências; rotatividade é estimativa limitada ao cadastro disponível.
- QA oficial: 32 ativos na unidade, 32 aniversários com data disponível, 0 desligamentos, 0 relações de chefia internas, índice calculável em apenas 1 dos 12 meses. Não atribuir verde a organograma ou rotatividade sem cobertura. Nenhuma migração, gravação externa ou alteração da sincronização 2x ao dia.
### Edição oficial de catálogos
Teste de edição por ID em cargos e setores temporários: HTTP 201 nos dois, nomes conferidos e demais campos consultáveis preservados; exclusão temporária HTTP 204 e catálogo original conferido. A edição no Vórtice aceita somente o nome, com aprovação e justificativa de ADMIN da unidade configurada, revisão atual, deduplicação, auditoria e releitura. A criação usa UUID externo e validação do registro criado. A exclusão de cargos/setores reais permanece fora do painel para evitar efeitos em colaboradores. Habilitação separada: SOLIDES_GESTAO_CATALOG_WRITE_ENABLED=true. Nenhuma alteração nas flags de edição de colaboradores ou DP.
### Consultas de desenvolvimento e recursos nativos
QA oficial somente leitura: ocorrências HTTP 200 (0 registros), avaliações HTTP 200 (0 registros), Profiler HTTP 200 (31 perfis no total, 30 vinculados à unidade por ID), passaportes HTTP 200 (285 registros da empresa, sem mapeamento de unidade comprovado). Passaportes/currículos não são considerados banco de talentos integrado enquanto não houver escopo verificado. Apenas ADMIN da unidade consulta registros de desenvolvimento e pisos salariais; não são retornados documentos, e-mails nem salários individuais. O colaborador só consulta o próprio Profiler após verificar vínculo e titularidade ativos. Ocorrências e avaliações oficiais são somente leitura; não foram criados registros de teste trabalhistas.

Recursos nativos: pesquisas identificadas (nunca apresentadas como anônimas), sugestões, onboarding, treinamentos e PDI com atribuição, resposta/progresso e revisão da gerência. Dependem da migração aditiva 20261223073000_native_hr_workflows, que cria HrProgram, HrAssignment e HrSuggestion. A migração e a publicação deste lote exigem autorização separada; não foram aplicadas no ambiente de produção.