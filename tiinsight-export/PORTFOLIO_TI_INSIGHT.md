# **TI Insight — Plataforma de análise de atendimento de TI**

## **Visão do projeto**

**O TI Insight é uma plataforma web privada para análise operacional de atendimentos de suporte técnico. O sistema transforma históricos de chamados em indicadores de gestão, permitindo identificar gargalos, clientes com alta reincidência, horários de pico, departamentos sobrecarregados e riscos operacionais.**

**A solução foi projetada para apoiar decisões baseadas em dados. Em vez de apresentar apenas uma listagem de tickets, o produto organiza o histórico em relatórios analíticos e recomendações acionáveis para reduzir o volume de suporte e melhorar a capacidade de resposta da equipe.**

## **Estratégia de produto**

**A estratégia foi estruturada em quatro camadas:**

- **Consolidação de dados: importação de arquivos XLSX, XLS, CSV e TXT, além de integração com links públicos do Google Sheets.**

- **Normalização: tratamento de nomes, telefones, datas, durações, caracteres corrompidos e diferentes formatos de separação de planilhas.**

- **Análise operacional: agregações por cliente, data, horário, departamento, atendente, tipo de atendimento, assunto e tempo de espera.**

- **Tomada de decisão: menus de atenção aos clientes, análise de risco, relatório diário e identificação de horários de pico.**

**O foco da interface é transformar métricas em ações. Cada análise foi organizada para responder a uma pergunta de negócio: quem mais utiliza o suporte, quando a demanda aumenta, quais clientes precisam de contato preventivo e onde a operação apresenta maior risco.**

## **Stack tecnológica**

- **Frontend: React 19, TypeScript, Vite, Tailwind CSS, Radix UI e Lucide React.**

- **Visualização: Recharts e componentes próprios de KPI, tabelas, gráficos, heatmaps e rankings.**

- **Gerenciamento de estado e dados: TanStack React Query integrado ao tRPC.**

- **Comunicação tipada: tRPC v11 com inferência de tipos entre servidor e cliente.**

- **Backend: Node.js, Express e TypeScript.**

- **Persistência: MySQL/TiDB com Drizzle ORM e migrations versionadas.**

- **Validação: Zod para contratos de entrada, filtros, autenticação e importações.**

- **Autenticação: sessão própria com cookie HTTP-only, controle de versão de senha e limitação de tentativas de login.**

- **Importação de planilhas: biblioteca SheetJS/XLSX, processamento em lotes e normalização de dados.**

- **Testes e build: Vitest, TypeScript Check, Vite Build e esbuild.**

## **Arquitetura e decisões técnicas**

**A aplicação utiliza uma arquitetura full-stack TypeScript. O frontend consome procedures tRPC protegidas, enquanto o backend concentra regras de negócio, validação, consultas analíticas e controle de acesso.**

**Para arquivos grandes, foi implementado um fluxo de upload em partes. O navegador divide o arquivo em blocos de 3 MB, envia cada parte ao servidor e acompanha o processamento por polling. O backend monta o arquivo temporariamente, executa a leitura em segundo plano e grava os chamados em lotes de 1.000 registros.**

**Essa estratégia evita depender de uma única requisição muito grande e reduz o risco de timeout em arquivos extensos. O limite de upload foi ampliado para 120 MB no frontend, com controle adicional de tamanho no armazenamento temporário.**

**A importação via Google Sheets utiliza a exportação CSV oficial. Links com `gid` são processados diretamente. Links de compartilhamento sem `gid` têm a aba pública identificada automaticamente antes do download.**

## **Recursos analíticos**

**O dashboard possui visão geral, horários de pico, volume diário, heatmap de dia e horário, ranking de clientes, Top 20, estatísticas de atendimento, tabela detalhada de chamados e configurações administrativas.**

**Os módulos estratégicos incluem:**

- **Atenção aos clientes: score baseado em volume, reincidência recente, espera, duração e transferências.**

- **Análise de risco: classificação operacional em níveis crítico, alto, moderado e baixo, com ranking de clientes e departamentos.**

- **Relatório por dia: seleção de intervalo de datas com volume diário, clientes únicos e horário de pico individual de cada data.**

- **Pico por período: análise customizada de qualquer dia ou intervalo, com distribuição completa das 24 faixas horárias.**

**Também existe uma lista editável de exclusões por nome ou telefone. A filtragem é aplicada nas consultas analíticas para manter os indicadores consistentes com as regras de negócio da operação.**

## **Segurança e confiabilidade**

**O sistema possui login administrativo, troca de senha, sessões invalidadas após alteração de credenciais, cookie HTTP-only, validação de payloads com Zod e rate limit para tentativas de autenticação.**

**Em importações no modo de substituição, os novos registros são processados antes da remoção da base anterior. Se houver erro de parsing, conexão ou gravação, a base existente permanece protegida. O processamento também informa progresso e mensagens específicas de falha.**

## **Resultado técnico**

**O projeto combina uma interface de analytics, processamento de dados e regras de priorização em uma única aplicação. A arquitetura permite receber novas planilhas, recalcular os indicadores e gerar uma leitura operacional atualizada sem alterar o código da plataforma.**

**Durante a validação, o fluxo de importação processou uma planilha do Google Sheets com 130.066 chamados, reconhecendo as 20 colunas esperadas e concluindo a gravação em lotes. O projeto foi validado com TypeScript Check, testes automatizados e build de produção.**

**Tecnologias-chave: React, TypeScript, Vite, Node.js, Express, tRPC, Drizzle ORM, MySQL/TiDB, TanStack Query, Tailwind CSS, Radix UI, Recharts, SheetJS, Zod e Vitest.**

