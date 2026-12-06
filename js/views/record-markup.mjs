import { abilityDisplayName, tables } from '../domain/tables.mjs';
import { describeEffect } from '../domain/playbook.mjs';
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
  return '<datalist id="known-abilities">' + [...known].sort().map((name) => '<option value="' + h(name) + '"></option>').join('') + '</datalist>';
}

export function historyMarkup(entriesArr) {
  if (!entriesArr.length) return '<p class="caption">No changes recorded yet.</p>';
  return '<div class="table-wrap"><table><thead><tr><th scope="col">Change</th><th scope="col">Year and source</th></tr></thead><tbody>' + entriesArr.map((entry) =>
    '<tr><td>' + '<span class="break-text">' + h(describeEffect({ ...entry, label:abilityDisplayName(entry.label) })) + '</span><small class="hint">' +
    (entry.kind === 'Check' ? 'Experience check' : h(entry.kind)) + '</small></td><td>' +
    '<button type="button" class="text-button" data-resume-year="' + h(entry.year) + '" aria-label="Open campaign year ' + h(entry.year) +
    ' in Play">' + h(entry.year) + '</button> · ' + h(entry.table) +
    '<div class="caption history-result">' + h(entry.result) + '</div></td></tr>').join('') + '</tbody></table></div>';
}
