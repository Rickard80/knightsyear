import { includeMarkupIf } from '../../utils/text.mjs';
import { describeModifier } from '../../domain/roll-modifiers.mjs';
import { tables } from '../../domain/tables.mjs';
import { escape as h, coverMarkup, tableLabel, tableLink, tableRoute } from './markup.mjs';
import { outcomeMarkup, variantSteps } from './outcome-markup.mjs';
import { navigationIcon, referencePaging } from './table-catalog.mjs';

function tableSteps(tableObj) {
  return [...variantSteps(tableObj, ''), ...Object.entries(tableObj.steps).filter(([, step]) => !step.retired).flatMap(([name, step]) =>
    variantSteps(step, name.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()))
      .map(([title, variant], index) => [title, variant, index === 0 ? tableRoute(tableObj.id, name) : undefined])
  )];
}

export function referenceDetails(tableObj, showPaging) {
  const source = tables[tableObj.sourceId] || tableObj;
  const headerMarkup = referenceHeader({ title:tableObj.title, tableId:tableObj.id, showPaging });
  const noteMarkup = includeMarkupIf(tableObj.note, `<p class="notice">${h(tableObj.note)}</p>`);
  const stepsMarkup = referenceSteps(tableObj);
  return tableDetails(headerMarkup + noteMarkup + stepsMarkup,
    `data-reference="${h(tableObj.id)}" data-index-reference="${h(source.id)}"`);
}

export function tableDetails(contentStr, attributesStr) {
  return `
    <table-details class="reading-width surface" id="reference-detail" role="region" aria-labelledby="reference-title" ${attributesStr}>
      ${contentStr}
    </table-details>`;
}

export function referenceSteps(tableObj) {
  const stepsMarkup = tableSteps(tableObj).map(([name, step, anchor]) => referenceStep({ name, step, anchor })).join('');
  return `<table-steps class="stack">${stepsMarkup}</table-steps>`;
}

export function referenceHeader({ title, tableId, showPaging = false, sandboxYear }) {
  const indexId = tables[tableId].sourceId || tableId;
  const label = tableLabel(indexId) + includeMarkupIf(sandboxYear, ` · Year ${sandboxYear}`);
  const kickerMarkup = showPaging ? referencePaging(indexId, label, sandboxYear ? 'sandbox' : 'tables') : undefined;
  const tableCoverMarkup = coverMarkup({ title, table:tableId, label, kickerMarkup, headingId:'reference-title' });
  const back = `<button type="button" class="reference-control reference-back" data-action="back-from-reference" aria-label="Back" title="Back">${navigationIcon('M19 12H5m7-7-7 7 7 7')}</button>`;
  return `<table-header>${tableCoverMarkup}${back}</table-header>`;
}

function referenceStep({ name:nameStr, step:stepObj, anchor:anchorStr }) {
  const rows = [...(stepObj.rows || []), ...(stepObj.special || [])];
  const headingAttributes = includeMarkupIf(anchorStr, ` id="${h(anchorStr)}" tabindex="-1"`);
  const headingMarkup = includeMarkupIf(nameStr, `<h3${headingAttributes}>${h(nameStr)}</h3>`);
  const notesMarkup = rollNotes(stepObj);
  const instructionsMarkup = includeMarkupIf(stepObj.instruction, `<p>${h(stepObj.instruction)}</p>`);
  const followupsMarkup = stepFollowups(stepObj);
  const rowsMarkup = includeMarkupIf(rows.length, () => referenceRows(rows));
  return `<table-step>${headingMarkup}${notesMarkup}${instructionsMarkup}${followupsMarkup}${rowsMarkup}</table-step>`;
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
    <scroll-table>
      <table>
        <thead>
          <tr>
            <th scope="col">Roll or choice</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
      </table>
    </scroll-table>`;
}
