# Design e interface

O Vórtice usa Liquid Glass como identidade, não como obrigação para toda superfície. A interface deve continuar reconhecível entre os setores e confortável para quem trabalha nela durante todo o turno.

## Fonte de verdade

* [CSS global](../web/src/index.css): fonte de cores semânticas, tipografia Inter Tight, foco e superfícies. O CSS é importado uma vez pela aplicação; cada tela combina os estilos e implementa seu layout.
* Use os nomes semânticos para indicar a função da cor. Não introduza uma variação local de busca, botão ou aviso só para copiar um detalhe visual.
* Quando o mesmo padrão interativo aparecer em mais de um setor, reaproveite um componente compartilhado em vez de copiar seu JSX. A tela ainda é responsável pela ordem do conteúdo e por escolher entre tabela, cartões ou outra composição.

## Cabeçalhos, listas e filtros

1. Abra a seção com título e, se útil, uma frase curta de contexto. A ação principal de criação fica no topo e tem um verbo específico, como **Novo cupom**. No desktop, fica à direita; no celular, abaixo do título.
2. Cada lista tem título próprio; use uma contagem quando ela ajudar a distinguir o total do resultado filtrado. Busca e filtros ficam juntos: filtros sem contagem à esquerda e busca compacta à direita. A busca precisa de rótulo acessível, além de um exemplo no placeholder. Não use só placeholders como rótulos.
3. Em espaço estreito, a busca ocupa a linha e os filtros podem ir para **Filtros (n)**, com as escolhas aplicadas visíveis e opção de limpar. Não mova a ação de criação para dentro dos filtros.
4. Mantenha a mesma hierarquia por linha: nome, detalhe, status e ações. Ações secundárias ou destrutivas não competem com a primária. Dê nome às ações que exibem apenas ícones.
5. Diferencie carregando, sem registros, sem resultados e erro. Em tabelas densas, restrinja a rolagem horizontal à tabela e preserve os rótulos; não use tabela fixa para esconder conteúdo no celular.
6. Alinhe os cabeçalhos de lista à esquerda, na mesma posição em que começam os dados de cada coluna. Códigos longos ficam em uma linha com reticências, mas a busca e os detalhes devem manter o valor completo.

## Materiais e cores

| Camada | Onde usar |
| --- | --- |
| Vidro leve | Navegação e painéis de contexto. Preserve a tonalidade e a luz do papel de parede sem duplicar blur ou usar contornos luminosos fortes. |
| Vidro denso | Molduras de diálogos e, quando a legibilidade permitir, barras de busca e filtros. Mais opaco sobre fotos; translucidez não pode ser requisito para enxergar o conteúdo. |
| Superfície de trabalho | Contagem, campos, tabelas densas e conferência de valores. Use `.surface-work` no fluxo já migrado do Caixa. |

### Referência aprovada: Fechamento de Caixa

* **Claro:** vidro leitoso, neutro, sem véu azul. **Escuro:** superfícies pretas e carvão em camadas, sem degradê cinza-preto. O fundo deve aparecer desfocado, sem competir com o texto. Profundidade vem da diferença de opacidade, borda discreta e sombra, não de brilho forte.
* Reserve cor mais viva para identificar modalidades ou estados. A ação principal usa um azul sólido (no Caixa, `#22519B`, hover `#194285`), sem degradê. Âmbar indica pendência ou atenção real, sempre acompanhado de texto.
* Quando um cartão inteiro serve para digitar um valor, não desenhe outro campo dentro: o cartão é o alvo, com foco visível. Continue usando rótulos e controles acessíveis e não aplique esse padrão a todo formulário.
* Mantenha subtítulos que orientem a ação. Corte repetições, parênteses desnecessários e nomes já evidentes pelo contexto. Em resumos financeiros, dê respiro aos grupos, centralize os títulos entre linhas e alinhe a moeda e os centavos com números tabulares. O total fica em linha própria, à direita, abaixo de **Total**.
* No celular, uma tarefa operacional pode ocupar a tela sem cartão externo. Deixe resumos secundários recolhíveis no topo e ações curtas lado a lado quando couberem. No desktop, preserve as proporções e a densidade que já funcionam.
* Na operação, mantenha Comanda, Extrato da Conta e Resumo do Turno do mesmo tamanho por viewport, vazios ou preenchidos. Conteúdo extenso rola sem redimensionar o painel. Campos precisam manter o anel de foco inteiro.
* Reaplique os princípios, não a composição do Caixa. Cada setor decide sua hierarquia, layout e nível de transparência conforme a tarefa.

## Entrada em dupla ou grupo

* Um código inicia o grupo no Check-in. Preencha cada pessoa na mesma tela, com nome, pulseira e armário próprios. Avançar só guarda um rascunho; as comandas são registradas juntas ao confirmar a última pessoa.
* Mostre o cupom e a opção de remover em todas as etapas. Ao remover, descarte as demais pessoas e recupere o rascunho da primeira. Fechar o diálogo descarta o grupo inteiro, sem registrar entrada.

## Responsividade e revisão

* Check-in, Checkout, Retorno, Histórico de Movimentação, Vouchers, Achados e Perdidos e Cardápio PDV usam o mesmo tamanho externo de painel, definido no CSS global. No celular, ocupam a tela.
* Campos de texto multilinha mantêm a altura prevista no layout; textos longos rolam dentro do campo, sem redimensionar o painel.

* Valide por largura disponível, não pelo nome do dispositivo. Compare 360, 390, 768 e 1280 px e desktop com 125% de zoom. Teste temas claro e escuro, textos longos, notificações e teclado virtual. Terminais dedicados como Telão precisam de revisão no formato de saída real.
* Em diálogos, alinhe a confirmação à direita. Use ações em linha ou um botão flutuante no canto inferior direito, sem barra separada. Com botão flutuante, mantenha uma única área de rolagem e reserve no final a altura do botão mais a área segura e uma folga, para que o último campo possa passar inteiro acima dele.
* Preserve foco visível, ordem de Tab, Escape quando permitido, retorno de foco e alvos confortáveis para toque. Ações principais de operação devem ter pelo menos 48 px de altura.
* Antes de replicar um novo padrão, valide um setor em ambos os temas. A referência foi aplicada ao **Fechamento de Caixa**, **Check-in**, **Checkout** e **Retorno**; os demais setores precisam de revisão individual.
