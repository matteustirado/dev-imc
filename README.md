# Vórtice · Ipanema Men’s Club

O Vórtice é a plataforma operacional e administrativa do Ipanema Men’s Club, integrada ao portal institucional `ipanema-rio`. A recepção abre o turno, registra entradas, aplica cupons nominais e benefícios automáticos vinculados ao `@username`, aloca armários e pulseiras NFC, consulta comandas e conclui o checkout. O bar acompanha pedidos em filas por estação (`Soft` e `Prep`) com personalização visual e configurações pessoais, a gestão controla preços, vouchers, cardápio, estoque, equipe, recrutamento, clientes do portal e relatórios, e o modo Marketing gerencia o CMS multilíngue do site (incluindo carta de drinks vinculada ao cardápio), o blog, os cupons públicos e a caixa de contato.

## Guias

| Se você precisa… | Leia |
| --- | --- |
| Instalar, configurar e abrir a aplicação em um banco local | [Desenvolvimento local](docs/DESENVOLVIMENTO.md) |
| Navegar pelo código e entender como os dados e integrações circulam | [Arquitetura](docs/ARQUITETURA.md) |
| Criar ou revisar telas, componentes, comportamento responsivo e materiais visuais | [Design e interface](docs/DESIGN.md) |
| Localizar rotas internas, públicas e do portal de clientes (Nível 0) | [API e eventos](docs/API.md) |
| Publicar uma versão, configurar CORS/R2, migrar ou resetar o banco | [Implantação](docs/IMPLANTACAO.md) |
| Consultar proteções, verificações de segurança e recuperação de dados | [Segurança](docs/SEGURANCA.md) |
| Consultar níveis RBAC 0–7, preparar a unidade e homologar os fluxos | [Operação e homologação](docs/OPERACAO.md) |

## Componentes

* **Web.** React 18, Vite e Tailwind CSS, com TanStack Query para cache remoto, Socket.IO em tempo real e interface espacial dividida por modos (`Dashboard`, `Operacional`, `Consumo`, `Marketing` e terminais `PDV`, `Autoatendimento` e `Bar Soft/Prep` com papel de parede e preferências por operador).
* **API.** Express, Prisma ORM, MySQL 8 e Socket.IO. Implementa RBAC 0–7, autenticação unificada entre equipe e portal `ipanema-rio` (com unicidade global de `@username` e sincronia de senha), motor de vouchers com critérios automáticos de cadastro (`BIRTHDAY`, `AGE_RANGE`, `SIGNUP_PERIOD`), enriquecimento da carta de drinks a partir do Cardápio, sanitização de imagens `.webp` via `multer` + `sharp`, inspeção de segurança para currículos PDF, SSE (`/api/public/events`) e tradução automática `PT → EN / ES`.
* **Infraestrutura.** Docker Compose para MySQL local. Em produção, stack com MySQL 8 (`db`), API Node (`api`), frontend via Nginx (`web`) e Cloudflare Tunnel (`tunnel`), com rede compartilhada para o `ipanema-rio` e Cloudflare R2 para mídias públicas (`branding`, `site`) além de avatares de clientes privados e currículos privados (`private-resumes`).

Os guias acompanham o código versionado na branch `main` de `matteustirado/dev-imc`. [Repositório](https://github.com/matteustirado/dev-imc/tree/main)
