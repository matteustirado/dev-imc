# Impressão direta no Vórtice

## Operação

- A impressora vinculada ao navegador deste caixa tem prioridade, mesmo que a unidade tenha uma principal.
- Celular, tablet ou navegador sem uma impressora local online recebe o nome da impressora principal, antes de confirmar o envio.
- Se não houver destino disponível, a operação de caixa continua registrada. Reimprima o comprovante em vez de repetir a movimentação.
- “Encaminhado à fila” significa aceito pelo Windows, não papel confirmado. Se o retorno for incerto, confira a fila e a impressora antes de reimprimir. O sistema não envia o mesmo trabalho para outra impressora.
- A impressora pode ser USB: apenas o PC ligado a ela precisa do driver e do conector.

## Primeira configuração

1. No navegador habitual do caixa, um perfil Gerência ou DEV abre **Impressora Térmica & Reimpressão → Impressão direta**.
2. Selecione a bobina e dê um nome ao caixa. Baixe e abra o instalador assinado pelo botão quando ele estiver disponível.
3. Selecione uma fila já instalada no Windows, gere e cole o código de vinculação descartável e clique em **Vincular e iniciar com o Windows**. O conector abre automaticamente no login do mesmo usuário, sem permissão de administrador, extensão ou ajuste no Chrome. O perfil do navegador não precisa iniciar junto.
4. Aguarde **Conectada**, solicite uma página de teste e verifique o papel. Marque um caixa como principal para a unidade.
5. Em troca de máquina, desative no instalador e use **Desvincular** no painel para revogar a credencial.

## Homologação e release

- Habilitar `STAFF_DIRECT_PRINT_ENABLED=true` somente no ambiente já migrado. Manter desligado em produção até validar o ciclo completo. Não executar migrações de produção sem autorização específica.
- O código vence em 10 minutos e é de uso único. Cada conector recebe uma credencial restrita a um caixa, guardada com a proteção de dados do usuário do Windows. O conector faz conexões de saída para a API; não abre uma porta.
- A fila guarda apenas a imagem temporária; apaga ao entregar ao conector ou quando o pedido vence. A confirmação do Windows não revive trabalhos reclamados nem dispara fallback automático.
- Gere o programa com `tools/print-connector/Build.ps1` no Windows. O binário de teste não é distribuição oficial. Antes de publicar, valide em Windows limpo, assine o instalador com a identidade da empresa e coloque o arquivo aprovado em `/opt/vortice/updates/print` para disponibilizar como `/downloads/vortice-print-<versão>.exe`. Defina `VITE_VORTICE_PRINT_INSTALLER_URL` no build web com esse caminho. Sem executável configurado o botão fica oculto.
- Testar: dois navegadores ou dois PCs, uma impressora local e uma principal; celular sem pareamento; queda antes e depois de a fila aceitar; logoff e login no Windows; desvinculação; checkout, sangria, NF, fechamento e segunda via. Não testar movimentações reais em produção.
