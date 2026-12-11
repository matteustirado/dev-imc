# Operação e homologação

[Voltar ao índice](README.md)

Use um ambiente de teste e contas por função. O seed cria a unidade e uma conta de desenvolvedor. Prepare preços, armários, produtos e operadores na interface antes de testar o fluxo completo. [Instalação local](DESENVOLVIMENTO.md)

## Modos por perfil

| Perfil | Modos liberados pela interface |
| --- | --- |
| Recepção (`RECEPTION`) | Operacional e PDV/tela do cliente |
| Atendimento (`ATTENDANT`) | Fila de atendimento do bar |
| Barman (`BARMAN`) | Fila de preparo do bar |
| Supervisão e administração (`SUPERVISOR`, `ADMIN`) | Administração, operacional, consumo, PDV, autoatendimento e filas de bar |
| Desenvolvimento (`DEVELOPER`) | Modos de administração e área de desenvolvimento |

A API define permissões por operação. A disponibilidade de uma tela depende do perfil da sessão, e a disponibilidade de cada ação depende da rota correspondente. [Perfis e modos](https://github.com/matteustirado/dev-imc/blob/47caacba53645501314465cfb685cf6c9ddb4989/web/src/App.jsx) · [Rotas e permissões](API.md)

## Preparar a unidade

1. Em **Sistemas**, revise identidade, regras de preço e dados usados nos recibos.
2. Cadastre a equipe de teste com os perfis necessários. Use contas de recepção e do bar para verificar o que cada função consegue fazer.
3. Configure níveis e posições dos armários. Separe uma pulseira de teste e confirme a leitura ou consulta pelo identificador na recepção.
4. Cadastre produtos de consumo e configure a disponibilidade, a estação de atendimento e os componentes de estoque quando aplicável. Prepare um voucher de teste se o cenário incluir promoção.
5. Se o piloto usar impressão, selecione a largura do papel e imprima a página de teste. O aplicativo usa o diálogo de impressão do navegador. Se houver uma tela voltada ao cliente, abra o modo correspondente em outra aba da mesma origem e do mesmo perfil do navegador.

## Validar a jornada

| Etapa | Resultado esperado |
| --- | --- |
| Abrir o turno de teste | O caixa mostra o turno do operador como aberto. |
| Preparar e confirmar o check-in | O preço apresentado segue a regra configurada. A comanda fica ativa e a pulseira e o armário selecionados refletem a alocação. |
| Lançar um pedido | A comanda inclui os itens lançados. Os itens enviados ao bar aparecem na fila da estação correspondente. |
| Entregar os itens pelo bar | A fila atualiza o estado após a confirmação. |
| Consultar e liquidar a comanda | O operador confere entradas, itens e valores. O checkout registra os pagamentos selecionados, atualiza a comanda e disponibiliza o comprovante. |
| Testar retorno com uma comanda elegível | A recepção encontra o registro anterior e a reabertura aparece na operação. |
| Encerrar o caixa | Revise as movimentações, informe a conferência e confirme o fechamento. Compare os valores com o relatório gerado por um perfil autorizado. |

Teste a recuperação da conexão entre dois terminais e confirme que a segunda tela reflete a alteração. Em um cenário de acesso, confira se um perfil sem permissão recebe a resposta prevista. Ao registrar evidências, inclua revisão, ambiente, perfil, cenário, resultado e pendências. Use dados fictícios.

## Diagnóstico de balcão

- **Sessão encerrada.** Entre novamente e confirme o perfil e a unidade antes de retomar o fluxo.
- **Falha de NFC.** Em um aparelho compatível, confira se o navegador disponibiliza Web NFC e se a página tem permissão de leitura. O leitor externo precisa enviar o identificador como teclado e finalizar com Enter. Nas telas com entrada manual, use o identificador da pulseira de teste.
- **Tela do cliente sem atualização.** Confira se ambas as abas estão na mesma origem, no mesmo perfil do navegador e no modo esperado.
- **Fila sem atualização.** Verifique o estado da conexão e se o produto foi configurado para a estação que está aberta.
- **Total divergente no checkout.** Confira regra de entrada, voucher e itens na comanda. Para encaminhar ao suporte, registre o cenário e o momento da operação.
