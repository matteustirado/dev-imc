# Gestão de Pessoas — marco de implementação local

## Entregue
- Prévia auditada: 48 subseções em desktop e 320 px; refinamentos responsivos e visuais.
- App real: painel Gestão de Pessoas reutiliza Equipes, Clientes, recrutamento e navegação compartilhada. Cadastros existentes não foram migrados nem recriados.
- Histórico de ocorrências de clientes: consulta restrita ao gerente destinatário da revisão, mesma unidade, filtro, busca, paginação.
- Meu RH: entrada no desktop, no chat mobile, e área pessoal em celulares de perfis Barman/Atendente. Terminais de clientes não recebem acesso.
- Perfil NONE: habilitação individual deliberada de credencial, sem ativar contas anteriores; lista fechada de caminhos HTTP e sala pessoal de Socket.IO.
- Comunicados da gerência: publicação com confirmação e identificador de envio reaproveitável, persistência em notificações, auditoria e público de colaboradores ativos com acesso na mesma unidade. Contatos RH são explicitamente configurados, não presumidos.
- Sólides: APIs Gestão/DP somente leitura, credenciais por ambiente de servidor, consultas limitadas e isolamento explícito de unidade.
- Vínculo Gestão: associação explícita por gerência, revalidação de unidade/ID ativo, proteção contra duplicidade, auditoria e feature flag desativada.

## Validação
- 206 testes automatizados das suítes API/Web aprovados; testes de Sólides finais: 16/16.
- Build Vite concluído (aviso de tamanho do bundle, sem falha de compilação).
- QA de navegação do App com adapter HTTP isolado: administrador, painel RH, Equipes, consulta sem configuração externa, publicação de comunicado estritamente fictício, Meu RH, contato RH configurado no mock, filtros de notificação 320 px, Barman/Atendente alternando celular/tablet.
- Prisma schema validate e diff de schema verificados, sem conexão ao banco. Migração aditiva apenas preparada.
- Nenhuma credencial real, dado de colaborador, marcação de ponto, envio de comunicado real, implantação ou aplicação de migração foi executada.
- Os diretórios temporários de QA foram removidos. A prévia visual não é o aplicativo publicado.

## Bloqueios de homologação real
- Configurar tokens oficiais **no servidor**, sem colocá-los no Git, campo de chat, frontend ou logs. Confirmar a unidade exata do empregador.
- Autorizar separadamente a migração de vínculos; validar banco de teste e fluxo de ativação individual de contas NONE (incluindo tentativa de acesso fora do perfil e revogação).
- Designar as contas reais de RH autorizadas a receber conversas.
- Testar conexão Gestão e DP com credenciais autorizadas em homologação, vínculo individual, isolamento por unidade e funcionário, falhas e rotação de token.
- DP: obter especificação oficial do vínculo empregado/unidade e da sessão para marcação ao vivo. Não usar endpoint de ponto atrasado como marcação regular. Até lá, ponto leva ao portal oficial; histórico, folha e documentos individuais não são simulados como reais.
- Validar escopos contratuais para operações de férias, afastamentos, documentos, folha, benefícios, saúde ocupacional, candidatos, avaliação e desenvolvimento. Implementar gravações somente quando o contrato da API e as permissões de funcionário/RH estiverem confirmados.
- Regras de escrita: idempotência, revisão, auditoria, revalidação de escopo e confirmação por perfil; nenhuma sincronização bidirecional automática sem definição da fonte de verdade.
- Publicar API e Web em etapa autorizada, com migração separada; preservar dados existentes, impressora e ajustes locais de outros módulos.

Detalhes técnicos da configuração e dos endpoints: [INTEGRACAO-SOLIDES.md](INTEGRACAO-SOLIDES.md).
