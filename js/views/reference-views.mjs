import { includeMarkupIf } from '../text.mjs';
import { describeModifier } from '../domain/roll-modifiers.mjs';
import { SANDBOX_BIRTH_YEAR, SANDBOX_YEAR } from '../domain/playbook.mjs';
import { tables } from '../domain/tables.mjs';
import { statusFields } from './knight-fields.mjs';
import { escape as h, folioOrnament, coverMarkup, tableLabel, tableLink, tableRoute } from './markup.mjs';
import { outcomeMarkup, variantSteps } from './outcome-markup.mjs';

const tableNumber = (idStr) => /^\d+$/.test(idStr) ? Number(idStr) : undefined;
const indexLabels = { summer:'Solo', yearly:'Events' };

const visibleTables = Object.values(tables).filter((table) => !table.helper)
  .sort((first, second) => (tableNumber(first.id) ?? 0) - (tableNumber(second.id) ?? 0));
const tableGroups = [visibleTables.filter((table) => !isSoloTable(table)), visibleTables.filter(isSoloTable)];
const references = tableGroups.flat();

function isSoloTable(tableObj) {
  const number = tableNumber(tableObj.id);
  return tableObj.id === 'summer' || (number >= 1 && number <= 32);
}

export function referenceView(idStr = '', { showPaging = false } = {}) {
  if (Object.hasOwn(tables, idStr) && !tables[idStr].retired) return referenceDetails(tables[idStr], showPaging);
  return tableIndexView();
}

export function sandboxIndexView(statusStr) {
  const controlsMarkup = `<div class="sandbox-status reading-width">${statusFields(statusStr)}</div>`;
  return tableIndexView({ page:'sandbox', title:'Sandbox', description:
    'Play in ' + SANDBOX_YEAR + ' as a knight born in ' + SANDBOX_BIRTH_YEAR + '. Skills, Traits, and Passions start at 10. Sandbox progress resets when you reload.',
    controls:controlsMarkup });
}

export function tableIndexView({ title = 'Table Index', description = '', page = 'tables', controls = '' } = {}) {
  const indexCoverMarkup = coverMarkup({ page:'tables', title });
  const descriptionMarkup = includeMarkupIf(description, `<p class="center muted text-small">${h(description)}</p>`);
  const gridsMarkup = tableGroups.map((group) => {
    const buttonsMarkup = group.map(referenceButton).join('');
    return `<div class="reference-grid">${buttonsMarkup}</div>`;
  }).join('');
  return `
    ${indexCoverMarkup}
    ${descriptionMarkup}
    ${controls}
    <div class="stack reference-groups" id="reference-grid" data-index-page="${h(page)}">${gridsMarkup}</div>`;
}

export function sandboxTable(tableIdStr) {
  const stepsMarkup = referenceSteps(tables[tableIdStr]);
  return `<div class="sandbox-table reading-width surface" data-table="${h(tableIdStr)}">${stepsMarkup}</div>`;
}

function referenceButton(tableObj) {
  const label = indexLabels[tableObj.id] ?? tableLabel(tableObj.id);
  return `
    <button type="button" class="reference-button${includeMarkupIf(isSoloTable(tableObj), ' blue')}" id="reference-button-${h(tableObj.id)}" data-reference="${h(tableObj.id)}">
      ${folioOrnament(tableObj.id, 'mini')}
      <span class="reference-label break-text"><span>${h(tableObj.title)}</span><span class="mono-label muted">${h(label)}</span></span>
    </button>`;
}

const navigationIcon = (pathStr) => `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="${pathStr}"/>
  </svg>`;

function referencePaging(indexIdStr, labelStr, pageStr) {
  const index = references.findIndex((table) => table.id === indexIdStr);
  if (index < 0) return undefined;
  const count = references.length;
  const link = (labelStr, tableObj, pathStr) => {
    const label = h(labelStr + ' table, ' + tableObj.title);
    return `<a class="reference-control" data-reference-page href="#${pageStr}/${encodeURIComponent(tableObj.id)}" aria-label="${label}" title="${label}">${navigationIcon(pathStr)}</a>`;
  };
  const previousLinkMarkup = link('Previous', references[(index + count - 1) % count], 'm15 6-6 6 6 6');
  const nextLinkMarkup = link('Next', references[(index + 1) % count], 'm9 6 6 6-6 6');
  return `
    <nav class="reference-paging align-center" aria-label="Table paging">
      ${previousLinkMarkup}
      <p class="kicker">${h(labelStr)}</p>
      ${nextLinkMarkup}
    </nav>`;
}

function tableSteps(tableObj) {
  return [...variantSteps(tableObj, ''), ...Object.entries(tableObj.steps).filter(([, step]) => !step.retired).flatMap(([name, step]) =>
    variantSteps(step, name.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()))
      .map(([title, variant], index) => [title, variant, index === 0 ? tableRoute(tableObj.id, name) : undefined])
  )];
}

function referenceDetails(tableObj, showPaging) {
  const source = tables[tableObj.sourceId] || tableObj;
  const headerMarkup = referenceHeader({ title:tableObj.title, tableId:tableObj.id, showPaging });
  const noteMarkup = includeMarkupIf(tableObj.note, `<p class="notice">${h(tableObj.note)}</p>`);
  const stepsMarkup = referenceSteps(tableObj);
  return `
    <section class="reading-width surface" id="reference-detail" data-reference="${h(tableObj.id)}" data-index-reference="${h(source.id)}" aria-labelledby="reference-title">
      ${headerMarkup}
      ${noteMarkup}
      ${stepsMarkup}
    </section>`;
}

function referenceSteps(tableObj) {
  const stepsMarkup = tableSteps(tableObj).map(([name, step, anchor]) => referenceStep({ name, step, anchor })).join('');
  return `<div class="index-steps stack">${stepsMarkup}</div>`;
}

export function referenceHeader({ title, tableId, showPaging = false, sandboxYear }) {
  const indexId = tables[tableId].sourceId || tableId;
  const label = tableLabel(indexId) + includeMarkupIf(sandboxYear, ' · Year ' + sandboxYear);
  const kickerMarkup = showPaging ? referencePaging(indexId, label, sandboxYear ? 'sandbox' : 'tables') : undefined;
  const tableCoverMarkup = coverMarkup({ title, table:tableId, label, kickerMarkup, headingId:'reference-title' });
  const back = `<button type="button" class="reference-control reference-back" data-action="back-from-reference" aria-label="Back" title="Back">${navigationIcon('M19 12H5m7-7-7 7 7 7')}</button>`;
  return `<header class="reference-header">${tableCoverMarkup}${back}</header>`;
}

function referenceStep({ name:nameStr, step:stepObj, anchor:anchorStr }) {
  const rows = [...(stepObj.rows || []), ...(stepObj.special || [])];
  const headingAttributes = includeMarkupIf(anchorStr, ' id="' + h(anchorStr) + '" tabindex="-1"');
  const headingMarkup = includeMarkupIf(nameStr, `<h3${headingAttributes}>${h(nameStr)}</h3>`);
  const notesMarkup = rollNotes(stepObj);
  const instructionsMarkup = includeMarkupIf(stepObj.instruction, `<p>${h(stepObj.instruction)}</p>`);
  const followupsMarkup = stepFollowups(stepObj);
  const rowsMarkup = includeMarkupIf(rows.length, () => referenceRows(rows));
  return `<div>${headingMarkup}${notesMarkup}${instructionsMarkup}${followupsMarkup}${rowsMarkup}</div>`;
}

function rollNotes(stepObj) {
  const notes = [stepObj.die && 'Roll ' + (stepObj.count || 1) + 'd' + stepObj.die, describeModifier(stepObj.modifier),
    stepObj.abilities?.join(' · '), stepObj.critical && '+' + stepObj.critical + ' Glory per critical'].filter(Boolean);
  return includeMarkupIf(notes.length, `<p class="muted text-small">${notes.map(h).join(' · ')}</p>`);
}

function stepFollowups(stepObj) {
  const notes = [
    stepObj.fumble && 'On a fumble, open ' + tableLink(stepObj.fumble) + '.',
    stepObj.criticalNext && 'On a critical, open ' + tableLink(stepObj.criticalNext) + '.',
    stepObj.target && 'Draw possible results from ' + tableLink(stepObj.target) + '.',
    stepObj.alternative && 'GM choice uses the choice rows below.'
  ].filter(Boolean);
  return includeMarkupIf(notes.length, `<p class="muted text-small">${notes.join(' ')}</p>`);
}

function referenceRows(rowsArr) {
  const rowsMarkup = rowsArr.map(([label, entry]) => `<tr><td>${h(label)}</td><td>${outcomeMarkup(entry)}</td></tr>`).join('');
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Roll or choice</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
      </table>
    </div>`;
}
