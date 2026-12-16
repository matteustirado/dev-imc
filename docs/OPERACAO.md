# Operação e homologação

[Voltar ao índice](../README.md)

Use um ambiente de teste e contas por perfil. O seed cria a unidade e a conta `DEVELOPER`. Prepare preços, armários, produtos, vouchers e equipe antes de percorrer a homologação completa. [Instalação local](DESENVOLVIMENTO.md)

## Níveis de acesso e modos por perfil (RBAC 0–7)

| Nível | Perfil / Cargo | Modos e áreas liberadas |
| --- | --- | --- |
| **0** | Cliente (`CLIENT`) | Portal externo `ipanema-rio` (conta própria, avatar 1:1, carteira de cupons nominais e benefícios automáticos). Sem acesso ao Vórtice. |
| **1–2** | Consumo (`CONSUMPTION`, `ATTENDANT`, `BARMAN`) | Roteado automaticamente pelo cargo: **Atendente** entra no tablet `bar_soft` e **Barman** no tablet `bar_prep`, sem exigir abertura de caixa. Ambos possuem ícone de **Configurações** para editar perfil, senha, tema Dia/Noite e plano de fundo. **Chefe de Bar** equivale à Supervisão. |
| **3** | Recepção (`RECEPTION`) | Operacional e PDV (tela do cliente). Não acessa gestão de Clientes, Recrutamento, Relatórios, Sistemas ou Marketing. |
| **4** | Supervisão (`SUPERVISOR` e `Chefe de Bar`) | Administração, Operacional, Consumo, PDV, Autoatendimento, filas de bar, **Clientes** e **Equipe → Recrutamento**. |
| **5** | Marketing (`MARKETING`) | Acesso exclusivo ao **Modo Marketing** (Site & Identidade, Espaços & Drinks, Novidades & Blog, Cupons do Site e Contato Geral). |
| **6** | Administração / Gerência (`ADMIN`) | Todos os módulos operacionais e administrativos, incluindo Clientes, Recrutamento, Relatórios e Sistemas. Sem acesso ao Modo Marketing e Console DEV. |
| **7** | Desenvolvimento (`DEVELOPER`) | Acesso total a todos os modos, incluindo **Marketing** e **Suporte DEV**, sem obrigatoriedade de abertura de caixa. |

## Preparar a unidade

1. Em **Sistemas**, revise identidade, tabela de preços, janelas de horário e feriados (refletidos no `ipanema-rio`).
2. Em **Equipe**, cadastre contas de teste por nível (`CONSUMPTION`, `RECEPTION`, `SUPERVISOR`, `MARKETING`, `ADMIN`).
3. Configure níveis e posições dos armários e separe uma pulseira NFC de teste.
4. Cadastre produtos de consumo com estação (`SOFT` / `PREP`), ingredientes e alerta de alergia.
5. Em **Vouchers**, crie campanhas manuais, campanhas publicadas no site e regras automáticas de cliente (*Aniversariante*, *Faixa Etária* e *Período de Cadastro*) preenchendo o campo de descrição.
6. Em **Marketing → Espaços & Drinks**, vincule os drinks da carta do site aos produtos correspondentes do Cardápio.

## Validar a jornada operacional

| Etapa | Resultado esperado |
| --- | --- |
| Abrir turno e preparar check-in | Tarifa calculada conforme regra de horário/feriado; comanda vincula pulseira e armário. |
| Check-in por `@username` com voucher automático | Ao localizar cliente elegível (aniversariante, faixa etária, período de cadastro ou cupom nominal do dia), o sistema aplica automaticamente o maior benefício (VIP primeiro) e permite alternar entre os elegíveis. |
| Balão expansível de voucher na comanda | Qualquer voucher aplicado exibe o botão **Detalhes / Recuar** mostrando a descrição e o critério do benefício. |
| Barman e Atendente (`bar_prep` / `bar_soft`) | Fundo segue o papel de parede personalizado do operador; o botão de engrenagem abre `SettingsModal` para alterar dados, senha e wallpaper. |
| Lançar, entregar e liquidar comanda | Pedidos atualizam a fila em tempo real; checkout devolve armário/pulseira e gera comprovante. |

## Validar portal `ipanema-rio`, Login Unificado, Drinks e Marketing

| Fluxo | Resultado esperado |
| --- | --- |
| **Unicidade global de `@username`** | Tentar cadastrar no site um `@username` usado no Vórtice (ou criar/editar na Equipe ou em Clientes um `@username` já existente no outro banco) retorna erro de conflito (`409`). |
| **Login unificado (Vórtice → Site)** | Um colaborador ativo do Vórtice faz login no `ipanema-rio` usando o mesmo `@username` (ou e-mail) e senha; o sistema cria/sincroniza seu perfil de cliente automaticamente. Alterar a senha em qualquer um dos dois sistemas atualiza o outro. |
| **Benefícios automáticos em Meus Cupons** | Benefícios elegíveis do cliente logado aparecem na seção *Benefícios automáticos do seu perfil* com status **Ativo hoje** ou dias válidos e regras expansíveis. |
| **Drinks clicáveis + Cardápio** | Clicar em um drink no `ipanema-rio` abre o modal completo com foto, notas, lista de ingredientes e alerta de alergia puxados do Cardápio do Vórtice (sem preço). |
| **Blog, Contato e Recrutamento** | Publicações aparecem no site; mensagens de contato aparecem em tempo real no Marketing; currículos PDF validados aparecem em `Equipe → Recrutamento`. |

## Diagnóstico rápido

* **Barman/Atendente sem fundo personalizado:** confirme que o build de produção de `web` inclui `App.jsx` e `BarQueue.jsx` atualizados e recarregue o navegador sem cache (`Ctrl+Shift+R`).
* **Cupom automático não aplicou no check-in:** verifique se o voucher está **Ativo**, em modo **Promoção Automática**, com o critério de cliente configurado, dentro dos dias/horários permitidos e abaixo do limite de usos por cliente.
* **Erro `502` após recriar a `api`:** reinicie o container `web` (`docker compose -f docker-compose.prod.yml --env-file .env.prod restart web`) para atualizar o IP interno da API no Nginx.