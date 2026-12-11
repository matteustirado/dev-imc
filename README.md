# Vórtice · Ipanema Men’s Club

O Vórtice é a aplicação interna de operação do Ipanema Men’s Club. A recepção abre o turno, registra entradas, aloca armários e pulseiras, consulta comandas e conclui o checkout. O bar acompanha pedidos em filas, e a administração configura preços, vouchers, cardápio, estoque, equipe e relatórios.

## Guias

| Se você precisa… | Leia |
| --- | --- |
| Instalar, configurar e abrir a aplicação em um banco local | [Desenvolvimento local](DESENVOLVIMENTO.md) |
| Navegar pelo código e entender como os dados circulam | [Arquitetura](ARQUITETURA.md) |
| Localizar rotas, entender a sessão ou integrar um cliente | [API e eventos](API.md) |
| Publicar uma versão, migrar o banco ou diagnosticar serviços | [Implantação](IMPLANTACAO.md) |
| Preparar a unidade e validar a jornada com dados de teste | [Operação e homologação](OPERACAO.md) |

## Componentes

- **Web.** React 18 e Vite, com TanStack Query para dados remotos e Socket.IO para atualizações.
- **API.** Express com Prisma e MySQL 8. Os controllers executam as regras de negócio e publicam eventos.
- **Infraestrutura.** Compose para MySQL local. Em produção, Compose com a API, o frontend servido pelo Nginx, o banco e o Cloudflare Tunnel. Cloudflare R2 pode armazenar imagens.

Os guias descrevem o código versionado na branch `main` de `matteustirado/dev-imc`, na revisão `47caacb`. Os links para o código apontam para a revisão auditada. [Repositório e revisão](https://github.com/matteustirado/dev-imc/tree/47caacba53645501314465cfb685cf6c9ddb4989)
