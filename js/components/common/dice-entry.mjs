import { includeMarkupIf } from '../../utils/text.mjs';
import { CHAPTER_ACTION } from '../../controllers/chapter-action-names.mjs';
import { rollDie } from '../../domain/playbook.mjs';
import { signedRollModifier } from '../../domain/roll-modifiers.mjs';
import { hiddenAttribute, numberField } from './markup.mjs';

const NO_MARKUP = '';
const DEFAULT_DIE_LABEL = '';

class DiceEntry extends HTMLElement {
  roll() {
    return Array.from(this.querySelectorAll('[data-die]'), (input) => {
      const sides = Number(input.dataset.die);
      const value = rollDie(sides);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles:true }));
      return { field:input.name, sides, value };
    });
  }
}

customElements.define('dice-entry', DiceEntry);

export function diceControlsMarkup({ digitalButton:digitalButtonStr, manualFields:manualFieldsStr, submit:submitStr,
  isDebugMode = false, hints:hintsStr = NO_MARKUP }) {
  // Digital rolls fill these inputs before submitting the form.
  return `
    <dice-entry>
      ${digitalButtonStr}
      <div class="manual-roll wrap center"${hiddenAttribute(!isDebugMode)}>
        ${manualFieldsStr}
        ${submitStr}
      </div>
      ${hintsStr}
    </dice-entry>`;
}

export function tableDiceMarkup({ die, count, prefix:prefixStr, values:valuesArr, bonus, submit:submitStr, isDebugMode }) {
  const button = `<button type="button" class="button" data-action="${CHAPTER_ACTION.Roll}" data-prefix="${prefixStr}">${rollText(die, count, bonus)}</button>`;
  return diceControlsMarkup({
    digitalButton:button, manualFields:diceFields({ die, count, prefix:prefixStr, values:valuesArr }), submit:submitStr,
    isDebugMode
  });
}

export function diceFields({ die, count, prefix:prefixStr, values:valuesArr = [], label:labelStr = DEFAULT_DIE_LABEL }) {
  return Array.from({ length:count }, (_, index) => {
    const dieNumber = includeMarkupIf(count > 1, ` · Die ${index + 1}`);
    const label = labelStr || `d${die}${dieNumber}`;
    const attributes = `min="1" max="${die}" required inputmode="numeric" data-die="${die}"`;
    return numberField({ label, name:`${prefixStr}${index}`, value:valuesArr[index], attributes });
  }).join('');
}

export function rollText(die, count, bonus = 0) {
  return `Roll ${count}d${die}${signedRollModifier(bonus)}`;
}
