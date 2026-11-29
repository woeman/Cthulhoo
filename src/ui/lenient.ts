import type { LenientRemark } from '../game/lenient';
import { h } from './dom';

/** The remark for a borderline answer the deep took anyway, the spelling it took set apart in ink. */
export function lenientNode(tag: 'p' | 'span', cls: string, r: LenientRemark): HTMLElement {
  return h(tag, { class: cls }, r.before, r.said ? h('span', { class: 'spelt' }, r.said) : null, r.after);
}
