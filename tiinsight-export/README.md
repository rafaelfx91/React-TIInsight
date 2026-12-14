# TI Insight — Análise de Atendimento

Painel privado de análise de chamados de TI. Lê a planilha exportada pelo sistema de
atendimento, aplica a lista de clientes excluídos e gera relatórios de volume, horários de
pico, ranking de clientes e tempos de atendimento/espera.

## Acesso

| Campo | Valor inicial |
| --- | --- |
| Usuário | `admin` |
| Senha | `1234` |

A troca de senha fica em **Configurações → Senha de acesso** e exige a senha atual. Ao
alterar a senha, as outras sessões abertas são encerradas e a sessão atual é renovada.

## Como importar a planilha

1. Entre em **Configurações → Base de chamados**.
2. Arraste o arquivo (`.xlsx`, `.xls` ou `.csv` com separador `;` ou `,`) ou clique para
   selecionar.
3. Escolha **Substituir a base atual** (padrão) ou **Acrescentar aos dados existentes**.
4. Confirme a substituição, se solicitado. O painel mostra quantas linhas entraram, quantas
   foram ignoradas e quais colunas foram reconhecidas.

**Planilhas grandes** (testado com 19 MB / 52 mil linhas e 13,6 MB em `.xlsx` / 60 mil
linhas) são enviadas em partes de 3 MB e processadas em segundo plano: o painel mostra a
barra de progresso do envio e da gravação, e os relatórios continuam funcionando durante a
importação. O limite é de 120 MB por arquivo.

As colunas são localizadas pelo nome do cabeçalho, tolerando acentos quebrados, variações
de caixa e pontuação. A ordem das colunas não importa, e colunas extras são ignoradas.

| Coluna da planilha | Uso no painel |
| --- | --- |
| Protocolo, Nome, Número, Atendente, Tags | Identificação e filtros |
| Departamento, Conexão | Agrupamentos e estatísticas |
| Data de início, Data de encerramento | Volume mensal, diário e por horário |
| Assunto(s), Resumo do chamado | Filtros e estatísticas por assunto |
| Tempo total de atendimento | Tempo médio de atendimento |
| 1º tempo de espera, Tempo médio de espera | Indicadores de espera |
| Tipo (Receptivo/Ativo) | Separação de receptivos e ativos |
| Transferências | Contagem de chamados transferidos |
| Departamento com maior tempo de espera, Maior tempo de espera, Início/Fim do maior tempo de espera | Ranking de espera por departamento |

Formatos aceitos nas colunas de data e tempo: `27/11/2026 08:21`, `2026-11-27 08:21:00`,
serial do Excel e `00:11:14` (horas podem passar de 24).

## Clientes excluídos

A lista em **Configurações → Clientes excluídos dos relatórios** remove chamados de todas as
análises, sem apagar nada da planilha.

- **Por nome**: ignora acentos, maiúsculas e pontuação; remove qualquer chamado cujo nome
  contenha o texto informado (ex.: `Elisabeth` remove `Elisabeth | Cantina SENAI`).
- **Por telefone**: remove todas as variações de nome agrupadas no mesmo número.

O ranking de clientes também tem o botão de exclusão em cada linha. Ao remover um item da
lista, os chamados voltam imediatamente para os relatórios.

## Clientes e telefones

Quando o chamado tem telefone válido (10 ou 11 dígitos com DDD), o cliente é agrupado pelo
número e as variações de nome são unificadas. Números truncados (como `5,51997E+12` em
notação científica) não identificam o cliente, então o agrupamento passa a ser pelo nome.

## Módulos do painel

Visão geral e volume mensal, horários de pico por mês, volume diário, mapa de calor dia ×
horário, ranking completo de clientes, Top 20 por mês/semana/dia, tempos e espera por
departamento, atendente, tipo e assunto, e a base detalhada de chamados com filtros,
ordenação, paginação e exportação CSV.

## Busca tolerante

A busca da tabela de chamados ignora maiúsculas, acentos e máscara de telefone (ex.: "cinthia", "HIDRÁULICA" e "(11) 99700-0111" funcionam). O botão **Exportar filtro** baixa todos os registros do filtro atual (até 50 mil linhas).

## Desenvolvimento

```bash
pnpm install      # dependências
pnpm dev          # servidor de desenvolvimento (porta 3000)
pnpm check        # checagem de tipos
pnpm test         # testes unitários
pnpm build        # build de produção
pnpm db:push      # gera e aplica migrações do banco
```

A primeira execução cria o usuário `admin`/`1234`, a lista de exclusão inicial e uma base
demonstrativa de 13 meses para o painel abrir já populado. A primeira importação em modo
"substituir" apaga essa base demonstrativa.
