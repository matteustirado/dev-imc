const step = (title, text, zone, location) => ({ title, text, zone, location });

const tutorials = {
  operacional: { label: 'Operacional', steps: [
    step('Abra o turno', 'Antes de atender, abra seu caixa e confira o valor inicial. Nunca use o turno de outra pessoa.', 'op-fechamento', 'Painel operacional › Abrir caixa'),
    step('Lotação, tarifa e armários', 'Confira o preço vigente, a ocupação real e as vagas de armário. As previsões são identificadas separadamente.', 'op-overview', 'Painel operacional › Indicadores e armários'),
    step('Check-in', 'Selecione o cliente, leia a pulseira NFC, confira a tarifa, os benefícios e o armário antes de confirmar a entrada.', 'op-checkin', 'Check-in'),
    step('Lançar consumo', 'Identifique a comanda, selecione o produto e confirme a quantidade. Confira a comanda antes de lançar.', 'op-launch_consumption', 'Consumo'),
    step('Checkout', 'Confira os lançamentos, os descontos e o pagamento. Registre a saída e a devolução do armário conforme a tela.', 'op-checkout', 'Checkout'),
    step('Retorno', 'Localize a comanda anterior e confira as condições de retorno antes de autorizar uma nova entrada.', 'op-retorno', 'Retorno'),
    step('Sangria, NF e fechamento', 'Registre as retiradas e notas fiscais do turno, confira o saldo por meio de pagamento e finalize somente após a conferência.', 'op-fechamento', 'Caixa › Sangrias, NF e fechamento'),
    step('Tela do cliente', 'O botão PDV abre a tela de atendimento no segundo monitor, quando disponível. A operação continua no principal.', 'op-pdv', 'Abrir PDV'),
    step('Comunicação e movimentações', 'Consulte entradas e saídas no histórico. Use o chat e os avisos para a equipe, e o suporte para reportar problemas.', 'op-history', 'Histórico, chat e suporte')
  ] },
  admin: { label: 'Administração', steps: [
    step('Visão da unidade', 'Os cards apresentam a situação da operação. Consulte o preço, as comandas, retornos e o turno antes de intervir.', 'admin-operations', 'Painel administrativo'),
    step('Armários e recursos', 'Confira disponibilidade, ocupação e condições dos armários. Não libere um recurso que ainda esteja atribuído.', 'module-armarios', 'Armários'),
    step('Cardápio, vouchers e achados', 'Localize produtos e benefícios, acompanhe os vouchers e registre ou devolva itens de Achados e Perdidos.', 'admin-modules', 'Carrossel › Cardápio, Vouchers e Achados e Perdidos'),
    step('Solicitações de bloqueio', 'Em Checkout e Retorno, registre o motivo e os detalhes de um bloqueio quando seu perfil permitir. A equipe responsável recebe a solicitação.', 'admin-checkout', 'Checkout e Retorno'),
    step('Aprovações e ocorrências', 'Acompanhe as notificações e solicitações que cabem à supervisão. Encaminhe decisões restritas à gerência e registre ocorrências corretamente.', 'shell-notifications', 'Notificações'),
    step('Comunicação e suporte', 'Use o chat interno para alinhar a equipe e o suporte para registrar falhas, mantendo as informações dos clientes protegidas.', 'shell-communication', 'Chat, Meu RH e suporte')
  ], management: [
    step('Visão e modos da unidade', 'A Administração reúne a operação; o seletor de modos abre Gestão de Pessoas, Compras, Marketing e os demais painéis autorizados.', 'shell-mode', 'Seletor de modos'),
    step('Caixa e operação', 'Confira entradas, saídas, turnos, sangrias e pagamentos. Acompanhe os valores antes de aprovar ou encerrar operações.', 'admin-fechamento', 'Caixa'),
    step('Decisões e solicitações', 'Analise as notificações de bloqueio e outras aprovações. Confira a ocorrência e o motivo antes de confirmar qualquer decisão.', 'shell-notifications', 'Notificações'),
    step('Recursos e benefícios', 'Gerencie armários, cardápio, vouchers e Achados e Perdidos pelos módulos do carrossel.', 'admin-modules', 'Carrossel de módulos'),
    step('Relatórios', 'Navegue pelos oito grupos de relatórios. Selecione o período, extraia os dados e exporte CSV ou PDF. Verifique fonte e cobertura.', 'module-relatorios', 'Relatórios'),
    step('Configurações do sistema', 'Em Sistema, configure tarifas, preços públicos, regras financeiras, terminais e DJ. Revise antes de salvar.', 'module-sistemas', 'Sistemas'),
    step('Pessoas e acessos', 'No modo Gestão de Pessoas, consulte o diretório e ajuste acessos administrativos conforme a responsabilidade de cada colaborador.', 'shell-mode', 'Modo Gestão de Pessoas')
  ] },
  marketing: { label: 'Marketing', steps: [
    step('Painel de marketing', 'Os cards organizam o conteúdo público e os contatos. Confira rascunhos, campanhas e o que já está publicado.', 'marketing-overview', 'Visão geral'),
    step('Site e identidade', 'Controle o hero, a apresentação e a exibição de lotação ou música. Confira a atualização pública após salvar.', 'marketing-site', 'Site & Identidade'),
    step('Redes, localização e privacidade', 'Revise links, endereço e textos legais nas abas correspondentes. Use informações confirmadas da unidade.', 'marketing-site', 'Site & Identidade › Redes, Localização e Privacidade'),
    step('Ambientes e drinks', 'Cadastre fotos e descrições dos espaços, zonas e drinks. Verifique a ordem e a visualização no site.', 'marketing-spaces', 'Espaços & Drinks'),
    step('Programação e convites', 'Na seção Programação, organize as atrações por dia da semana, fotos e informações dos eventos. Confira a opção de convite.', 'marketing-spaces', 'Espaços & Drinks › Programação'),
    step('Blog e cupons', 'Crie publicações e revise rascunhos antes de publicá-los. Cupons têm regras próprias de vigência e resgate.', 'marketing-posts', 'Novidades & Blog / Cupons do Site'),
    step('Contatos e revisão', 'Acompanhe as mensagens recebidas, responda pelos meios previstos e confira os itens publicados antes de divulgar.', 'marketing-contacts', 'Contato Geral')
  ] },
  compras: { label: 'Compras e Estoque', steps: [
    step('Resumo e ações imediatas', 'Use o painel para identificar pedidos em aberto, urgências, validade e necessidades de reposição.', 'compras-overview', 'Resumo do setor'),
    step('Itens, unidades e fornecedores', 'Cadastre itens com unidade correta, embalagem e fornecedor. Confirme duplicidades e custos antes de vincular produtos.', 'compras-stock', 'Estoque › Cadastro'),
    step('Cotações', 'Compare ofertas e condições por fornecedor, sem confundir preço da embalagem com preço por unidade-base.', 'compras-quotes', 'Cotações & Fornecedores'),
    step('Pedidos e aprovações', 'Prepare pedidos, confira itens, valores e fornecedor. Envie para aprovação quando exigida pelo seu perfil.', 'compras-orders', 'Pedidos'),
    step('NF e recebimentos', 'Registre o recebimento real e associe a nota fiscal. Confira quantidades, lotes e divergências antes de confirmar.', 'compras-orders', 'Pedidos › Recebimentos e NF'),
    step('Estoque e validade', 'Acompanhe saldo, lotes, alertas, perdas e ajustes. Use etiquetas quando a impressora estiver disponível.', 'compras-stock', 'Estoque & Validade'),
    step('Fichas técnicas e produção', 'Revise insumos, unidades, rendimentos e pré-batches. Registre a produção real, sem alterar o histórico de versões.', 'compras-recipes', 'Fichas & Produção'),
    step('CMV, custos e relatórios', 'Confira custos e cobertura das informações antes de definir preços ou interpretar margem. Use relatórios para análise e exportação.', 'compras-finance', 'Resumo financeiro › CMV e Relatórios')
  ] },
  pessoas: { label: 'Gestão de Pessoas', steps: [
    step('Equipes e cargos', 'Consulte o diretório de colaboradores, cargos e setores. O cadastro oficial pode vir da Sólides; mantenha os vínculos identificados.', 'people-team', 'Equipes'),
    step('Acessos e vínculos', 'Vincule a conta Vórtice à pessoa correta e revise as permissões. Contas avulsas de sistema ou marketing seguem regras próprias.', 'people-team', 'Equipes › Acessos e vínculos'),
    step('Jornada, escalas e ponto', 'Consulte as rotinas de jornada e escala pela integração disponível. O histórico e as batidas reais dependem dos registros oficiais.', 'people-journey', 'Jornada'),
    step('Banco de horas e ajustes', 'Consulte os saldos, históricos e solicitações de ajuste disponíveis. Não interprete ausência de registros como ausência de jornada.', 'people-journey', 'Jornada › Banco de horas e ajustes'),
    step('Departamento Pessoal', 'Acompanhe solicitações, férias, afastamentos e documentos conforme a integração e sua permissão. As funções ainda não validadas são identificadas na tela.', 'people-department', 'Departamento pessoal'),
    step('Recrutamento e admissão', 'Consulte os registros disponíveis e acompanhe processos. A extração de todas as admissões pendentes depende da Sólides.', 'people-recruitment', 'Recrutamento'),
    step('Desenvolvimento e engajamento', 'Acompanhe treinamentos, programas e comunicações quando disponíveis; os indicadores de status mostram o que está em implantação.', 'people-lower', 'Desenvolvimento e Engajamento'),
    step('Clientes, bloqueios e ocorrências', 'Consulte os clientes cadastrados e bloqueados. Revise ocorrências somente com a autorização correspondente.', 'module-clients', 'Clientes'),
    step('Relatórios e integrações', 'Verifique o status da sincronização RH/DP e suas pendências. Use os relatórios disponíveis sem confundir dados locais com registros oficiais.', 'people-lower', 'Relatórios e Integrações')
  ] },
  bar_soft: { label: 'Atendente', steps: [
    step('Fila de atendimento', 'Esta área mostra os pedidos prontos para entrega. Se estiver vazia, aguarde os novos pedidos.', 'bar-queue', 'Fila de pedidos'),
    step('Confira cada pedido', 'Verifique o produto, quantidade, cliente e armário no cartão antes de sair para a entrega.', 'bar-item', 'Cartão do pedido'),
    step('Tempo e prioridade', 'Acompanhe o tempo de espera apresentado em cada cartão e siga a ordem e os alertas da fila.', 'bar-item', 'Cartão do pedido › Tempo'),
    step('Confirme após entregar', 'Dê dois toques no cartão somente depois da entrega real. A ação registra a baixa na fila; nunca confirme por antecipação.', 'bar-item', 'Cartão do pedido'),
    step('Atualizar e pedir ajuda', 'Use Atualizar fila no topo se precisar conferir os pedidos.', 'bar-controls', 'Topo > Atualizar fila'),
    step('Comunicação no rodapé', 'Use Chat, Meu RH e suporte nos controles inferiores do tablet.', 'bar-footer', 'Rodapé do tablet')
  ] },
  bar_prep: { label: 'Barman', steps: [
    step('Fila de preparo', 'Esta área apresenta os pedidos que precisam ser preparados. A fila vazia indica que não há pedidos disponíveis.', 'bar-queue', 'Fila de pedidos'),
    step('Confira quantidade e observações', 'Leia o nome, a quantidade e as observações do pedido; consulte a receita e os alergênicos quando disponíveis.', 'bar-item', 'Cartão do pedido'),
    step('Um toque: receita', 'Um toque no cartão abre a receita do produto, quando cadastrada. Siga a ficha técnica e confira o preparo.', 'bar-item', 'Cartão do pedido › Receita'),
    step('Dois toques: entrega', 'Dê dois toques apenas quando o pedido for efetivamente entregue conforme o fluxo da unidade. Isso altera o estado da fila.', 'bar-item', 'Cartão do pedido'),
    step('Atualização, chat e suporte', 'Atualize a fila pelo botão do topo se precisar conferir os pedidos.', 'bar-controls', 'Topo > Atualizar fila'),
    step('Comunicação no rodapé', 'Use Chat, Meu RH e suporte nos controles inferiores do tablet.', 'bar-footer', 'Rodapé do tablet')
  ] },
  staff_home: { label: 'Meu RH', steps: [
    step('Seu perfil', 'Em Configurações, confira o cadastro e atualize os dados permitidos. O cadastro oficial do DP permanece separado dos dados de perfil.', 'shell-profile', 'Configurações › Perfil'),
    step('Meu ponto', 'Consulte os registros e o banco de horas que estiverem disponíveis. A marcação oficial de ponto continua sujeita à integração validada com a Sólides.', 'rh-ponto', 'Meu RH › Meu ponto'),
    step('Minha escala', 'Consulte a semana, folgas e trocas. A disponibilidade depende do seu vínculo com o Departamento Pessoal.', 'rh-escala', 'Meu RH › Minha escala'),
    step('Solicitações e documentos', 'Acesse solicitações, documentos e desenvolvimento. As ferramentas ainda não integradas mostram o status e, quando disponível, o caminho oficial.', 'rh-solicitacoes', 'Meu RH › Solicitações, Documentos e Desenvolvimento'),
    step('Fale com o RH', 'Use o chat interno para falar com o RH e leia os comunicados nas notificações. Não compartilhe senhas ou PIN com outras pessoas.', 'shell-communication', 'Chat e notificações')
  ] },
  dj: { label: 'Modo DJ', steps: [
    step('Controle ao vivo', 'Confira o que está tocando, o estado do telão e a fila antes de alterar a reprodução.', 'dj-live', 'Controle ao vivo'),
    step('Acervo', 'Use a busca para localizar faixas. Revise início e fim, ganho e indicações de cortes antes de salvar.', 'dj-overview', 'Acervo'),
    step('Playlists e programação', 'Organize as playlists por uso e programação. Confira quais faixas estão disponíveis e a programação do dia.', 'dj-overview', 'Playlists'),
    step('Fila e intervenções', 'Acompanhe os pedidos e históricos. Interrompa ou altere a reprodução apenas quando for necessário.', 'dj-live', 'Fila e intervenção')
  ] },
  dev: { label: 'Desenvolvedor', steps: [
    step('Infraestrutura', 'Acompanhe API, banco, rede, armazenamento e versões. Uma métrica não monitorada não significa que o serviço está saudável.', 'dev-infra', 'Infraestrutura'),
    step('Dispositivos', 'Consulte terminais, Connect, leitores NFC, impressoras e telão. Os testes físicos dependem do equipamento conectado.', 'dev-devices', 'Dispositivos'),
    step('Testes e manutenção', 'Use as ferramentas de teste e correção somente após conferir o escopo. Trabalhe com registros identificados como testes e revise os efeitos.', 'dev-maintenance', 'Testes e manutenção'),
    step('Monitoramento e segurança', 'Consulte telemetria, erros e auditoria. Ações sensíveis exigem as confirmações previstas; não altere dados reais para testar.', 'dev-monitoring', 'Monitoramento, Segurança e integrações')
  ] }
};
export const TUTORIALS = Object.freeze(tutorials);
export function getTutorialContent(key, role) {
  const item = TUTORIALS[key];
  if (!item) return null;
  return { label: item.label, steps: key === 'admin' && ['ADMIN','DEVELOPER'].includes(role) ? item.management : item.steps };
}
