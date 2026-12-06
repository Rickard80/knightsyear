import { button, escape as h, option } from './markup.mjs';

export function identityFields(knightObj) {
  return '<div class="form-pair"><label class="field"><span>Title</span><select name="title">' + ['Sir','Lady'].map((name) => option(name, knightObj.title)).join('') +
    `</select></label><label class="field"><span>First name</span><input class="input" name="firstName" maxlength="60" pattern=".*\\S.*" required value="${h(knightObj.firstName)}" placeholder="e.g. Gawain"></label></div>`;
}

export function statusFields(statusStr, legendStr = '') {
  return '<fieldset>' + (legendStr ? '<legend>' + h(legendStr) + '</legend>' : '') + '<div class="radio-pair">' +
    [['Knight','A knight of a lord’s household.'],['Landed','A knight who holds land, such as a manor, with its income and obligations.']].map(([value, text]) =>
      '<label class="option"><input type="radio" name="status" value="' + value + '"' + (value === statusStr ? ' checked' : '') + '><span class="option-text">' +
      value + '<small>' + text + '</small></span></label>').join('') + '</div></fieldset>';
}

export function knightForm() {
  return '<h2>Create your knight</h2>' +
    '<form class="form-stack" data-form="create-knight">' + identityFields({ title:'Sir', firstName:'' }) + statusFields('Landed') +
    '<div class="actions">' + button('Import knight','import-knight','secondary') +
    '<button type="submit" class="button">Create knight</button></div></form>';
}
