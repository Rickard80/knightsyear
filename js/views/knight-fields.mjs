import { escape as h, option } from './markup.mjs';

export function identityFields(knightObj) {
  return '<div class="form-pair"><label class="field"><span>Title</span><select name="title">' + ['Sir','Lady'].map((name) => option(name, knightObj.title)).join('') +
    '</select></label><label class="field"><span>First name</span><input class="input" name="firstName" maxlength="60" required value="' + h(knightObj.firstName) + '" placeholder="e.g. Gawain"></label></div>';
}

export function statusFields(statusStr) {
  return '<fieldset><legend>Status</legend><div class="radio-pair">' +
    [['Knight','An unlanded knight, such as a member of a lord’s household.'],['Landed','A knight who holds land, such as a manor, with its income and obligations.']].map(([value, text]) =>
      '<label class="option"><input type="radio" name="status" value="' + value + '"' + (value === statusStr ? ' checked' : '') + '><span class="option-text">' +
      value + '<small>' + text + '</small></span></label>').join('') + '</div></fieldset>';
}

export function knightForm() {
  return '<h2>Create your knight</h2>' +
    '<form class="form-stack" data-form="create-knight">' + identityFields({ title:'Sir', firstName:'' }) + statusFields('Landed') +
    '<button type="submit" class="button wide">Create knight</button></form>';
}
