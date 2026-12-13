import { includeMarkupIf } from '../../utils/text.mjs';
import { birthYearAttributes, button, checkedAttribute, escape as h, numberField, option } from './markup.mjs';

export function identityFields(knightObj, birthYearMax) {
  const birthYearMarkup = includeMarkupIf(birthYearMax, () => numberField({
    label:'Birth year', name:'birthYear', value:knightObj.birthYear, attributes:birthYearAttributes({ year:birthYearMax })
  }));
  const titleOptionsMarkup = ['Sir','Lady'].map((name) => option(name, knightObj.title)).join('');
  return `
    <div class="form-pair${includeMarkupIf(birthYearMax, ' knight-identity-row')}">
      <label class="field">
        <span>Title</span>
        <select name="title">${titleOptionsMarkup}</select>
      </label>
      <label class="field">
        <span>First name</span>
        <input name="firstName" maxlength="60" pattern=".*\\S.*" required value="${h(knightObj.firstName)}" placeholder="e.g. Gawain">
      </label>
      ${birthYearMarkup}
    </div>`;
}

export function statusFields(statusStr, legendStr = '') {
  const legendMarkup = includeMarkupIf(legendStr, `<legend>${h(legendStr)}</legend>`);
  const statuses = [
    ['Knight', 'A knight of a lord’s household.'],
    ['Landed', 'A knight who holds land, such as a manor, with its income and obligations.']
  ];
  const optionsMarkup = statuses.map(([value, text]) =>
    `
      <label class="option">
        <input type="radio" name="status" value="${value}"${checkedAttribute(value === statusStr)}>
        <span class="option-text">${value}<small>${text}</small></span>
      </label>`
  ).join('');
  return `<fieldset>${legendMarkup}<div class="radio-pair">${optionsMarkup}</div></fieldset>`;
}

export function knightForm() {
  const identityMarkup = identityFields({ title:'Sir', firstName:'' });
  const statusMarkup = statusFields('Landed');
  const actionsMarkup = `
    <div class="actions">
      ${button('Import knight','import-knight','secondary')}
      <button type="submit" class="button">Create knight</button>
    </div>`;
  return `
    <h2>Create your knight</h2>
    <form class="stack" data-form="create-knight">
      ${identityMarkup}
      ${statusMarkup}
      ${actionsMarkup}
    </form>`;
}
