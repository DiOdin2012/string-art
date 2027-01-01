# Auditoria e plano de correção

## Ponto de recuperação
Versão anterior preservada no histórico: 0ff33f2. Não eliminar dados nem alterar a versão da loja IndexedDB.

## Problemas confirmados
- image.ts declara `source` duas vezes: erro de transformação impede a abertura da página.
- engine.ts limita o residual a zero: perde a penalização de tinta excessiva, continuando a aceitar linhas prejudiciais. Camadas independentes não medem a mistura acumulada.
- 72 amostras não representam cobertura e espessura. O motor não simula o mesmo traço que render.ts.
- render.ts muda opacidade com a quantidade de linhas visíveis e usa espessura mínima dependente da resolução; filtrar cores e exportar muda tonalidades.
- O quadrado está inscrito numa circunferência e a pré-visualização usa um losango diferente. O recorte, a geração e os guias devem partilhar a geometria.
- Focar pessoa usa posições fixas, sem analisar a fotografia; não há região prioritária nem modos de preparação.
- Recuperação limita o pedido a 15 000. Alterar parâmetros não termina o worker ativo; alterar moldura não sincroniza a geometria da geração.
- Progresso não chega a 100% ao terminar cedo. Guardar rascunho resolve no sucesso do pedido, antes do commit da transação.
- Lotes de 32 linhas redesenham três canvases e copiam listas continuamente.

## Dependências e proteção
Imagem → pixels preparados e pesos → worker → gerador → linhas normalizadas → canvas/CSV/JSON/guia/tabela/montagem/impressão. IndexedDB guarda imagem, preparação, parâmetros, linhas e selo. Manter mensagens start/pause/resume, cancelar com terminate, as três paletas, todos os formatos e o service worker existente.

## Implementação por ordem
1. Recuperar abertura e criar preparação por pixels: redução de ruído preservando bordas, contraste robusto, nitidez limitada e região manual; deteção local apenas quando disponível, com falha explícita.
2. Substituir a média residual por redução do erro RGB acumulado, com cobertura antialias, absorção multiplicativa e pesos multiescala. Cache limitado de percursos; pesquisa incremental por camada, reavaliação exata dos candidatos finalistas.
3. Unificar espessura e absorção da simulação e desenho; linhas sempre da paleta. Preservar continuidade independente de cada fio.
4. Corrigir perímetro do quadrado e partilhar geometria. Sincronizar moldura, invalidar resultados antigos, respeitar 85 000/500 e transações de rascunho.
5. Recomendações por complexidade, resolução, paleta e opacidade; lotes temporizados para reduzir atualizações.
6. Testes de erro, contornos, cores, limites, geometria, exportações e rascunhos; executar Kevin no navegador, downloads e 375 px. Compilação completa a pedido.

## Limites da validação
As duas referências recebidas mostram peças físicas com rosto a ocupar quase toda a moldura, cabelo escuro e regiões de luz preservadas. Kevin exige recorte próximo, em vez de árvore e janela dominantes. Não foi recebida captura identificada como resultado antigo. Não afirmar equivalência à referência nem reconhecimento perfeito. A seleção manual garante alternativa local à deteção nativa, que não existe em todos os navegadores. O limite de linhas é um máximo: parar quando nenhum candidato melhora a simulação evita saturação artificial.
