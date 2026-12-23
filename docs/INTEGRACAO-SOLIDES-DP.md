# Revisão da integração RH e DP

## Evidência de 23/12/2026

O acesso direto por Minha Sólides → Sólides DP funciona para a conta empresarial, inclusive Empregador → Integrações → Token Solides. Não confundir Gestão Integrada (painel comercial/consolidado) com o produto DP. Token disponível na origem; não foi copiado para o repositório, servidor ou chat, nem testado contra a API real nesta análise. Não houve alteração de produção.

A especificação pública de empregador abriu no navegador e retornou JSON pela URL oficial https://employer.tangerino.com.br/v2/api-docs. As especificações de ponto e relatório linkadas na documentação https://docs.tangerino.com.br/ retornaram HTTP 404 nos endereços atuais; os exemplos documentais continuam válidos como indicação, não como confirmação de contrato executável. Não usar endpoints privados da interface ou descobrir rotas por tentativa.

## Reavaliar fontes antes de alterar o Vórtice

| Grupo | Fonte preferencial | Ação |
| --- | --- | --- |
| Vínculo trabalhista, situação ativo/desligado, admissões, datas, filial | DP | Esclarecer divergências de RH; nenhuma conta operacional desativada automaticamente. |
| Nome, cargo, superior, departamento/local de trabalho | DP e RH; comparar antes | Usar DP como referência para jornada e hierarquia trabalhista. RH para perfis de talentos e nomenclaturas do RH. Departamento RH e local de trabalho DP não são necessariamente equivalentes. |
| Ponto, escala, banco de horas, ausências, ajustes, solicitações | DP | Leitura própria ou gerencial com escopo comprovado de filial; gravações por processos revisados, sem simular marcações. |
| Recrutamento, Profiler, avaliações, feedbacks | RH Gestão | Preservar integração de leitura, e não duplicar recursos já nativos. Carga de candidatos só com escopo confirmado. |
| Engajamento, sugestões, treinamentos internos e PDI | Vórtice e RH | Preservar fluxos Vórtice prontos; identificar sobreposição oficial antes de migrar dados. |
| Senhas, permissões de sistema, cargo operacional, chat, terminais | Vórtice | Fonte exclusiva. Cadastros externos nunca concedem privilégios nem removem contas/filas/caixa. |
| Folha de pagamento e benefícios | Produto Folha Digital/Benefícios, separado | Verificar contratação e API próprias; espelho de ponto não é holerite. |

A Sólides documenta sincronização nativa de chefias entre RH e DP; confirmar cobertura na conta. Não tratar duplicidades ou diferenças entre os dois produtos como confirmação de pessoa. Vincular por identificador oficial, verificar CPF em memória apenas para reconciliar e filtrar filial DP pelo CNPJ e ID interno; nomes semelhantes servem apenas como candidato à revisão. Nunca persistir CPF bruto na tabela de vínculo ou devolver em respostas. Cargos operacionais do Vórtice são independentes.

## Módulos já previstos, contratos oficiais encontrados

| Módulo | Método e rota documentados | Prontidão / observações |
| --- | --- | --- |
| Acesso | GET /test (employer) | Token Basic, verificar conexão real sem expor resposta pessoal. |
| Filial | GET /companies/cnpj?cnpj=..., GET /companies | Identificador explícito da filial obrigatório; validar CNPJ exato e unicidade. |
| Colaboradores | GET /employee/find-all, GET /employee/find | Retorno detalhado sem PIN, mas com CPF, documentos, email etc.; projetar somente campos necessários e nunca enviar a resposta bruta à Web. |
| Gestores | GET /manager/find-all, /manager/find | Comparar estrutura por ID, somente mesmo escopo. Nomeações e permissões não serão automatizadas. |
| Cargos, local, escalas | GET /job-role/find-all, /workplace/find-all, /work-schedule | Catálogos; disponíveis no código prévio. Escalas do colaborador: GET /employee-work-schedule/{id}, /v2/employee-work-schedule/{id}. Verificar qual ID a rota requer e datas. Horários em ms desde início do dia; considerar escalas cíclicas, feriados, pausas e jornadas atravessando meia-noite. |
| Escala livre / trocas | GET /employee-work-schedule/free-work-schedule/employee/find-by-filter e /find-by-filter | Consultas disponíveis; POST/PUT de atribuição e substituição exigem homologação e confirmação individual. |
| Banco de horas | POST /v2/balance/summary | Operação descrita como consulta; recebe employeeId e intervalo. Retorna minutos e saldos formatados. Confirmar que não escreve e testar escopo individual. |
| Fechamento de banco | POST /v2/balance/settlement-summary | Consulta de resumo indicada pelo Swagger; validar cobertura e não liquidar banco de horas. |
| Ajustes, folgas, férias, faltas, afastamentos | GET /adjustment/find-all; GET /v2/adjustments/employees/{employeeId}; GET /adjustment-reason/find-all | A origem distingue motivo, aprovação, período, anexos etc. Leitura de atestado/saúde: ocultar detalhes e anexos para perfis não autorizados. POST /adjustment/register e PUT existentes; não escrever antes de homologação, regras de aprovação e idempotência. Ajuste de férias não equivale a folha/rescisão. |
| Pontos históricos | GET / no serviço punch documentado | Filtros employeeId, startDate/endDate e lastUpdate. Swagger 404; validar host, formato, titularidade e filtros antes da leitura. |
| Ponto em atraso | POST /register/late/1.1 | É correção retroativa com justificativa, não ponto ao vivo. Não usar para contornar selfie/PIN ou registrar presença falsa. |
| Espelho de ponto | GET /time-sheet no serviço report | PDF oficial; Swagger 404. Validar filtro e titularidade; jamais enviar folha de terceiros ou documento de toda a empresa a colaborador. |
| Registro ao vivo | Ponto Web/SuperApp/Totem oficial | Não foi encontrada API pública de marcação ao vivo autenticada individualmente. Link externo oficial já existe no Meu RH; não guardar PIN/foto nem automatizar site. Solicitar contrato de integração ou fluxo oficial de retorno/SSO. |
| Admissão | GET /admission/ficha-cadastral e oferta oficial Integrador Externo | Verificar se GET retorna modelo de campos ou registro, não presumir ficha admissional completa. Integração dedicada pode requerer permissão e prazo de acesso. |
| Documentos/assinaturas | GET /assinatura-eletronica/whitelist e GED | Não significa API de listagem de documento/holerite. Verificar produto contratado, escopo e segurança documental. |
| Benefícios e folha | Produtos separados | API empregador não comprova leitura integral de benefícios, holerites ou cálculo folha; manter somente fluxos validados. |

## Recursos adicionais que merecem avaliação

- **Reembolsos e despesas**: /refunds e /refunds/types; possivelmente útil para transporte, compras pequenas e prestação de contas. PRO pode ser necessário; anexos, revisão e pagamento exigem autenticação, aprovação financeira e controle de duplicidade. Há rotas GET que aprovam/reprovam: não são consultas, não executar em QA.
- **Feriados por filial**: /holiday-calendar/ e operações de calendário; útil junto de escalas, feriados locais, planejamento da unidade. Não escrever sem conferir legislação e calendário oficial.
- **Centro de custo**: /cost-center/find-all, apoio ao relatório de custos; não é custo de folha real.
- **Pesquisa salarial oficial**: /v1/salary-analysis/analyze e /v1/salary-analysis/search-limit; candidato a preencher a seção já criada, depende de quota/plano e parâmetros. Não gastar créditos nem publicar salários individuais.
- **Saúde ocupacional**: rotas de ASO/resumo, integração e agendamento express; somente indicadores mínimos e perfil DP específico, caso autorizado. Nunca enviar informações de saúde a telas gerais. Alguns endpoints criam sessões/integrações e não devem ser chamados durante diagnóstico.
- **Regras de ponto e relógios/dispositivos**: /punch-rule e /electronic-watch documentados, mas manter configuração oficial na Sólides; Vórtice pode listar estado/identificadores mínimos, não alterar ou emular equipamento.
- **Elegibilidade de produtos**: GET /employer/products/eligibility; consultar apenas após confirmar chaves oficiais e cobrança, não inferir contratação a partir da presença de rota.
- **Clube de Vantagens**: funcionalidade do SuperApp; melhor manter no app oficial, não integrar cashback/Pix.
- **Relatórios financeiros e pagamentos**: Folha Digital possui exportação de títulos para ERP. Não copiar cálculos fiscais ou folha, nem efetuar pagamentos no Vórtice sem desenho e autorização próprios.

## Validação real em dois lados (somente leitura)

O diagnóstico `tools/security/audit-solides-sources.mjs` foi preparado para comparar os produtos sem exibir registros. Recebe `SOLIDES_DP_TOKEN`, `SOLIDES_GESTAO_TOKEN`, `SOLIDES_DP_COMPANY_CNPJ` e `SOLIDES_GESTAO_UNIT_NAME` exclusivamente no ambiente do processo. Usa GET /test, identificação exata da empresa e paginação limitada de colaboradores DP e RH; imprime apenas totais agregados, divergências de nome/cargo, preenchimento de chefia e escala, casos ambíguos e excluídos. Nunca grava ou vincula; situação ativa depende do campo explícito, não da ausência em página. Campos/conjuntos são distintos. Primeira comparação é diagnóstica, não autoriza sincronização automática.

1. Aprovar uso do token DP apenas no servidor, via entrada segura sem eco (sem chat/arquivo de configuração local). Não publicar ainda.
2. Executar diagnóstico com os tokens oficiais e CNPJ/ID da unidade; confirmar totais, mismatches e cobertura. Se dados forem incompletos, interromper sem substituir referência existente.
3. Apresentar candidatos divergentes separadamente ao RH autorizado, sem exposição ampla de dados; decidir fonte por campo e aprovar vínculos.
4. Implementar leitura de DP com autorização por papel, unidade e titularidade. Preparar migração aditiva de associação DP separada do ID RH, sem modificar a existente. Validar a migração separadamente antes de publicar.
5. Gerência vê jornada da filial, funcionário somente seu próprio registro ativo; acessos Vórtice permanecem intocados. Validação em duas contas e com dados descartáveis autorizados.
6. Escritas oficiais somente após confirmação do contrato, idempotência e testes isolados; nenhum apontamento real fictício.

## Referências oficiais

- https://docs.tangerino.com.br/
- https://employer.tangerino.com.br/swagger-ui.html
- https://employer.tangerino.com.br/v2/api-docs
- https://ajuda.solides.com.br/hc/pt-br/articles/48738791803661-Unifica%C3%A7%C3%A3o-de-Gestores-RH-e-DP
- https://ajuda.solides.com.br/hc/pt-br/articles/25327971456525-Como-bater-ponto-na-S%C3%B3lides
- https://ajuda.solides.com.br/hc/pt-br/articles/42668055441293-O-que-%C3%A9-o-Integrador-Externo-de-Terceiros
- https://ajuda.solides.com.br/hc/pt-br/articles/25327097890829-Como-habilitar-a-funcionalidade-de-reembolso
- https://ajuda.solides.com.br/hc/pt-br/articles/39625150361485-Como-configurar-e-gerar-a-integra%C3%A7%C3%A3o-de-t%C3%ADtulos-financeiros-na-Folha-Digital
## Validação real de 23/12/2026 — primeira leitura

O diagnóstico oficial executado no servidor autenticou o DP e confirmou o CNPJ
da unidade. O token não foi exibido nem gravado no primeiro teste:

- O total de colaboradores ativos difere entre as duas origens.
- Existem correspondências exatas por CPF e registros exclusivos de cada origem.
- A lista DP informa vínculos de escala e elegibilidade de ponto.
- Os campos esperados de cargo, local, admissão e gestor não foram preenchidos no
  primeiro mapeamento. Isso não comprova ausência desses dados na origem: validar
  a forma efetiva da resposta de lista e detalhe antes de alterar o cadastro.
- Nenhuma conta, vínculo, permissão, registro, ponto ou fonte de sincronização
  foi modificada.

Decisão: manter as duas integrações em paralelo, DP inicialmente somente leitura.
Não habilitar substituição de diretório, edição de ponto, escrita externa ou
desligamento automático. Os registros exclusivos de cada origem exigem reconciliação explícita; não inferir vínculo por nome.

O endpoint local GET /solides/dp/collaborators consulta o CNPJ antes de ler o
diretório, valida paginação íntegra e IDs únicos, retorna apenas os campos de
catálogo necessários, protege contra outra unidade e fica desligado por padrão.
A consulta de catálogos exige prova de empresa por registro ou escopo único do token confirmado pela lista de empresas.
A interface mostra o diretório DP na área Integrações sem substituir a Gestão.

Validação local: 82 testes focados aprovados e build Web concluído em 23/12.
A migração nativa de RH continua separada e requer autorização própria.
