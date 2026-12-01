/*
 * Planos de desenho POR SUJEITO (rosto/mão/pose).
 *
 * Um efeito facial precisa ser desenhado uma vez para CADA rosto do quadro, com
 * as âncoras e as métricas daquele rosto. Quando o render usava só `rects[0]`,
 * aparecia um único objeto — e, se a identidade dos rostos se mexia, esse
 * objeto parecia "andar" de um rosto para o outro.
 *
 * Este módulo é puro (sem canvas) para poder ser testado direto.
 */
import { metricsFromRects, evaluateConditions } from './conditions.js';

const MULTI = new Set(['face', 'hand', 'pose']);

/**
 * @param rects      caixas do quadro (já mapeadas para o canvas)
 * @param detector   'face' | 'hand' | 'pose' | ''
 * @param conditions condições do efeito (pode ser null)
 * @param opts       { clipId, time }
 * @returns lista de planos ativos: { rect, metrics, condition, first }
 */
export function subjectPlans(rects, detector, conditions, opts = {}) {
  const list = (rects || []).filter(Boolean);
  const many = list.length > 1 && MULTI.has(detector);
  const clipId = opts.clipId || 'fx';
  if (!many) {
    const metrics = metricsFromRects(list, detector);
    const condition = evaluateConditions(conditions, metrics, { clipId, time: opts.time });
    if (!condition.active) return [];
    return [{ rect: list[0] || null, metrics, condition, first: true }];
  }
  const plans = [];
  for (const rect of list) {
    // Métricas do PRÓPRIO sujeito: a boca/olhos que mandam no efeito são os
    // daquele rosto, não os do primeiro da lista.
    const metrics = metricsFromRects([rect], detector);
    const condition = evaluateConditions(conditions, metrics, { clipId: `${clipId}:${rect.id}`, time: opts.time });
    if (!condition.active) continue;
    plans.push({ rect, metrics, condition, first: plans.length === 0 });
  }
  return plans;
}
