import { eventIds, tables } from '../domain/tables.mjs';
import { escape as h, folioOrnament, folioSource, tableLink } from '../views/markup.mjs';
import { onward, outcomeMarkup, variantSteps } from '../views/outcome-markup.mjs';

class BranchTree extends HTMLElement {
  connectedCallback() {
    if (!this.hasChildNodes()) {
      this.innerHTML = eventIds.map((idStr) => branchTable({ id:idStr }, [])).join('');
    }
    this.addEventListener('toggle', this.onToggle, true);
  }

  disconnectedCallback() {
    this.removeEventListener('toggle', this.onToggle, true);
  }

  onToggle(eventObj) {
    const details = eventObj.target;
    if (details.open && details.matches('.branch-card')) expandBranch(details);
  }
}

customElements.define('branch-tree', BranchTree);

const expandedBranches = new WeakSet();

function branchTable(spec, ancestorsArr) {
  const { id, step } = typeof spec === 'object' ? spec : { id: String(spec) };
  const table = tables[id];
  const title = table.title + (step ? ' · ' + step.replaceAll('-', ' ') : '');
  const key = id + '/' + (step || '');
  if (ancestorsArr.includes(key)) {
    return '<p class="caption">' + (table.helper ? h(title) : tableLink(id, title)) + ' · Returns to a table in this branch.</p>';
  }
  return '<details class="branch-card" data-id="' + h(id) + '" data-step="' + h(step) + '" data-path="' + h(ancestorsArr.join('|')) + '"><summary>' +
    '<span class="folio-summary">' + folioOrnament(id,'mini') + h(title) +
    '</span></summary><div class="details-body" data-branch-body></div></details>';
}

function expandBranch(details) {
  if (expandedBranches.has(details)) return;
  const { id, step, path } = details.dataset;
  const table = tables[id];
  const trail = [...path.split('|').filter(Boolean), id + '/' + step];
  const data = step ? table.steps[step] : table;
  const source = table.helper ? h(folioSource(table)) : tableLink(id, folioSource(table));
  const body = details.querySelector(':scope > [data-branch-body]');
  body.innerHTML = '<p class="caption">' + source + '</p>' +
    variantSteps(data, '').map(([name, variant]) => branchVariant(name, variant, trail)).join('');
  expandedBranches.add(details);
}

function branchVariant(nameStr, variantObj, trailArr) {
  const { instruction, fumble, criticalNext, alternative, target } = variantObj;
  const followups = [fumble, criticalNext, alternative, target].filter(Boolean);
  const rows = [...(variantObj.rows || []), ...(variantObj.special || [])];
  return (nameStr ? '<h3>' + h(nameStr) + '</h3>' : '') +
    (instruction ? '<p>' + h(instruction) + '</p>' : '') + poolNotes(variantObj) +
    followups.map((spec) => '<div class="branch-nodes">' + branchTable(spec, trailArr) + '</div>').join('') +
    '<div class="branch-nodes">' + rows.map(([key, entry]) => branchResult({ key, entry, trail:trailArr })).join('') + '</div>';
}

function poolNotes(variantObj) {
  if (variantObj.type !== 'pool') return '';
  return '<p class="caption">' +
    (variantObj.awardSuccess === false ? '' : 'Experience check per qualifying success. ') +
    (variantObj.critical ? 'Critical · +' + variantObj.critical + ' Glory. ' : '') +
    (variantObj.failPenalty ? 'Failure · Negative shield to adjudicate.' : '') + '</p>';
}

function branchResult({ key:keyStr, entry:entryObj, trail:trailArr }) {
  const next = onward(entryObj);
  const contingencies = entryObj.next.flatMap((spec) => {
    const followup = spec.context?.followOnResult;
    return [...(followup?.onWin || []), ...(followup?.onLoss || [])];
  });
  const branches = [...next, ...contingencies];
  return '<details><summary>' + h(keyStr) + ' · ' + h(entryObj.text) + '</summary><div class="details-body">' +
    outcomeMarkup(entryObj, (idStr) => tables[idStr]?.helper ? h(tables[idStr].title) : tableLink(idStr)) +
    branchEnding(entryObj, next.length > 0) +
    (branches.length ? '<div class="branch-nodes">' + branches.map((spec) => branchTable(spec, trailArr)).join('') + '</div>' : '') +
    '</div></details>';
}

function branchEnding(entryObj, hasNext) {
  if (entryObj.end) return '<p class="caption">Ends the current event after any required follow-up.</p>';
  return hasNext ? '' : '<p class="caption">This result ends the branch.</p>';
}
