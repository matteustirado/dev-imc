# Homologação da operação e do fechamento

O Console DEV não converte um turno comum em teste. O registro de provisionamento da unidade e a marca do turno são auditados pelo servidor. Não use o nome da unidade, o código do turno, observações ou valores zerados para identificar testes.

## Preparar ambiente

- Usar uma unidade criada exclusivamente para homologação, com duas contas de teste vinculadas a ela (DEV e operador). Não reaproveitar a unidade oficial, seu estoque, armários, integrações, impressora, usuários, vouchers ou clientes.
- A operação de provisionamento, separada da publicação de código, cria a unidade QA e o evento de auditoria DEV_QA_UNIT_PROVISIONED_V1 com unitId e entityId iguais ao ID dessa nova unidade, entityType Unit. Não existe botão nem API para marcar uma unidade existente.
- Preparar catálogo e armário fictícios. Para o teste sem equipamento, deixar NFC desativado somente na unidade QA, sem mudar a configuração da unidade oficial. Não enviar cobrança, nota fiscal ou impressão externa.
- Aberturas posteriores na unidade QA recebem marca DEV_QA_SHIFT_OPENED_V1 na mesma transação. A marca guarda o instante de abertura para não confundir códigos eventualmente reutilizados. A unidade oficial não muda de comportamento.
- O backend marca as novas comandas desses turnos como teste e usa código fora da sequência oficial. No fechamento QA só entram checkouts integralmente de teste; o fechamento comum mantém a exclusão dessas transações de teste.

## Provisionamento autorizado

O script de administração api/src/scripts/provisionQaUnit.js deve ser executado somente depois de aprovar o provisionamento e verificar a base de destino. Ele exige PROVISION_VORTICE_QA_ONLY=YES, QA_DEV_PASSWORD e QA_OPERATOR_PASSWORD. Informe as senhas fora do chat. O script só cria registros novos, inclui dados fictícios mínimos, não reutiliza contas e não executa migração. O acesso SSH restrito de deploy não executa esta etapa.

## Roteiro

1. Login das duas contas em sessões separadas. Verificar papéis e unidade, persistência após recarregar e isolamento do turno por operador.
2. No DEV, abrir turno com fundo fictício, fazer check-in avulso, lançar um item fictício e passar por checkout e retorno. Conferir histórico, comandas, pagamentos e saldo em cada transição.
3. No checkout e no fechamento, usar valores simulados; comparar recebido, troco, retiradas, esperado por meio, contado e divergência. Validar logout do operador que fechou e que a outra conta continua conectada.
4. Deixar a segunda sessão na tela compartilhada antes de cada disparo. Cronometrar do clique confirmado à primeira mudança visível nela, sem recarregar. Repetir três vezes por etapa; registrar todos os tempos, inclusive travas. Limite: 2 s por tentativa. Ping DEV mede apenas chegada do evento, não a atualização do dado.
5. Limpar as comandas no Console DEV. Conferir a exclusão pelo código completo, confirmar código e motivo. A rotina revalida origem e vínculos dentro da transação, exclui só movimentos, conciliações e turno correspondentes e preserva a auditoria. Não reabre caixa.
