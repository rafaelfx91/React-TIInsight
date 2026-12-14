# TODO — TI Insight

## Acesso e sessão
- [x] Login com usuário `admin` e senha `1234` no primeiro acesso; páginas internas bloqueadas para visitantes e botão de sair no cabeçalho. (validado via API: dashboard retorna UNAUTHORIZED sem sessão)
- [x] Sessão persistida por cookie httpOnly `ti_session` (SameSite=None; Secure para o Preview em iframe), expiração de 12h e invalidação das sessões antigas quando a senha muda. (versão de senha no token)

## Configurações
- [x] Troca de senha exigindo a senha atual, confirmação da nova senha e mínimo de 4 caracteres; erro claro quando a senha atual não confere. (testado: senha errada recusada, troca e restauração de 1234)
- [x] Upload de .xlsx, .xls e .csv (separador `;` ou `,`) com leitura das 20 colunas do relatório, prévia do arquivo, substituição da base atual e histórico de importações. (testado com CSV real: 20 colunas reconhecidas)
- [x] Lista de exclusão editável: adicionar por nome ou telefone, remover item, ver quantos chamados/clientes foram removidos, e atalho "excluir" direto do ranking de clientes. (testado: 13.758 → 13.443 chamados ao excluir Cantina SENAI, restaurado ao remover)

## Relatórios
- [x] Visão geral com KPIs (atendimentos, clientes únicos, receptivos, ativos, tempo médio de atendimento, 1º espera e espera média) e volume mensal em gráfico + tabela.
- [x] Horários de pico por mês: ranking das faixas horárias em cada mês, filtro por mês e por todos os meses, gráfico das 10 faixas líderes.
- [x] Volume diário: série por data, resumo por dia da semana, busca por data e filtro por dia.
- [x] Cruzamento dia x horário em mapa de calor de volume de chamados e de clientes únicos, com totais por linha e coluna.
- [x] Ranking de clientes: todos os clientes (busca por nome/telefone, % do total, % acumulado, último chamado) e Top 30 em gráfico horizontal.
- [x] Top 20 por mês, por semana e por dia, com participação percentual no período.
- [x] Estatísticas de tempo por departamento, atendente, tipo e assunto, incluindo transferências e departamento com maior espera.
- [x] Tabela detalhada de chamados com filtros, ordenação, paginação e exportação CSV.

## Base
- [x] Persistência em MySQL (chamados, exclusões, importações e credenciais) com base demonstrativa inicial de 13 meses (14.807 chamados) para o site abrir funcional.
- [x] Normalização de nomes (sem acento/caixa, com correção de codificação duplicada) e telefones para agrupar o cliente pelo telefone e aplicar exclusões por variação de nome.

## Visual
- [x] Tema dark fixo: fundo preto, texto branco, roxo como cor de destaque, tipografia Inter + JetBrains Mono para números, layout responsivo com menu lateral.

## Revisão técnica (correções aplicadas)
- [x] Aba Configurações acessível mesmo com a base vazia (antes o estado vazio bloqueava o upload).
- [x] Busca de chamados tolerante a caixa e acento (`nomeNorm`), busca por telefone com ou sem máscara e escape de `%`/`_` no LIKE.
- [x] Busca do ranking de clientes corrigida: texto sem dígitos não retorna mais a lista inteira.
- [x] "% do período" do Top 20 semanal/diário calculado sobre o total real do período (não mais sobre a soma do Top 20).
- [x] Mapa de calor: totais de "clientes únicos" exibidos como "—" (não são somáveis) e percentual de pico por dia sempre baseado em chamados.
- [x] "Maior espera registrada" e filtros de departamento/tipo respeitam a lista de exclusão; contagem de clientes removidos corrigida.
- [x] Importação grava os novos chamados antes de apagar os antigos (sem janela de base vazia) e avisa quantas linhas ficaram sem data de início.
- [x] Botão "Exportar filtro" baixa todos os chamados do filtro atual (até 50 mil), além da exportação da página.
- [x] Botão "Atualizar" descarta o cache do servidor; mês selecionado em Horários volta ao mais recente após nova importação.
- [x] Sessão expirada redireciona ao login; dica admin/1234 some depois que a senha é trocada.
- [x] Acessibilidade: linhas da tabela e área de upload operáveis por teclado, rótulos aria e página 404 no tema escuro em português.

## Importação de arquivos grandes
- [x] Envio em partes de 3 MB (uploadId + uploadChunk + finishUpload), sem depender do limite de tamanho de uma requisição.
- [x] Processamento em segundo plano com progresso (lendo planilha / gravando chamados) e bloqueio de importações simultâneas.
- [x] Testado com CSV de 19 MB (52 mil linhas, ~18 s) e XLSX de 13,6 MB (60 mil linhas, ~26 s), incluindo o fluxo completo pela interface.
