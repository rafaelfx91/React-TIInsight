# TI Insight

Plataforma web privada para análise de atendimento de TI e gestão operacional de chamados.

O sistema importa históricos de atendimento, normaliza os dados e apresenta indicadores para identificar volume de demanda, clientes críticos, horários de pico, tempos de espera, transferências, departamentos sobrecarregados e riscos operacionais.

## Objetivo

O TI Insight foi desenvolvido para transformar planilhas operacionais em informações acionáveis para a equipe de suporte e para a gestão de TI.

A aplicação permite:

- Consolidar chamados de diferentes períodos em uma base analítica.
- Identificar clientes com maior volume, reincidência e necessidade de atenção.
- Encontrar horários e dias de maior demanda.
- Comparar atendimentos receptivos e ativos.
- Avaliar tempos de atendimento e espera.
- Identificar departamentos e atendentes com maior carga operacional.
- Classificar riscos operacionais por meio de scores analíticos.
- Excluir clientes específicos sem apagar os dados originais.
- Atualizar a base por upload de arquivo ou link público do Google Sheets.

## Principais funcionalidades

### Autenticação administrativa

- Login com usuário administrativo.
- Senha inicial configurada como `admin` / `1234`.
- Alteração de senha pelo painel de configurações.
- Encerramento das demais sessões após a troca de senha.
- Sessão por cookie HTTP-only.
- Controle básico de tentativas de login.
- Proteção das procedures administrativas por autenticação.

> Por segurança, altere a senha inicial imediatamente após o primeiro acesso.

### Importação de dados

Formatos aceitos:

- `.xlsx`
- `.xls`
- `.csv`
- `.txt`

O sistema permite:

- Substituir a base atual.
- Acrescentar registros aos dados existentes.
- Processar arquivos de até 120 MB.
- Enviar arquivos grandes em partes de 3 MB.
- Acompanhar o progresso do upload e da gravação.
- Continuar exibindo os relatórios durante o processamento.
- Preservar a base anterior quando uma importação falha.
- Identificar cabeçalhos mesmo com diferenças de acentuação, caixa e pontuação.
- Ignorar colunas extras que não fazem parte do modelo analítico.

### Importação via Google Sheets

A aplicação aceita links públicos do Google Sheets e utiliza a exportação CSV oficial da planilha.

São aceitos:

- Links com `gid` definido.
- Links de compartilhamento sem `gid`, com descoberta automática da aba pública.

O domínio do link é validado antes da importação. A planilha precisa estar acessível para leitura conforme as permissões configuradas no Google Sheets.

### Clientes excluídos

A lista de exclusão permite remover clientes dos relatórios sem apagar os chamados da base.

A exclusão pode ser feita:

- Pelo nome do cliente.
- Pelo telefone.
- Diretamente no ranking de clientes.

A busca de nomes ignora acentos, maiúsculas e pontuação. A exclusão por telefone agrupa as diferentes variações de nome associadas ao mesmo número.

### Relatórios e análises

O painel possui os seguintes módulos:

- **Visão geral:** KPIs, volume total, clientes, chamados receptivos e ativos.
- **Volume mensal:** evolução da demanda por mês.
- **Horários de pico:** distribuição de chamados por faixa horária.
- **Relatório diário:** volume, clientes únicos, receptivos, ativos e pico de cada dia.
- **Pico por período:** seleção de data inicial e final para análise customizada.
- **Mapa de calor:** relação entre dia da semana e horário.
- **Ranking de clientes:** clientes ordenados por volume e indicadores operacionais.
- **Top 20:** principais clientes por mês, semana ou dia.
- **Tempos de atendimento:** médias e distribuição por departamento, atendente, tipo e assunto.
- **Atenção aos clientes:** score de prioridade e recomendações de ação.
- **Análise de risco:** risco operacional, clientes críticos, departamentos prioritários e plano de mitigação.
- **Base de chamados:** tabela detalhada com filtros, ordenação, paginação e exportação CSV.

## Modelo de dados de entrada

A planilha deve possuir os seguintes campos, preferencialmente com estes nomes de cabeçalho:

| Campo | Descrição |
| --- | --- |
| Protocolo | Identificador do chamado |
| Nome | Nome ou identificação do cliente |
| Número | Telefone ou identificador numérico do cliente |
| Atendente | Responsável pelo atendimento |
| Tags | Etiquetas associadas ao chamado |
| Departamento | Departamento responsável |
| Conexão | Origem ou canal da conexão |
| Data de início | Data e hora de abertura |
| Data de encerramento | Data e hora de encerramento |
| Assunto(s) | Assunto ou categoria do chamado |
| Resumo do chamado | Descrição resumida da ocorrência |
| Tempo total de atendimento | Duração total do atendimento |
| 1º tempo de espera | Primeiro tempo de espera |
| Tempo médio de espera | Média do tempo de espera |
| Tipo (Receptivo/Ativo) | Classificação do contato |
| Transferências | Registro ou quantidade de transferências |
| Departamento com maior tempo de espera | Departamento relacionado à maior espera |
| Maior tempo de espera | Maior duração de espera |
| Início do maior tempo de espera | Início do intervalo de maior espera |
| Fim do maior tempo de espera | Fim do intervalo de maior espera |

Formatos de data aceitos:

- `27/11/2026 08:21`
- `2026-11-27 08:21:00`
- Serial de data do Excel

Formatos de duração aceitos:

- `00:11:14`
- Durações superiores a 24 horas
- Valores numéricos convertíveis para duração

## Estratégia de normalização

Antes da persistência, os registros passam por uma camada de normalização que trata:

- Mojibake e caracteres acentuados corrompidos.
- Variações de maiúsculas e minúsculas.
- Espaços e pontuação nos nomes.
- Telefones com máscara, notação científica e valores truncados.
- Datas brasileiras, datas ISO e serial do Excel.
- Durações em formato de hora.
- Campos vazios ou ausentes.
- Diferentes separadores de CSV.

Quando o telefone possui 10 ou 11 dígitos válidos, ele pode ser utilizado para unificar diferentes nomes do mesmo cliente. Telefones truncados ou inválidos não são utilizados como identificador confiável, e o agrupamento passa a considerar o nome normalizado.

## Estratégia analítica

### Score de atenção aos clientes

O score combina indicadores operacionais, como:

- Volume de chamados.
- Reincidência recente.
- Tempo de espera.
- Tempo total de atendimento.
- Número de transferências.

O resultado gera níveis de prioridade e recomendações para ações preventivas, revisão de processos, treinamento ou contato com o cliente.

### Score de risco operacional

A análise de risco classifica a operação em uma escala de 0 a 100, considerando volume, espera, duração, transferências e concentração de demanda.

Os níveis utilizados são:

- Baixo.
- Moderado.
- Alto.
- Crítico.

O módulo apresenta clientes críticos, departamentos prioritários e um plano de mitigação baseado nos principais fatores encontrados.

### Análise temporal

As consultas agregam os chamados por:

- Mês.
- Data.
- Dia da semana.
- Hora.
- Intervalo de datas.
- Tipo de atendimento.

O relatório diário calcula o horário de pico individual de cada data, evitando misturar os picos de dias diferentes.

## Arquitetura

O projeto utiliza uma arquitetura full stack TypeScript:

```text
Cliente React
    |
    | TanStack Query + tRPC
    v
API Express + procedures tRPC
    |
    | Regras de negócio e validação Zod
    v
Camada analítica e persistência Drizzle ORM
    |
    v
MySQL ou TiDB
```

### Frontend

- React 19.
- TypeScript.
- Vite.
- Tailwind CSS.
- Radix UI.
- Lucide React.
- Recharts.
- TanStack React Query.
- React Hook Form.
- Wouter.
- Framer Motion.

A navegação principal utiliza abas e hash na URL, permitindo links diretos para seções analíticas, como `#risk`, `#daily-range` e `#peak-range`.

### Backend

- Node.js.
- Express.
- tRPC v11.
- TypeScript.
- Zod.
- Drizzle ORM.
- MySQL2.
- SheetJS/XLSX.

As procedures tRPC concentram autenticação, importação, exclusões, Google Sheets e consultas analíticas com contratos tipados entre frontend e backend.

### Banco de dados

O banco é acessado com Drizzle ORM e possui migrations versionadas.

As principais entidades armazenam:

- Usuários administrativos.
- Sessões autenticadas.
- Chamados importados.
- Clientes excluídos.
- Metadados e informações relacionadas ao processamento da base.

As consultas analíticas utilizam agregações SQL para reduzir o volume de dados transferido ao navegador e melhorar o desempenho do dashboard.

## Processamento de arquivos grandes

Para evitar timeout em arquivos extensos, o fluxo de importação utiliza:

1. Divisão do arquivo em blocos de 3 MB no navegador.
2. Upload sequencial dos chunks.
3. Armazenamento temporário em `/tmp/tiinsight-uploads`.
4. Reconstrução do arquivo no servidor.
5. Criação de um job assíncrono de processamento.
6. Leitura e normalização em lotes.
7. Inserção em lotes de 1.000 registros.
8. Consulta de progresso por polling.
9. Limpeza dos arquivos temporários ao final ou após falha.

No modo de substituição, a base existente só é removida depois que os novos dados são validados e processados, reduzindo o risco de perda de dados em uma importação incompleta.

## Segurança

A aplicação implementa:

- Cookie de sessão HTTP-only.
- Validação de payloads com Zod.
- Procedures privadas protegidas por autenticação.
- Controle de tentativas de login.
- Renovação da sessão após alteração da senha.
- Separação entre configuração pública e segredos do servidor.
- Limites de tamanho para JSON, formulário e upload.
- Validação de domínio para links do Google Sheets.
- Sanitização e normalização de entradas de busca.
- Preservação da base anterior em caso de falha de importação.

Nunca versionar arquivos `.env` com senhas, tokens, chaves ou URLs privadas.

## Requisitos

- Node.js 20 ou superior.
- pnpm 10 ou superior.
- MySQL 8 ou TiDB compatível.
- Banco de dados criado e acessível pela aplicação.

## Instalação

```bash
git clone <url-do-repositorio>
cd tiinsight
pnpm install
cp .env.example .env
```

Edite o arquivo `.env` com as credenciais do banco e uma chave de sessão forte.

## Variáveis de ambiente

A cópia limpa do projeto utiliza nomes neutros:

| Variável | Obrigatória | Finalidade |
| --- | --- | --- |
| `NODE_ENV` | Não | Ambiente de execução |
| `PORT` | Não | Porta HTTP, padrão `3000` |
| `DATABASE_URL` | Sim | String de conexão MySQL/TiDB |
| `TIINSIGHT_SESSION_SECRET` | Sim | Assinatura e proteção das sessões |
| `TIINSIGHT_APP_ID` | Não | Identificador da aplicação, quando utilizado |
| `TIINSIGHT_OAUTH_API_URL` | Não | URL do serviço OAuth externo |
| `TIINSIGHT_OAUTH_PORTAL_URL` | Não | Portal de login OAuth externo |
| `TIINSIGHT_API_URL` | Não | URL de serviços auxiliares |
| `TIINSIGHT_API_KEY` | Não | Chave de serviços auxiliares |
| `TIINSIGHT_API_BROWSER_KEY` | Não | Chave pública para recursos de navegador |
| `TIINSIGHT_STORAGE_GATEWAY_MODE` | Não | Política do proxy de armazenamento |
| `OWNER_OPEN_ID` | Não | Identificador opcional do proprietário |

Para o login administrativo local, o funcionamento principal depende de `DATABASE_URL` e `TIINSIGHT_SESSION_SECRET`. Integrações opcionais podem exigir as demais variáveis.

## Banco e migrations

Para gerar e aplicar as migrations:

```bash
pnpm db:push
```

Para aplicar migrations existentes:

```bash
pnpm db:migrate
```

O seed inicial cria o usuário administrativo, configurações básicas e uma base demonstrativa para que o painel seja exibido na primeira execução. A primeira importação em modo de substituição pode remover os dados demonstrativos.

## Execução em desenvolvimento

```bash
pnpm dev
```

A aplicação fica disponível, por padrão, em:

```text
http://localhost:3000
```

Endpoint de verificação:

```text
GET /api/health
```

Resposta esperada:

```json
{"status":"ok"}
```

## Scripts disponíveis

| Comando | Função |
| --- | --- |
| `pnpm dev` | Executa o servidor em modo de desenvolvimento |
| `pnpm build` | Gera o frontend e o bundle do backend |
| `pnpm start` | Inicia a versão de produção |
| `pnpm check` | Executa a checagem de tipos TypeScript |
| `pnpm test` | Executa os testes automatizados |
| `pnpm format` | Formata os arquivos com Prettier |
| `pnpm db:push` | Gera e aplica migrations |
| `pnpm db:migrate` | Aplica migrations existentes |

## Build e produção

```bash
pnpm install
pnpm db:push
pnpm build
NODE_ENV=production pnpm start
```

O build gera os arquivos estáticos do frontend e o bundle do servidor em `dist`.

Também existe um `Dockerfile` para execução containerizada. Em ambientes de produção, configure:

- `NODE_ENV=production`.
- `DATABASE_URL`.
- `TIINSIGHT_SESSION_SECRET` com valor forte e exclusivo.
- Proxy reverso com HTTPS.
- Backup regular do banco de dados.
- Limites adequados de memória e armazenamento temporário.

## Testes e validação

A validação técnica do projeto utiliza:

```bash
pnpm check
pnpm test
pnpm build
```

O projeto foi validado com processamento de planilha do Google Sheets contendo 130.066 chamados e 20 colunas reconhecidas.

## Estrutura de diretórios

```text
.
├── client/
│   ├── public/              Arquivos públicos do frontend
│   └── src/
│       ├── components/      Componentes reutilizáveis e UI
│       ├── contexts/        Contextos globais, incluindo tema
│       ├── features/        Módulos analíticos do dashboard
│       ├── lib/             Cliente tRPC e tipos
│       └── pages/            Páginas principais
├── drizzle/
│   ├── schema.ts            Schema do banco
│   ├── relations.ts         Relações entre tabelas
│   └── *.sql                Migrations
├── server/
│   ├── _core/               Inicialização, autenticação e serviços base
│   ├── analytics.ts         Agregações SQL e scores analíticos
│   ├── auth.ts              Regras de autenticação
│   ├── import.ts            Parsing e importação de planilhas
│   ├── normalize.ts         Normalização dos registros
│   ├── routers.ts            Procedures tRPC
│   ├── seed.ts              Dados iniciais
│   └── uploadJobs.ts        Jobs assíncronos e chunks
├── shared/                  Tipos e constantes compartilhados
├── .env.example             Modelo de variáveis de ambiente
├── package.json             Scripts e dependências
├── tsconfig.json            Configuração TypeScript
├── vite.config.ts           Configuração Vite
└── Dockerfile               Execução em container
```

## Arquivos principais

- `client/src/pages/Dashboard.tsx`: navegação e integração dos módulos.
- `client/src/features/Attention.tsx`: atenção aos clientes.
- `client/src/features/Risk.tsx`: risco operacional.
- `client/src/features/PeakRange.tsx`: pico por intervalo.
- `client/src/features/DailyRange.tsx`: relatório diário.
- `server/analytics.ts`: agregações, scores e relatórios.
- `server/routers.ts`: autenticação, importação e API tRPC.
- `server/uploadJobs.ts`: processamento assíncrono de arquivos.
- `server/import.ts`: leitura e validação das planilhas.
- `server/normalize.ts`: padronização dos dados de entrada.
- `drizzle/schema.ts`: definição das tabelas persistidas.

## Interface e experiência do usuário

- Tema escuro com preto, branco e roxo.
- Layout responsivo.
- Indicadores de carregamento e progresso.
- Mensagens de erro em português.
- Tabelas com paginação e ordenação.
- Filtros por período, cliente, departamento e outros campos.
- Links diretos para módulos por hash na URL.
- Componentes acessíveis baseados em Radix UI.

## Limitações conhecidas

- O link do Google Sheets precisa estar acessível para leitura.
- Arquivos muito grandes dependem de espaço disponível em `/tmp`.
- A instalação local exige um banco MySQL ou TiDB configurado.
- O usuário inicial possui senha conhecida e deve ser alterado no primeiro acesso.
- Recursos opcionais de OAuth, armazenamento externo e serviços auxiliares exigem configuração própria.

## Licença

O projeto utiliza licença MIT, conforme definido no `package.json`.

## Tecnologias

React, TypeScript, Vite, Node.js, Express, tRPC, Drizzle ORM, MySQL/TiDB, TanStack Query, Tailwind CSS, Radix UI, Recharts, SheetJS, Zod, Vitest e Docker.
