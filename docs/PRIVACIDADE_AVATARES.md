# Privacidade dos avatares de clientes

## Alteração

Avatares novos são processados em WebP de 256 × 256 e armazenados no campo privado ClientAccount.avatarUrl. O portal recebe os bytes apenas em respostas próprias autenticadas ou após login; não depende de um link público nem de cookies entre domínios. A operação recebe uma URL interna por ID de cliente. A rota verifica sessão, cargo e unidade; totens autorizados também exigem uma comanda aberta do cliente. A resposta não é armazenada em cache.

Avatares legados ainda são lidos somente pelo servidor a partir do R2 quando referenciados pela conta autorizada. As referências antigas deixam de ser entregues ao navegador. A rota antiga de leitura direta não serve mais a categoria clients. Imagens de perfil de funcionário compartilhadas por conta espelho não são apagadas quando o cliente remove seu avatar.

## Migração dos objetos existentes no R2 (aprovação separada)

A publicação do código, sozinha, não revoga URLs públicas do R2 previamente conhecidas. O vínculo existente entre a foto e a conta deve ser preservado.

1. Com acesso administrativo autorizado, fazer backup protegido e verificar restauração; listar somente os objetos vinculados ao prefixo clients e as respectivas referências do banco, sem expor fotos ou URLs em logs.
2. Em uma janela de manutenção, copiar cada avatar gerenciado para armazenamento privado (campo ClientAccount.avatarUrl após validação e conversão em WebP), usando atualização condicional que exige o valor anterior da foto. Validar tamanho e conteúdo, comparar contagens e registrar somente identificadores protegidos e hashes sem dados pessoais.
3. Conferir portal e operação com usuários autorizados, confirmar que contas sem acesso não recebem a imagem e confirmar inexistência de referências legadas restantes. Referências de fotos de equipe não entram na exclusão.
4. Só após aprovação explícita do conjunto validado, apagar os antigos objetos públicos sem referências e purgar cache público/CDN das URLs correspondentes; verificar respostas sem autenticação. Não excluir o bucket inteiro nem outros prefixos. URLs ou cópias que terceiros já armazenaram não podem ser revogadas retroativamente.
5. Manter logs de auditoria e backup com acesso restrito e política de retenção.

Nenhuma migração de banco, de objeto R2, exclusão ou publicação foi executada durante esta alteração local.
