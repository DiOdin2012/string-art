# Reconstrução de qualidade

## Recuperação
Estado inicial limpo: commit 0825843. Não alterar a versão da IndexedDB nem eliminar rascunhos. Cópia do motor anterior e medições de Kevin em /tmp durante esta sessão.

## Auditoria confirmada
- A pontuação mistura erro RGB e decomposição de densidade; aceita ganho combinado mesmo quando o erro RGB piora. O veto de densidade pode rejeitar combinações cromáticas úteis.
- A pesquisa parcial pode terminar sem pesquisar os pregos omitidos. Não existem métricas de fidelidade.
- A resolução de trabalho é fixa em 320; os filtros operam em 768. O antialias em duas células não corresponde ao traço Canvas.
- O Canvas usa multiply e espessura proporcional, mas tem rasterização própria em cada resolução: não reproduz exatamente a simulação.
- Há quatro perfis, sem cores naturais, intensidade de região ou paleta personalizada. Deteção nativa é opcional; alternativa manual existe.
- Três canvases são redesenhados em cada lote, incluindo impressão oculta. A impressão oculta o ancestral .app-shell, escondendo também a folha.
- Progresso final e commit IndexedDB foram corrigidos; manter. Exportações partilham coordenadas e preservam selo.
- Os testes existentes só cobrem NaN, presença de cores e branco; não demonstram qualidade.

## Decisões
Objetivo quadrático conjunto em luminosidade e oponentes cromáticos, com erro acumulado em escalas agrupadas. Aceitar só redução exata do objetivo; não impor quotas artificiais de cores. Alternativa de pesquisa completa antes de parar. Raster canónico partilhado entre cálculo, preview e PNG; compatibilidade do desenho antigo para rascunhos sem versão ótica. Métricas locais SSIM em blocos, RMSE tonal/cromático e erro de gradientes, sem alegação de reconhecimento facial. Não substituir segmentos pós-geração: quebraria continuidade dos fios.

## Validação
Fotografia natal.jpg identificada visualmente como Kevin; recorte de rosto para comparação controlada. As outras duas imagens são referências físicas, não resultados anteriores identificados. Comparar mesmo recorte, orçamento e paleta; reportar também piorias.
