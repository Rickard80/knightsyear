import { includeIf } from '../text.mjs';
import { button, escape as h, numberField, option } from './markup.mjs';

export function identityFields(knightObj, birthYearMax) {
  const birthYear = includeIf(birthYearMax, () => numberField({
    label:'Birth year', name:'birthYear', value:knightObj.birthYear, attributes:`min="1" max="${birthYearMax}" step="1"`
  }));
  return `
    <div class="form-pair${includeIf(birthYear, ' knight-identity-row')}">
      <label class="field"><span>Title</span><select name="title">${['Sir','Lady'].map((name) => option(name, knightObj.title)).join('')}</select></label>
      <label class="field"><span>First name</span><input name="firstName" maxlength="60" pattern=".*\\S.*" required value="${h(knightObj.firstName)}" placeholder="e.g. Gawain"></label>
      ${birthYear}
    </div>`;
}

export function statusFields(statusStr, legendStr = '') {
  return `<fieldset>${includeIf(legendStr, `<legend>${h(legendStr)}</legend>`)}<div class="radio-pair">${[['Knight','A knight of a lord’s household.'],['Landed','A knight who holds land, such as a manor, with its income and obligations.']].map(([value, text]) =>
      `<label class="option"><input type="radio" name="status" value="${value}"${includeIf(value === statusStr, ' checked')}><span class="option-text">${value}<small>${text}</small></span></label>`).join('')}</div></fieldset>`;
}

export function knightForm() {
  return `<h2>Create your knight</h2><form class="stack" data-form="create-knight">${identityFields({ title:'Sir', firstName:'' })}${statusFields('Landed')}<div class="actions">${button('Import knight','import-knight','secondary')}<button type="submit" class="button">Create knight</button></div></form>`;
}
