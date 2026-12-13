import { includeMarkupIf } from '../text.mjs';
import { tables } from '../domain/tables.mjs';

export function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

export function hiddenAttribute(isHidden) {
  return includeMarkupIf(isHidden, ' hidden');
}

export function disabledAttribute(isDisabled) {
  return includeMarkupIf(isDisabled, ' disabled');
}

export function checkedAttribute(isChecked) {
  return includeMarkupIf(isChecked, ' checked');
}

export function openAttribute(isOpen) {
  return includeMarkupIf(isOpen, ' open');
}

export function requiredAttribute(isRequired) {
  return includeMarkupIf(isRequired, ' required');
}

export function birthYearAttributes({ year, isRequired = false }) {
  return `min="1"${includeMarkupIf(year, ` max="${escape(year)}"`)} step="1"${requiredAttribute(isRequired)}`;
}

export function tableMarkup(tableObj) {
  const captionMarkup = `<caption>${escape(tableObj.title)}</caption>`;
  const headingsMarkup = tableObj.headings.map((heading) => `<th scope="col">${escape(heading)}</th>`).join('');
  const rowsMarkup = tableObj.rows.map(([first, ...cells]) => {
    const cellsMarkup = cells.map((cell) => `<td>${escape(cell)}</td>`).join('');
    return `<tr><th scope="row">${escape(first)}</th>${cellsMarkup}</tr>`;
  }).join('');
  return `
    <div class="table-wrap">
      <table>
        ${captionMarkup}
        <thead>
          <tr>${headingsMarkup}</tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
      </table>
    </div>`;
}

export const button = (labelStr, actionStr, styleStr = '') => `<button type="button" class="button ${styleStr}" data-action="${actionStr}">${escape(labelStr)}</button>`;
export const option = (valueStr, current, labelStr = valueStr) => `<option value="${escape(valueStr)}"${includeMarkupIf(valueStr === current, ' selected')}>${escape(labelStr)}</option>`;
const NO_INPUT_ATTRIBUTES = '';
export const numberField = ({ label:labelStr, name:nameStr, value, attributes:attributesStr = NO_INPUT_ATTRIBUTES }) => `
  <label class="field">
    <span>${escape(labelStr)}</span>
    <input type="number" name="${escape(nameStr)}" value="${escape(value)}" ${attributesStr}>
  </label>`;

export function selectField({ label:labelStr, name:nameStr, options:optionsArr, selected:selectedStr, isRequired = false }) {
  const choices = optionsArr.map(([valueStr, textStr]) => option(valueStr, selectedStr, textStr)).join('');
  return `
    <label class="field">
      <span>${escape(labelStr)}</span>
      <select name="${escape(nameStr)}"${requiredAttribute(isRequired)}>${choices}</select>
    </label>`;
}

export function checkbox(labelStr, nameStr, checked) {
  return `
    <label class="tick">
      <input type="checkbox" name="${escape(nameStr)}"${checkedAttribute(checked)}>
      <span>${escape(labelStr)}</span>
    </label>`;
}
export const tableRoute = (idStr, stepStr) => 'tables/' + encodeURIComponent(idStr) + includeMarkupIf(stepStr, () => '/' + encodeURIComponent(stepStr));
export const tableLink = (idStr, textStr, stepStr) =>
  `<a href="#${tableRoute(idStr, stepStr)}">${escape(textStr || tables[idStr].title)}</a>`;
const namedTables = { summer:'Solo', yearly:'Yearly' };
export const tableLabel = (idStr) => 'Table ' + (namedTables[idStr] ?? idStr);
export const switchYearLink = (year, labelStr = 'Campaign year ' + year) =>
  `<a href="#play/new" aria-label="Switch year, campaign year ${escape(year)}">${escape(labelStr)}</a>`;
export const targetId = (spec) => typeof spec === 'object' ? spec.id : String(spec);

const motifs = Object.freeze({
  wheel: ['yearly','34','luck'],
  birds: ['35','36','27','kin','kin-survival'],
  stag: ['phase-cover'],
  rider: ['summer','3','4'],
  rosette: ['10','40','41','42','44','deed-judge'],
  hounds: ['11','20','26'],
  cross: ['31'],
  arch: ['1','2','22','manor'],
  serpent: ['13','38','46','50','affair-year'],
  comet: ['37'],
  goblet: ['16','17'],
  tower: ['18','23','24'],
  lances: ['15','19','21','25','28','32','victory-skirmish','victory-hideout','victory-reward'],
  rings: ['43','45','48','49'],
  broken: ['6','7','8','39','47','51','52','age'],
  coins: ['9','14'],
  scroll: ['5','12'],
  spurs: ['29']
});
const motifByTable = new Map(Object.entries(motifs).flatMap(([motif, ids]) => ids.map((id) => [id, motif])));

export function folioOrnament(idStr, variantStr = '') {
  const motif = motifByTable.get(String(idStr));
  if (!motif) throw new Error('Missing chapter ornament for ' + idStr);
  return ornamentMarkup(motif, variantStr);
}

export function ornamentMarkup(motifStr, variantStr = '', accentStr = '') {
  const sealMarkup = includeMarkupIf(accentStr, `<span class="folio-seal" data-motif="${escape(accentStr)}"></span>`);
  return `<span class="folio-ornament${includeMarkupIf(variantStr === 'mini', ' mini')}" data-motif="${escape(motifStr)}" aria-hidden="true">${sealMarkup}</span>`;
}

const pageMotifs = Object.freeze({
  play: 'stag',
  reference: 'scroll',
  knight: 'rider',
  tables: 'arch',
  events: 'wheel'
});

export const yearCoverMarkup = (optionsObj) => coverMarkup({ ...optionsObj, yearOnly:true });

export function coverMarkup({ title: titleStr, page: pageStr, motif: motifStr, table: tableStr,
  label: labelStr = '', kickerMarkup: kickerStr, headingId: idStr = '', year, yearOnly = false }) {
  const artwork = tableStr ? tableArtwork(tableStr) : motifStr || pageMotifs[pageStr];
  const yearLinkMarkup = includeMarkupIf(yearOnly && year != null, () => switchYearLink(year));
  const label = yearOnly ? yearLinkMarkup : escape(labelStr);
  const kicker = kickerStr ?? includeMarkupIf(label, `<p class="kicker">${label}</p>`);
  const heading = `<h1${includeMarkupIf(idStr, ` id="${escape(idStr)}"`)} tabindex="-1">${escape(titleStr)}</h1>`;
  const cover = `<page-cover data-ornaments="${escape(artwork)}">${kicker}${includeMarkupIf(!yearOnly, heading)}</page-cover>`;
  return yearOnly ? `<header class="year-cover-heading">${cover}${heading}</header>` : cover;
}

function tableArtwork(idStr) {
  const motif = motifByTable.get(idStr);
  const accents = Object.keys(motifs).filter((nameStr) => nameStr !== motif);
  const accent = accents[motifs[motif].indexOf(idStr)];
  return motif + ' ' + accent;
}
