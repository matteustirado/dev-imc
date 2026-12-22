# Segurança operacional

## Controles de aplicação

- O Prisma ORM parametriza consultas. Não introduza APIs raw inseguras ou SQL concatenado. Execute node tools/security/check-sql.mjs antes de publicar.
- Toda alteração autenticada por cookie no painel exige evidência da origem do próprio painel no servidor. O portal de clientes (Bearer) e dispositivos de impressão (credenciais próprias) preservam seus fluxos; não devem receber credenciais de equipe.
- A política CSP do painel permite execução de scripts apenas da própria origem, restringe objetos, formulários e frames, e preserva estilos inline necessários aos componentes. Imagens HTTPS, imagens locais, fontes locais e impressão são contempladas. Verifique na publicação o checkout, relatórios, impressora, chat, avatares, wallpapers e conexões em tempo real; não relaxe script-src para resolver erros de layout.
- O limite de tamanho e frequência de grandes requisições atua antes dos parsers JSON. Limites específicos devem respeitar o volume esperado por operador e por estação.
- As rotas DEV de exclusão devem ser restritas a testes confirmados antes da abertura ao público. Nunca contorne os bloqueios de integridade do caixa, estoque, vouchers e auditoria.
- Rotacione credenciais expostas, use chaves independentes e MFA nas contas de hospedagem, GitHub, Cloudflare e acessos administrativos. Não versionar credenciais. O serviço API não deve usar o usuário root do MySQL. Verifique os privilégios efetivos da credencial da aplicação e separe a credencial de migração quando possível.

## Backup e recuperação de desastre

O script `tools/security/backup-prod.sh` cria um dump lógico consistente do MySQL, comprime e cifra com a chave pública GPG do responsável. Não grava a senha nem o dump em texto claro no host. O arquivo cifrado recebe checksum SHA-256; o destino externo opcional recebe somente o arquivo cifrado e checksum. O script nunca apaga backups anteriores.

### Preparar na VPS

1. Criar ou escolher uma chave GPG **fora da VPS** para recuperação. Guardar a chave privada com redundância segura. Importar na VPS somente a chave pública e conferir o fingerprint fora de banda.
2. Definir `VORTICE_BACKUP_RECIPIENT` com o fingerprint completo, `VORTICE_BACKUP_DIR` (padrão /var/backups/vortice) e, opcionalmente, `VORTICE_BACKUP_REMOTE` com um destino rclone dedicado e de acesso restrito. Instalar rclone somente se necessário. Não colocar credenciais em Git ou no histórico.
3. Executar manualmente o script a partir do checkout de produção com a conta administrativa aprovada. Confirmar que o arquivo cifrado e o checksum foram gerados e que a cópia externa chegou.
4. Em computador/ambiente isolado, validar checksum, decifrar e restaurar em um banco **de teste separado**, nunca no banco de produção. Conferir tabelas, quantidades, integridade e uma amostra de relatórios; apagar com segurança o dump decifrado após o teste.
5. Somente após restauração bem-sucedida e aprovação do responsável, agendar backup diário e pré-migração como serviço/timer systemd. Política sugerida: ao menos 7 cópias diárias e 4 semanais cifradas, com política de retenção no destino externo. Monitorar falhas e espaço livre. Não configurar exclusões automáticas até validar a retenção.
6. Proteger e copiar mídias R2 em conjunto com os registros do banco: inventário de buckets, backup externo com controle de acesso e verificação de objetos referenciados. Dump SQL sozinho não recupera fotos e anexos do R2.
7. Testar o processo de recuperação periodicamente. Manter credenciais e chave privada fora do servidor e separar o destino de backup do ambiente de produção.

## Checklist antes de publicar

- Testes automatizados de integridade financeira, permissões e proteção de requisições aprovados.
- Revisão de dependências com npm audit --omit=dev; corrigir avisos conforme impacto, sem atualizações forçadas.
- Confirmar cabeçalhos CSP/HSTS e funcionamento real de todas as páginas após a publicação.
- Verificar MySQL sem porta pública, SSH restrito, TLS no Cloudflare, credenciais de serviço separadas, alertas de falha e backup restaurável.
- A operação de migração, instalação de timer e alterações de infraestrutura real precisam de autorização separada.
