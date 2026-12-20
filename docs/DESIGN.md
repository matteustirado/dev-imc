# Design e interface

O Vórtice usa Liquid Glass como identidade, não como obrigação para toda superfície. A interface deve continuar reconhecível entre os setores e confortável para quem trabalha nela durante todo o turno.

## Fonte de verdade

* [CSS global](../web/src/index.css): fonte de cores semânticas, tipografia Inter Tight, foco e superfícies. O CSS é importado uma vez pela aplicação; cada tela combina os estilos e implementa seu layout.
* Use os nomes semânticos para indicar a função da cor. Não introduza uma variação local de busca, botão ou aviso só para copiar um detalhe visual.
* Quando o mesmo padrão interativo aparecer em mais de um setor, reaproveite um componente compartilhado em vez de copiar seu JSX. A tela ainda é responsável pela ordem do conteúdo e por escolher entre tabela, cartões ou outra composição.

## Cabeçalhos, listas e filtros

1. Abra a seção com título e, se útil, uma frase curta de contexto. A ação principal de criação fica no topo e tem um verbo específico, como **Novo cupom**. No desktop, fica à direita; no celular, abaixo do título.
2. Cada lista tem título próprio; use uma contagem quando ela ajudar a distinguir o total do resultado filtrado. Busca e filtros ficam juntos. A busca precisa de rótulo acessível, além de um exemplo no placeholder. Não use só placeholders como rótulos.
3. Em espaço estreito, a busca ocupa a linha e os filtros podem ir para **Filtros (n)**, com as escolhas aplicadas visíveis e opção de limpar. Não mova a ação de criação para dentro dos filtros.
4. Mantenha a mesma hierarquia por linha: nome, detalhe, status e ações. Ações secundárias ou destrutivas não competem com a primária. Dê nome às ações que exibem apenas ícones.
5. Diferencie carregando, sem registros, sem resultados e erro. Em tabelas densas, restrinja a rolagem horizontal à tabela e preserve os rótulos; não use tabela fixa para esconder conteúdo no celular.

## Materiais e cores

| Camada | Onde usar |
| --- | --- |
| Vidro leve | Navegação e painéis de contexto. Preserve a tonalidade e a luz do papel de parede sem duplicar blur ou usar contornos luminosos fortes. |
| Vidro denso | Molduras de diálogos e, quando a legibilidade permitir, barras de busca e filtros. Mais opaco sobre fotos; translucidez não pode ser requisito para enxergar o conteúdo. |
| Superfície de trabalho | Contagem, campos, tabelas densas e conferência de valores. Use `.surface-work` no fluxo já migrado do Caixa. |

No Caixa, a ação principal usa azul `#2563EB`, com hover `#1D4ED8`. Retiradas e anexos não são avisos por si só. Âmbar fica para pendência ou atenção real e deve ter texto explicando o estado; use ícone e rótulo, não apenas cor. Use números tabulares para valores.

## Responsividade e revisão

* Valide por largura disponível, não pelo nome do dispositivo. Compare 360, 390, 768 e 1280 px e desktop com 125% de zoom. Teste temas claro e escuro, textos longos, notificações e teclado virtual. Terminais dedicados como Telão precisam de revisão no formato de saída real.
* Em diálogo operacional, use uma região principal de rolagem. Quando houver altura suficiente, deixe a ação crítica à mão; em alturas muito curtas, mova o rodapé para o fluxo para não bloquear os campos. Respeite a área segura do dispositivo.
* Preserve foco visível, ordem de Tab, Escape quando permitido, retorno de foco e alvos confortáveis para toque. Ações principais de operação devem ter pelo menos 48 px de altura.
* Antes de replicar um novo padrão, valide um setor em ambos os temas. Este lote aplica o padrão ao **Fechamento de Caixa**; os demais setores ainda precisam de migração e revisão individual.
