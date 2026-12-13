import { abilityDisplayName, tables } from '../../domain/tables.mjs';
import { describeEffect } from '../../domain/playbook.mjs';
import { escape as h } from './markup.mjs';

export function abilityDatalist(scoresObj) {
  const known = new Set(Object.keys(scoresObj));
  for (const table of Object.values(tables)) {
    for (const step of [table, ...Object.values(table.steps)]) {
      for (const variant of [step, ...Object.values(step.variants || {})]) {
        for (const name of variant.abilities || []) if (!name.includes('/')) known.add(name);
      }
    }
  }
  const optionsMarkup = [...known].sort().map((name) => `<option value="${h(name)}"></option>`).join('');
  return `<datalist id="known-abilities">${optionsMarkup}</datalist>`;
}

export function historyMarkup(entriesArr) {
  if (!entriesArr.length) return `<p class="muted text-small">No changes recorded yet.</p>`;
  const rowsMarkup = entriesArr.map((entry) => {
    const change = describeEffect({ ...entry, label:abilityDisplayName(entry.label) });
    const kind = entry.kind === 'Check' ? 'Experience check' : h(entry.kind);
    const yearButtonMarkup = `<button type="button" class="text-button" data-resume-year="${h(entry.year)}" aria-label="Open campaign year ${h(entry.year)} in Play">${h(entry.year)}</button>`;
    return `
      <tr>
        <td>
          <span class="break-text">${h(change)}</span>
          <small class="hint">${kind}</small>
        </td>
        <td>${yearButtonMarkup} · ${h(entry.table)}<div class="muted text-small break-text">${h(entry.result)}</div></td>
      </tr>`;
  }).join('');
  return `
    <scroll-table>
      <table>
        <thead>
          <tr>
            <th scope="col">Change</th>
            <th scope="col">Year and source</th>
          </tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
      </table>
    </scroll-table>`;
}
