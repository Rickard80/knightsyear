import { rollDie } from '../domain/playbook.mjs';
import { numberField } from '../views/markup.mjs';

export function diceEntryMarkup({ die, count, prefix:prefixStr, values:valuesArr = [], bonus = 0,
  showButton = true, submitMarkup = '', manualLabel = '' }) {
  const fields = Array.from({ length:count }, (_, index) => {
    const label = manualLabel || ('d' + die + (count > 1 ? ' · Die ' + (index + 1) : ''));
    const constraints = 'min="1" max="' + die + '" required inputmode="numeric" data-die="' + die + '"';
    return numberField(label, prefixStr + index, valuesArr[index] ?? '', constraints);
  }).join('');
  if (!showButton) return '<dice-entry class="manual-die">' + fields + '</dice-entry>';
  const button = '<button type="button" class="button" data-action="roll" data-prefix="' + prefixStr + '">' +
    rollText(die, count, bonus) + '</button>';
  return '<dice-entry class="roll-controls">' + button +
    '<div class="dice-entry">' + fields + submitMarkup + '</div></dice-entry>';
}

export function rollText(die, count, bonus = 0) {
  return 'Roll ' + count + 'd' + die + (bonus > 0 ? '+' + bonus : bonus < 0 ? '−' + Math.abs(bonus) : '');
}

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
