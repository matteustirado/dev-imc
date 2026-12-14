# Vórtice · Ipanema Men’s Club

O Vórtice é a plataforma operacional e administrativa do Ipanema Men’s Club, integrada ao portal institucional `ipanema-rio`. A recepção abre o turno, registra entradas, aplica cupons nominais do portal, aloca armários e pulseiras NFC, consulta comandas e conclui o checkout. O bar acompanha pedidos em filas por estação, a gestão controla preços, vouchers, cardápio, estoque, equipe, recrutamento, clientes do portal e relatórios, e o modo Marketing gerencia o CMS multilíngue do site, o blog, os cupons públicos e a caixa de contato.

## Guias

| Se você precisa… | Leia |
| --- | --- |
| Instalar, configurar e abrir a aplicação em um banco local | [Desenvolvimento local](docs/DESENVOLVIMENTO.md) |
| Navegar pelo código e entender como os dados e integrações circulam | [Arquitetura](docs/ARQUITETURA.md) |
| Localizar rotas internas, públicas e do portal de clientes (Nível 0) | [API e eventos](docs/API.md) |
| Publicar uma versão, configurar CORS/R2, migrar ou resetar o banco | [Implantação](docs/IMPLANTACAO.md) |
| Consultar níveis RBAC 0–7, preparar a unidade e homologar os fluxos | [Operação e homologação](docs/OPERACAO.md) |

## Componentes

- **Web.** React 18, Vite e Tailwind CSS, com TanStack Query para cache remoto, Socket.IO em tempo real e interface espacial dividida por modos (`Dashboard`, `Operacional`, `Consumo`, `Marketing` e terminais `PDV`, `Autoatendimento` e `Bar Soft/Prep`).
- **API.** Express, Prisma ORM, MySQL 8 e Socket.IO. Implementa RBAC 0–7, autenticação dupla (cookies HttpOnly para equipe e Bearer JWT para clientes do `ipanema-rio`), sanitização de imagens `.webp` via `multer` + `sharp`, inspeção de segurança para currículos PDF e serviço de tradução automática `PT → EN / ES`.
- **Infraestrutura.** Docker Compose para MySQL local. Em produção, stack com MySQL 8 (`db`), API Node (`api`), frontend via Nginx (`web`) e Cloudflare Tunnel (`tunnel`), com CORS dedicado ao `ipanema-rio` e Cloudflare R2 para mídias públicas (`branding`, `site`, `clients`) e currículos privados (`private-resumes`).

Os guias acompanham o código versionado na branch `main` de `matteustirado/dev-imc`. [Repositório](https://github.com/matteustirado/dev-imc/tree/main)