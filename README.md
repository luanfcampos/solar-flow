# SolarFlow

SolarFlow é um simulador fotovoltaico para o mercado brasileiro. A partir da localização, do consumo de energia e das características do telhado, ele estima a potência do sistema, a geração mensal, a economia e o retorno do investimento, e permite pedir uma proposta em PDF.

Os resultados são estimativas educacionais. Não representam promessa de economia, garantia de retorno nem precisão de fatura.

## A quem se destina

- Residências e pequenos comércios do grupo B, conectados à rede e sem bateria, que querem avaliar a geração solar.
- Instaladoras que querem receber e acompanhar pedidos de proposta.

Não atende consumidores do grupo A, financiamento, sistemas com bateria nem integrações com fornecedores de equipamentos.

## Tecnologias

| Camada | Tecnologias |
|--------|-------------|
| Linguagem e base | TypeScript, Node.js 22.14.0, pnpm 10.5.1 |
| Interface web | Next.js, React, Tailwind CSS, TanStack Query, Recharts, MapLibre GL |
| API | NestJS com Express, Swagger |
| Dados e fila | PostgreSQL 17.4, Prisma, Redis 7.4.2, BullMQ |
| Propostas | React PDF, AWS S3 e SES (opcionais) |
| Testes | Vitest, Playwright, axe |

O repositório é um monorepo pnpm:

| Pacote | Conteúdo |
|--------|----------|
| `apps/web` | Interface web |
| `apps/api` | API HTTP |
| `apps/worker` | Processo que gera as propostas em PDF |
| `packages/solar-engine` | Cálculos de dimensionamento, compensação e finanças |
| `packages/database` | Schema, migrações e dados de demonstração |

## Como utilizar

Execute apenas em ambiente local, com dados fictícios, sem expor os serviços à internet.

### Requisitos

- Node.js 22.14.0 (há um `.nvmrc` no repositório)
- pnpm 10.5.1
- Docker com Docker Compose

### Instalação

```bash
docker compose up -d     # PostgreSQL na porta 5432 e Redis na porta 6379
pnpm install
pnpm build
```

Cada aplicação lê as variáveis de um arquivo `.env` próprio, criado a partir do `.env.example`. Defina `JWT_SECRET` e `REFRESH_TOKEN_SECRET` com pelo menos 32 caracteres.

### Banco de dados

```bash
cd packages/database
cp ../../.env.example .env
pnpm db:migrate:deploy
pnpm db:seed
pnpm import:aneel   # tarifas vigentes da ANEEL (opcional, acessa a internet)
pnpm import:labren /caminho/global_horizontal_means.csv   # atlas solar (opcional)
cd ../..
```

### Execução

Use um terminal para cada processo.

```bash
# API, em http://localhost:3333 (documentação em /docs)
cd apps/api
cp ../../.env.example .env
pnpm start:dev
```

```bash
# Worker
cd apps/worker
cp ../../.env.example .env
pnpm start:dev
```

```bash
# Interface web, em http://localhost:3000
cd apps/web
pnpm dev
```

### Uso

1. Acesse `http://localhost:3000/simulacao`.
2. Informe o CEP e escolha a distribuidora.
3. Informe o consumo (média mensal ou os 12 meses), o tipo de ligação e o telhado.
4. Veja o resultado da simulação e, se quiser, solicite a proposta.

A proposta é enviada por e-mail com um link válido por sete dias. `WEB_URL` define o endereço usado nesse link.

Sem AWS configurada, os PDFs ficam em um diretório `private/` e os e-mails vão para uma caixa de saída local, sem envio real. O `seed` cria os usuários de demonstração `vendedor@solarflow.demo` e `admin@solarflow.demo`, com as senhas informadas em `SEED_VENDOR_PASSWORD` e `SEED_ADMIN_PASSWORD` (mínimo de 12 caracteres). Sem essas variáveis, os usuários não são criados.
