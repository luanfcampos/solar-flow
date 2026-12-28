# SolarFlow

[![CI](https://github.com/luanfcampos/solar-flow/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/luanfcampos/solar-flow/actions/workflows/ci.yml)

SolarFlow é um simulador fotovoltaico para o mercado brasileiro. A partir da localização, do consumo de energia e das características do telhado, ele estima a potência do sistema, a geração mensal, a economia e o retorno do investimento, e permite pedir uma proposta em PDF.

**Demonstração:** [solarflow-br.vercel.app](https://solarflow-br.vercel.app). Use apenas dados fictícios. O primeiro acesso pode levar até dois minutos, enquanto o servidor inicia.

Os resultados são estimativas educacionais. Não representam promessa de economia, garantia de retorno nem precisão de fatura.

## A quem se destina

- Residências e pequenos comércios do grupo B, conectados à rede e sem bateria, que querem avaliar a geração solar.
- Instaladoras que querem receber e acompanhar pedidos de proposta.

Não atende consumidores do grupo A, financiamento, sistemas com bateria nem integrações com fornecedores de equipamentos.

## Como usar a demonstração

1. Abra [solarflow-br.vercel.app](https://solarflow-br.vercel.app) e clique em **Simular energia solar**. Se aparecer o aviso de que o servidor está iniciando, aguarde.
2. Informe o CEP e clique em **Buscar**. O ponto fica no centro do município. Para ajustar, clique em **Exibir mapa** e marque o local do imóvel.
3. Escolha a distribuidora, que aparece na conta de luz, e avance.
4. Informe o consumo em kWh, o tipo de ligação e os dados do telhado.
5. Veja a geração, a economia e o retorno estimados. É possível mudar as premissas, recalcular e comparar até três cenários.
6. Para o PDF, clique em **Solicitar proposta desta simulação** e preencha com nome, e-mail e telefone fictícios. O arquivo aparece na própria tela, sem envio de e-mail.

O PDF fica disponível por tempo limitado. O painel da instaladora exige login e não é aberto ao público.

## Tecnologias

| Camada | Tecnologias |
|--------|-------------|
| Linguagem e base | TypeScript, Node.js 22.24.0, pnpm 10.5.1 |
| Interface web | Next.js, React, Tailwind CSS, TanStack Query, MapLibre GL |
| API | NestJS com Express, Swagger |
| Dados e fila | PostgreSQL 17.4, Prisma, Redis 7.4.2, BullMQ |
| Propostas | React PDF, AWS S3 e SES (opcionais) |
| Observabilidade | Pino, Sentry (opcional) |
| Testes | Vitest, fast-check, Testing Library, Playwright, axe, Lighthouse CI |

O repositório é um monorepo pnpm:

| Pacote | Conteúdo |
|--------|----------|
| `apps/web` | Interface web |
| `apps/api` | API HTTP |
| `apps/worker` | Processo que gera as propostas em PDF |
| `packages/solar-engine` | Cálculos de dimensionamento, compensação e finanças |
| `packages/database` | Schema, migrações e dados de demonstração |

## Arquitetura

```
navegador ──> apps/web (Next.js) ──> apps/api (NestJS) ──> PostgreSQL
                                          │
                                          └─> Redis (BullMQ) ──> apps/worker
                                                                   ├─> PDF privado (disco local ou S3)
                                                                   ├─> e-mail (caixa local ou SES)
                                                                   └─> tarifas da ANEEL, toda semana
```

- A API recalcula todos os resultados com `packages/solar-engine`; totais enviados pelo navegador são ignorados.
- Cada simulação guarda as premissas usadas. Editar premissas cria outra simulação e o link antigo não muda.
- A proposta é pedida a partir de uma simulação, que fornece os cálculos do PDF.
- O pedido de proposta grava o contato e a intenção de envio juntos; uma varredura recoloca na fila o que ficou pendente.
- A equipe da instaladora usa `/painel`. Vendedores atendem os leads; só o administrador lê e publica premissas e reprocessa falhas, e a API aplica a mesma regra.
- A API limita por IP os pedidos de proposta (10 por minuto) e as simulações (60 por minuto). Atrás de um proxy, é preciso configurar o repasse do IP do cliente, ou todos dividem a mesma cota.

## Como utilizar

As instruções abaixo são para uso local, com dados fictícios.

### Requisitos

- Node.js 22.24.0 (há um `.nvmrc` no repositório)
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

## Hospedar uma demonstração

Para uso com dados fictícios, em planos gratuitos. Nenhuma dessas contas faz parte do projeto.

| Parte | Onde | Configuração |
|-------|------|--------------|
| Site | Vercel | Diretório raiz `apps/web`; variáveis `API_PROXY_URL` (endereço da API), `PROXY_SECRET` (o mesmo valor do Render) e `NEXT_PUBLIC_DEMO=1` |
| API, worker e Redis | Render | Descritos em `render.yaml`; API e worker rodam juntos |
| Banco | Neon | Endereço em `DATABASE_URL`; `seed` e importações executados da sua máquina |

O navegador fala só com o site, que repassa `/v1` à API. Com `PROXY_SECRET` definido, a API recusa chamadas que não venham do site. Nesses planos, a API é desligada sem uso e demora a voltar, os PDFs são apagados quando ela reinicia e os e-mails não são enviados: quem pede a proposta acompanha e baixa o PDF na própria tela.

## Fontes de dados

| Dado | Fonte | Referência | Uso e licença |
|------|-------|------------|---------------|
| Irradiação solar | [Atlas Brasileiro de Energia Solar, INPE/LABREN](https://labren.ccst.inpe.br/atlas_2017.html), 2ª edição, global horizontal | 2017 | Citação obrigatória; reprodução para fins comerciais exige autorização do INPE. O arquivo não é redistribuído aqui |
| Tarifas (TE, TUSD) | [ANEEL, tarifas homologadas](https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica) | vigentes na data da importação | ODbL |
| Fio B | [ANEEL, componentes tarifárias](https://dadosabertos.aneel.gov.br/pt_BR/dataset/componentes-tarifarias) (`TUSD_FioB`) | mesma vigência | ODbL |
| Endereço | [ViaCEP](https://viacep.com.br/) | consulta em tempo real | serviço público |
| Centro do município | [IBGE, API de malhas geográficas](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3) | consulta em tempo real | serviço público |
| Mapa | OpenStreetMap | sob demanda | © colaboradores do OpenStreetMap |
| Transição do Fio B | [Lei 14.300/2022](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14300.htm), art. 27 | 2023 a 2028 | |
| Disponibilidade mínima | [REN ANEEL 1.000/2021](https://www2.aneel.gov.br/cedoc/ren20211000.pdf), art. 291 | | |

Sem as importações, o `seed` usa irradiação de demonstração para a região de Viçosa e a simulação usa tarifas fictícias, ambas identificadas como "Demonstração" na tela e no PDF. A UF de cada distribuidora vem do CNPJ (sede), porque a base de tarifas não a informa.

## Limitações

- Estimativa educacional, sem impostos, bandeiras, iluminação pública ou substituição do inversor.
- Autoconsumo simultâneo é uma premissa editável: dados mensais não permitem calculá-lo.
- De 2029 em diante a parcela do Fio B não está definida. O padrão de 100% é um cenário, editável.
- Não há tratamento das unidades enquadradas no art. 26 da Lei 14.300 nem de outros casos especiais.
- Custo por Wp, degradação, reajuste e desconto são valores de demonstração.
- O fator de emissão padrão, 0,0385 tCO₂/MWh, é a média anual do SIN em 2023 segundo o MCTI ([Agência Gov, 14/02/2024](https://agenciagov.ebc.com.br/noticias/202402/geracao-de-energia-eletrica-tem-a-menor-emissao-de-co2-dos-ultimos-onze-anos-1)). É uma aproximação e não representa créditos de carbono. Um valor editado pela instaladora aparece sem atribuição ao MCTI.
- A orientação do telhado usa um modelo simplificado. A comparação com o PVGIS não foi feita, porque o serviço estava indisponível.
- Apenas o subgrupo B1 residencial e o B3, na modalidade convencional.
- S3, SES, Turnstile e Sentry foram testados sem acesso aos serviços reais.
- Novas falhas em dependências são divulgadas com frequência. Refaça a auditoria (`pnpm audit`) antes de publicar.

## Testes

```bash
pnpm test:ci    # unidade e integração; exige PostgreSQL e Redis exclusivos para teste
pnpm lint && pnpm typecheck

# Navegador: com a API e o worker em execução e o build feito
pnpm --filter @solar-flow/web exec playwright install chromium
pnpm --filter @solar-flow/web exec playwright test

# Orçamentos de desempenho: com a API e a interface em execução
pnpm exec lhci autorun
```

A cada envio, o GitHub Actions executa lint, tipos, testes de unidade e integração, build, testes de navegador e orçamentos de desempenho.

Os testes de navegador criam simulações e leads fictícios no banco em uso. O motor é conferido por testes de propriedade e por uma planilha de casos calculados à parte (`packages/solar-engine/reference/casos.csv`).

## Desempenho

Medições anteriores à atualização das dependências, em um AMD Ryzen 3 3200U (4 threads, 13 GB), com tudo na mesma máquina.

Latência de `POST /v1/simulations`, sem falhas, com 5.285 pontos de irradiação (`node apps/api/scripts/measure-latency.mjs`, com a API iniciada com `SIMULATION_RATE_LIMIT_MAX_REQUESTS` acima do total de requisições):

| Simultâneas | Requisições | p50 | p95 | p99 |
|-------------|-------------|-----|-----|-----|
| 1 | 500 | 16 ms | 22 ms | 25 ms |
| 10 | 500 | 54 a 63 ms | 83 a 104 ms | 97 a 135 ms |
| 10, com distribuidora | 500 | 68 a 69 ms | 91 a 97 ms | 100 a 117 ms |
| 50 | 1.000 | 245 a 260 ms | 315 a 420 ms | 407 a 479 ms |

As faixas vêm de várias rodadas do mesmo código. A meta de p95 de 200 ms é atingida com até 10 requisições simultâneas, mas não com 50: a API roda em um único processo, cada requisição ocupa cerca de 6 ms da thread principal e as demais esperam na fila. O roteiro não informa distribuidora; a linha "com distribuidora" repete a carga com uma tarifa real da ANEEL.

A simulação é gravada por um `INSERT` parametrizado, que recebe a linha inteira como um único JSON. O `create` do Prisma gastava mais CPU convertendo o resultado do que o próprio cálculo.

O motor usa `number` para o balanço de energia (kWh) e `Decimal` para os valores em reais. O dimensionamento também continua em `Decimal`, porque com `number` a divisão pode arredondar para um módulo a mais.

Lighthouse no perfil móvel simulado, em três rodadas seguidas. Cada valor é a mediana de três execuções; a faixa mostra a menor e a maior mediana:

| Rota | LCP | CLS | TBT | JavaScript transferido |
|------|-----|-----|-----|------------------------|
| `/` | 2,0 s | 0 | 44 a 79 ms | 141 kB |
| `/simulacao` | 2,0 a 2,1 s | 0 | 76 a 84 ms | 140 kB |
| `/comparar` | 2,1 s | 0 | 126 a 156 ms | 134 kB |
| `/painel` | 1,6 a 2,0 s | 0 | 52 a 69 ms | 140 kB |
| `/resultado/[id]` | 2,0 a 2,1 s | 0 | 86 a 132 ms | 133 kB |

As três rodadas cumprem o orçamento em todas as rotas. O JavaScript inclui o que o Next.js carrega antecipadamente para os links visíveis. TBT é medida de laboratório: não há dados de INP de uso real.

## Privacidade

Contato só é pedido na proposta, com consentimento. O rascunho no navegador não guarda contato e o link público não expõe endereço nem coordenadas. Pedidos com mais de doze meses são excluídos com os arquivos, e a trilha de auditoria não contém dados pessoais. A lista de consultas externas está em `/privacidade`. É uma política de demonstração, a revisar antes de qualquer uso real.
