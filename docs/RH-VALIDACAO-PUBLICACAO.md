# RH — validação e publicação

## Situação antes da publicação

Produção confirmada no commit b118575: diretório oficial, vínculos, sincronização 12h e catálogos (criação/edição auditadas). Nenhuma alteração remota neste lote.

Próxima publicação: integração de leitura de ocorrências, feedbacks, avaliações e Profiler (incluindo Meu RH próprio); pisos por cargo; pesquisas, sugestões, onboarding, treinamentos e PDI nativos; histórico de auditoria paginado, incluindo sincronizações futuras. A aba Profiler de recrutamento reutiliza a consulta oficial. Os registros nativos não são apresentados como gravações na Sólides.

## Validações já executadas localmente

- Suíte focada: 87 testes de contratos HTTP, permissões, dados, isolamento, catálogos, vínculos, sincronização, auditoria, registros oficiais, escrita protegida, portal limitado, comunicados, fluxos nativos, estados de disponibilidade, equipe e bloqueios de clientes.
- Build Web Vite concluído. Aviso preexistente de tamanho de bundle.
- Migração aditiva 20261223073000_native_hr_workflows: 3 novas tabelas, nenhuma remoção ou alteração das existentes.
- Nenhum Docker local, credencial real, registro de trabalhador ou publicação usados neste lote.

## O que ainda precisa de validação real

| Função | Evidência conhecida | Próximo teste |
| --- | --- | --- |
| Acessos, freelancers, candidatos e clientes | Módulos existentes; regressão de vínculos, permissões, busca e bloqueios executada | Conferir a abertura no novo painel sem modificar perfis, permissões ou clientes. |
| Cadastro | 32 vinculados; leitura confirmada; dois PUT retornaram 422 sem modificar registro | Obter contrato oficial de escrita, campo obrigatório, preservação e controle de concorrência. Não repetir testes em ficha real. |
| Catálogos | Criação/edição/exclusão de catálogos QA verificada; produção saudável | Consultar catálogos pelo painel, conferir auditoria. Nenhuma nova publicação externa necessária. |
| Organograma | 0 vínculos de chefia confirmados na origem | Conferir preenchimento real dos gestores na Sólides; não inventar hierarquia. |
| Rotatividade | Histórico disponível calcula 1 dos 12 meses | Conferir histórico oficial e cobertura; não inventar índice para meses ausentes. |
| Aniversários e desligamentos | 32 aniversários disponíveis; 0 desligamentos na unidade | Conferir filtros, lista vazia legítima e ausência de data; não gerar desligamento de teste. |
| Feedbacks/ocorrências/avaliações | GET oficial 200, retorno vazio | Conferir leitura real no painel; escrita não liberada. POST de ocorrência documentado não comprova idempotência nem autoriza registro disciplinar fictício. |
| Profiler | 30 perfis da unidade confirmados; 31 retornados pela origem | Gerente vê somente unidade; colaborador vê exclusivamente próprio perfil ativo; vínculo ausente retorna erro explícito. |
| Pisos salariais | Catálogo oficial consultável | Conferir busca e valor cadastral versus ausência; não confundir com salário individual. |
| Pesquisas, sugestões, onboarding, treinamentos, PDI | Fluxos internos testados com dados sintéticos | Depois da migração: gerência cria programa identificado destinado somente a perfil QA autorizado, colaborador conclui, gerência revisa; sem duplicar ou alterar dados de colaboradores reais. |
| Auditoria | Novo histórico com projeção mínima e testes de escopo | Conferir eventos já existentes e próxima sincronização real (sem alterar frequência de 12h); não reconstruir logs antigos inexistentes. |

Pré-requisitos externos bloqueados: DP (ponto, espelho, escalas, férias, afastamentos, folha, documentos), escrita cadastral, escrita de avaliações/ocorrências, currículos sem escopo de unidade provado, vagas e benefícios oficiais. Manter indicadores verdadeiros; nenhuma credencial/PIN no navegador ou no log. Não alterar flags de escrita de perfil, DP ou webhook.

## Ordem de publicação (somente após aprovação separada)

1. Confirmar SHA e diff exatos, somente arquivos RH; preservar alterações não relacionadas e prévias.
2. Confirmar backup recente recuperável no servidor (procedimento existente de backup criptografado, tools/security/backup-prod.sh, com destinatário GPG configurado). Não enviar credenciais ao chat.
3. Com aprovação expressa de push/publicação e da migração aditiva acima, enviar main e usar a chave administrativa em sessão interativa.
4. Executar tools/security/deploy-rh.sh no servidor com o SHA aprovado e o nome exato da migração. O script bloqueia SHA divergente, migrações desconhecidas ou não autorizadas; compila os serviços, aplica Prisma, sobe API/Web e testa saúde, leitura oficial, tabelas, auditoria e endpoints sem sessão. Não altera .env.prod.
5. Conferir navegador com contas reais autorizadas de DEV, Gerência e funcionário separado; validar 320, 390, 768 e desktop, temas, busca/filtros, navegação e estados vazios/erro. Nunca registrar ponto, férias, demissão, comentário disciplinar ou salário fictício.
6. Caso haja falha, interromper, guardar somente diagnóstico sanitizado e verificar estado da migração antes de repetir. Não usar migrate reset e não remover tabelas; reversão de imagem/código mantendo esquema aditivo requer confirmação própria.

Referência oficial: https://gestaoapidocs.solides.com.br/ e https://docs.tangerino.com.br/.