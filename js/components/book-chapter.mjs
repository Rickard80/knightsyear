import { ability, abilityKind, tables } from '../domain/tables.mjs';
import { abilityRoll, preview, statusModifier, stepFor } from '../domain/playbook.mjs';
import { eventResultMarkup, eventRollText, eventTitle } from '../views/event-result.mjs';
import { button, escape as h, numberField, option, switchYearLink, tableLabel, tableLink, yearCoverMarkup } from '../views/markup.mjs';
import { trace } from '../platform/trace.mjs';
import { diceEntryMarkup, rollText } from './dice-entry.mjs';

const secondary = 'secondary';
const specialAbilities = {
  'Lance/Spear': ['Lance','Spear'], 'Spear/Bow': ['Spear','Bow'],
  'Dance/Play/Sing': ['Dancing','Play (Instrument)','Singing'], Weapon: [], Long: [], Short: []
};

export class BookChapter extends HTMLElement {
  configure(modelObj) {
    this.model = modelObj;
    this.submission = modelObj.chapter.pending || null;
    this.editing = !!this.submission && !!modelObj.chapter.resolved;
    this.alternative = !!this.submission?.alternative;
    this.entrySnapshot = null;
    this.candidate = null;
    this.render();
    return this;
  }

  connectedCallback() {
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    this.addEventListener('click', (eventObj) => this.onClick(eventObj), { signal });
    this.addEventListener('submit', (eventObj) => this.onSubmit(eventObj), { signal });
    this.addEventListener('input', (eventObj) => this.onInput(eventObj), { signal });
    this.addEventListener('change', (eventObj) => this.onChange(eventObj), { signal });
  }

  disconnectedCallback() { this.listeners.abort(); }

  render() {
    const { chapter, heading } = this.model;
    const title = eventTitle(chapter, this.submission || chapter.resolved?.submission);
    this.innerHTML = (heading ? heading(title) : this.chapterHeading(title)) +
      (chapter.context.instruction ? '<p class="notice">' + h(chapter.context.instruction) + '</p>' : '') +
      this.chapterBody() + '<p class="error" data-error role="alert" hidden></p><div data-resolution></div>';
    if (this.submission) this.showResultDetails();
  }

  chapterHeading(titleStr) {
    const { chapter, year } = this.model;
    const table = tables[chapter.id];
    const tableId = table.sourceId || chapter.id;
    const yearLink = year == null ? '' : switchYearLink(year);
    const reference = table.retired && !table.sourceId ? '' : tableLink(tableId, tableLabel(tableId));
    const kickerMarkup = '<p class="kicker">' + [yearLink, reference].filter(Boolean).join(' · ') + '</p>';
    return yearCoverMarkup({ title:titleStr, table:chapter.id, kickerMarkup });
  }

  chapterBody() {
    const { chapter, knight } = this.model;
    if (this.submission) return '';
    if (chapter.resolved && !this.editing) return this.resolvedMarkup(chapter.resolved);

    const snapshot = this.entrySnapshot || (this.editing ? chapter.resolved?.submission : null);
    const isAlternative = this.alternative || (!this.editing && chapter.resolved?.submission.alternative);
    const original = stepFor(chapter, undefined, isAlternative);
    const variant = snapshot?.variant || chapter.resolved?.submission.variant || (original.type === 'context' ? knight[original.field] : '');
    const step = stepFor(chapter, variant, isAlternative);
    return this.entryMarkup({ original, step, variant, snapshot });
  }

  resolvedMarkup(resolvedObj) {
    return '<section class="result-box" aria-label="Result">' + eventResultMarkup(resolvedObj) +
      '</section><div class="actions">' + button('Continue', 'next') +
      button('Change result', 'edit', secondary) + '</div>';
  }

  entryMarkup({ original, step, variant, snapshot }) {
    const table = tables[this.model.chapter.id];
    const canChoose = step.type === 'manual' || step.type === 'choice';
    return '<form class="form-stack" data-form="action" data-variant="' + h(variant) + '">' +
      (original.type === 'context' ? '<label class="field"><span>Situation</span><select name="variant">' + Object.keys(original.variants).map((name) => option(name, variant)).join('') + '</select></label>' : '') +
      '<div data-controls>' + this.controls(step, snapshot) + '</div>' +
      '<div class="actions compact"><button class="button' + (canChoose ? '' : ' secondary') + '" data-submit-roll type="submit">' +
      h(actionLabel(step)) + '</button>' +
      (this.editing ? button('Cancel change', 'cancel', secondary) : '') + '</div>' +
      (table.note ? '<details><summary>Table notes</summary><div class="details-body">' + h(table.note) + '</div></details>' : '') +
      '</form>';
  }

  controls(stepObj, snapshotObj) {
    const instruction = stepObj.instruction || (stepObj.type === 'ability' ? 'Use the saved ability score and roll a d20.' : '');
    return (instruction ? '<p>' + h(instruction) + '</p>' : '') + this.entryFields(stepObj, snapshotObj);
  }

  entryFields(stepObj, snapshotObj) {
    if (stepObj.type === 'die' || stepObj.type === 'sample') return this.tableDiceFields(stepObj, snapshotObj);
    if (stepObj.type === 'choice' || stepObj.type === 'manual') return this.choiceFields(stepObj, snapshotObj);
    if (stepObj.type !== 'ability' && stepObj.type !== 'pool') return '';

    const cards = Array.from({ length:stepObj.rollsAllowed || 1 }, (_, index) =>
      this.abilityCard(stepObj, index, snapshotObj?.rolls?.[index])).join('');
    const batch = stepObj.rollsAllowed > 1 ? button('Roll all abilities', 'roll-all') + '<p class="hint">' + this.scoreSaveHint() + '</p>' : '';
    return cards + batch + (stepObj.type === 'pool' ?
      '<p class="hint">Each success or critical adds 1 to the result row. Criticals and fumbles are recorded separately.</p>' : '');
  }

  tableDiceFields(stepObj, snapshotObj) {
    const { chapter, knight } = this.model;
    const bonus = statusModifier(knight, chapter, stepObj, rollOptions(snapshotObj));
    const gmChoiceLabel = chapter.id === 'summer' ? 'GM chooses solo' : 'GM chooses result';
    return modifierFields({ step:stepObj, chapter, snapshot:snapshotObj }) +
      diceEntryMarkup({ die:stepObj.die, count:stepObj.count, prefix:'face', values:snapshotObj?.faces, bonus }) +
      (stepObj.alternative ? '<div class="actions">' + button(gmChoiceLabel, 'alternative', secondary) + '</div>' : '');
  }

  choiceFields(stepObj, snapshotObj) {
    const { rows } = stepObj;
    const selected = snapshotObj?.key || (rows.length === 1 ? rows[0][0] : '');
    const showTable = stepObj.type === 'choice' && rows.length > 1;
    const control = rows.length === 1 ? '<input type="hidden" name="choice" value="' + h(selected) + '">' : choiceControl(rows, selected, 'Choice');
    return control +
      (this.alternative ? '<div class="actions">' + button('Use dice instead', 'normal', secondary) + '</div>' : '') +
      (showTable ? choicePreview(rows) : '');
  }

  abilityCard(stepObj, index, previousObj) {
    const names = stepObj.abilities;
    const choices = (stepObj.type === 'ability' || stepObj.rollsAllowed !== names.length) ? names : [names[index]];
    const pool = choices.flatMap((name) => specialAbilities[name]?.length ? specialAbilities[name] : [name]);
    const selected = pool.length === 1 ? pool[0] : (previousObj?.name || '');
    const isBatch = stepObj.rollsAllowed > 1;
    return '<fieldset class="ability-card' + (isBatch ? ' ability-card-batch' : '') + '" data-ability-card="' + index + '"><legend>' +
      h(names.length > 1 && pool.length === 1 ? pool[0] : 'Ability ' + (index + 1)) + '</legend>' +
      (pool.length > 1 ? '<label class="field"><span>Ability to use</span><select name="ability' + index + '" required>' + option('', selected, 'Choose an ability') +
        pool.map((name) => option(name, selected)).join('') + '</select></label>' : '<input type="hidden" name="ability' + index + '" value="' + h(selected) + '">') +
      '<div class="ability-card-fields"><div data-score-fields>' + this.scoreFields(selected, index, previousObj?.value, previousObj?.name) + '</div>' +
      '<div class="ability-meta"><div class="small-field">' + numberField('Modifier', 'modifier' + index, previousObj?.modifier ?? this.model.chapter.context.modifier ?? 0, 'required') +
      '</div>' + diceEntryMarkup({ die:20, count:1, prefix:'abilityDie' + index + '-', values:[previousObj?.die], showButton:!isBatch }) +
      '</div></div><p class="hint" data-roll-hint></p></fieldset>';
  }

  scoreFields(nameStr, index, value, previousNameStr) {
    if (!nameStr) return '';
    if (specialAbilities[nameStr]?.length === 0) {
      return '<label class="field"><span>Name the ' + h(nameStr.toLowerCase()) + ' ability</span><input class="input" name="custom' + index + '" list="known-abilities" required maxlength="90" pattern=".*\\S.*" value="' + h(previousNameStr) + '"></label>' +
        '<div data-named-score>' + this.scoreInput(previousNameStr || '', index, value) + '</div>';
    }
    return this.scoreInput(nameStr, index, value);
  }

  scoreInput(nameStr, index, value) {
    const saved = value ?? this.scoreFor(nameStr);
    return '<div class="ability-meta">' + numberField('Saved ' + (nameStr ? abilityKind(nameStr) : 'ability') + ' score' + (nameStr ? ' · ' + nameStr : ''),
      'score' + index, saved ?? '', 'min="0" max="9007199254740991" required data-score="' + index + '"') +
      '<small class="hint">' + this.scoreSaveHint() + '</small></div>';
  }

  scoreSaveHint() {
    if (this.model.startingScore) return 'Valid scores save for this Sandbox event.';
    return this.model.chapter.context.beneficiary ? 'Valid scores save to the heir’s record when entered.' : 'Valid scores save to the knight sheet when entered.';
  }

  scoreFor(nameStr) {
    const { chapter, scores, startingScore } = this.model;
    return scores()[nameStr] ?? (chapter.context.beneficiary ? undefined : startingScore?.(nameStr));
  }

  onInput(eventObj) {
    const input = eventObj.target;
    if (input.closest('[data-resolution]')) {
      if (input.name === 'effectName') {
        const entry = this.candidate.entry;
        const target = input.form.querySelector('[data-named-effect-score]');
        if (target) target.innerHTML = this.namedEffectScore(entry, input.value);
      }
      if (input.name === 'extraKind' || input.name === 'extraLabel') {
        const form = input.form;
        form.querySelector('[data-extra-score]').innerHTML = this.extraScoreField(form.elements.extraKind.value, form.elements.extraLabel.value);
      }
      return;
    }
    if (input.name === 'variant') return;
    this.error('');
    if (['bliss','plunder','beneficiaryStatus'].includes(input.name)) this.updateDiceLabel(input.form);
    const card = input.closest('[data-ability-card]');
    if (!card) return;
    const index = Number(card.dataset.abilityCard);
    if (input.name === 'custom' + index) {
      card.querySelector('[data-named-score]').innerHTML = this.scoreInput(ability(input.value.trim()), index);
    } else if (input.dataset.score !== undefined && input.validity.valid && input.value !== '') {
      const name = this.cardName(card, index);
      if (name) this.emit('score', { name, value: input.valueAsNumber });
    }
    this.updateRollHint(card, index);
  }

  onChange(eventObj) {
    const input = eventObj.target;
    if (input.matches('[data-candidate]')) {
      this.selectCandidate(Number(input.value));
      return;
    }
    if (input.name === 'variant') {
      this.selectSituation(input.form, input.value);
      return;
    }
    const card = input.closest('[data-ability-card]');
    if (card && input.name === 'ability' + card.dataset.abilityCard) {
      const index = Number(card.dataset.abilityCard);
      card.querySelector('[data-score-fields]').innerHTML = this.scoreFields(input.value, index);
      this.updateRollHint(card, index);
    }
  }

  selectSituation(form, variantStr) {
    form.dataset.variant = variantStr;
    const step = stepFor(this.model.chapter, variantStr);
    this.log('situation selected', { situation:variantStr });
    form.querySelector('[data-controls]').innerHTML = this.controls(step);
    const submit = form.querySelector('[data-submit-roll]');
    submit.textContent = actionLabel(step);
    submit.classList.toggle('secondary', step.type !== 'choice' && step.type !== 'manual');
    this.error('');
  }

  cardName(card, index) {
    return ability((card.querySelector('[name="custom' + index + '"]') || card.querySelector('[name="ability' + index + '"]')).value.trim());
  }

  updateRollHint(card, index) {
    const name = this.cardName(card, index);
    const die = card.querySelector('[data-die]').valueAsNumber;
    const modifier = card.querySelector('[name="modifier' + index + '"]').valueAsNumber;
    const value = card.querySelector('[data-score]')?.valueAsNumber;
    const field = card.querySelector('[data-roll-hint]');
    field.textContent = name && Number.isInteger(die) && die >= 1 && die <= 20 && Number.isInteger(value) && Number.isInteger(modifier) ?
      'Target ' + (value + modifier) + ' · ' + abilityRoll(value, modifier, die).outcome : '';
  }

  onClick(eventObj) {
    const control = eventObj.target.closest('button[data-action]');
    if (!control) return;
    switch (control.dataset.action) {
      case 'roll': case 'roll-all': this.rollDigitally(control); break;
      case 'reopen-result': this.reopenResult(); break;
      case 'edit': this.setEditing(true); break;
      case 'cancel': this.setEditing(false); break;
      case 'alternative': this.switchEntryMethod(true); break;
      case 'normal': this.switchEntryMethod(false); break;
      case 'next': this.emit('next'); break;
    }
  }

  reopenResult() {
    this.entrySnapshot = this.editing ? null : this.submission;
    this.submission = null;
    this.editing = false;
    this.alternative = !!this.entrySnapshot?.alternative;
    this.emit('clear-pending');
    this.render();
    this.focusEntry();
  }

  setEditing(isEditing) {
    this.entrySnapshot = null;
    this.editing = isEditing;
    this.alternative = isEditing && !!this.model.chapter.resolved.submission.alternative;
    this.log(isEditing ? 'change result opened' : 'change result canceled');
    this.render();
    if (isEditing) this.focusEntry();
    else this.querySelector('h1')?.focus();
  }

  switchEntryMethod(isAlternative) {
    this.alternative = isAlternative;
    this.entrySnapshot = null;
    this.log('entry method selected', { method:isAlternative ? 'GM choice' : 'dice' });
    this.render();
    this.focusEntry();
  }

  focusEntry() {
    const field = this.querySelector('[data-controls] input:not([type=hidden]), [data-controls] select');
    (field || this.querySelector('[data-submit-roll]'))?.focus();
  }

  rollDigitally(control) {
    const form = control.form;
    const isTableRoll = form.dataset.form === 'action';
    const isBatch = control.dataset.action === 'roll-all';
    if (isTableRoll && !this.canRoll(form)) return;
    if (isBatch && !this.hasDistinctAbilities(form)) {
      this.error('Choose different abilities for the rolls.');
      return;
    }
    const entries = isBatch ? [...form.querySelectorAll('dice-entry')] : [control.closest('dice-entry')];
    const rolled = entries.flatMap((entry) => entry.roll());
    this.log('digital dice rolled', { fields:rolled.map(({ field }) => field), dice:rolled.map(({ sides, value }) => ({ sides, value })) });
    if (isTableRoll && [...form.elements].every((field) => !field.validity || field.validity.valid)) form.requestSubmit();
  }

  canRoll(scope) {
    const invalid = [...scope.querySelectorAll('input:not([data-die]), select')].find((field) => !field.validity.valid);
    if (!invalid) return true;
    this.log('roll needs input', { field:invalid.name, error:invalid.validationMessage });
    invalid.reportValidity();
    return false;
  }

  updateDiceLabel(form) {
    const step = stepFor(this.model.chapter, form.dataset.variant, this.alternative);
    const options = rollOptions(new FormData(form));
    const bonus = statusModifier(this.model.knight, this.model.chapter, step, options);
    form.querySelector('[data-prefix="face"]').textContent = rollText(step.die, step.count, bonus);
  }

  onSubmit(eventObj) {
    eventObj.preventDefault();
    eventObj.stopPropagation();
    const form = eventObj.target;
    try {
      if (form.dataset.form === 'action') this.submitAction(form);
      if (form.dataset.form === 'resolution') this.finish(form);
    } catch (error) {
      this.log('entry error', { form:form.dataset.form, error:error.message });
      this.error(error.message);
    }
  }

  submitAction(form) {
    const { chapter, knight } = this.model;
    const step = stepFor(chapter, form.dataset.variant, this.alternative);
    const submission = this.readSubmission(form, step);
    const result = preview(chapter, knight, submission);
    if (needsResultDetails(result, step) || this.missingAffectedScores(result.entry).length) {
      this.stage(submission, result);
      this.render();
      this.querySelector('[data-resolution] h2').focus();
      return;
    }
    const checks = result.entry.checks.flatMap(({ name, count }) => Array(count).fill(name));
    this.emit('resolve', { submission, resolution:{ awardFields:checks, checks, note:'' } });
  }

  readSubmission(form, stepObj) {
    const values = new FormData(form);
    const submission = { variant:form.dataset.variant, ...(this.alternative ? { alternative:true } : {}) };
    if (stepObj.type === 'die' || stepObj.type === 'sample') {
      return this.readTableRoll(values, stepObj, submission);
    }
    if (stepObj.type === 'ability' || stepObj.type === 'pool') {
      return { ...submission, rolls:this.readAbilityRolls(form, values, stepObj) };
    }
    return { ...submission, key:values.get('choice') };
  }

  readTableRoll(values, stepObj, submissionObj) {
    const { chapter, knight } = this.model;
    const options = rollOptions(values);
    submissionObj.faces = readDice(values, 'face', stepObj.count);
    if (options.beneficiaryStatus) submissionObj.beneficiaryStatus = options.beneficiaryStatus;
    if (stepObj.modifier === 'plunder') submissionObj.plunder = options.plunder;
    if (stepObj.modifier === 'bliss') submissionObj.bliss = options.bliss;
    submissionObj.tableBonus = statusModifier(knight, chapter, stepObj, submissionObj);
    return submissionObj;
  }

  readAbilityRolls(form, values, stepObj) {
    const rolls = Array.from(form.querySelectorAll('[data-ability-card]'), (card, index) => ({
      name:this.cardName(card, index), value:Number(values.get('score' + index)),
      modifier:Number(values.get('modifier' + index)), die:Number(values.get('abilityDie' + index + '-0'))
    }));
    if (stepObj.rollsAllowed > 1 && !this.hasDistinctAbilities(form)) {
      throw new Error('Choose different abilities for the rolls.');
    }
    return rolls;
  }

  hasDistinctAbilities(form) {
    const names = [...form.querySelectorAll('[data-ability-card]')].map((card, index) => this.cardName(card, index).toLowerCase());
    return names.every(Boolean) && new Set(names).size === names.length;
  }

  stage(submissionObj, resultObj) {
    this.submission = submissionObj;
    this.emit('stage', { submission:submissionObj, outcome:{
      roll:resultObj.rollDescription, row:resultObj.label, result:resultObj.entry.text,
      options:resultObj.choices?.map(({ key, entry }) => ({ row:key, result:entry.text }))
    } });
  }

  showResultDetails(resultObj = preview(this.model.chapter, this.model.knight, this.submission)) {
    const { chapter } = this.model;
    const step = stepFor(chapter, this.submission.variant, this.submission.alternative);
    const previous = this.editing && chapter.resolved?.label === resultObj.label ? chapter.resolved.resolution : null;
    const candidates = candidateSelect(resultObj.choices, this.submission.candidate ?? 0, step.type === 'sample');
    const roll = eventRollText(resultObj, this.submission);
    this.candidate = resultObj;
    this.querySelector('[data-resolution]').innerHTML = '<section class="result-box" aria-label="Result"><h2 tabindex="-1">Result</h2>' +
      (roll ? '<p class="quiet">' + h(roll) + '</p>' : '') + candidates +
      (resultObj.entry.text === 'Gamemaster ruling recorded.' ? '' : '<p>' + h(resultObj.entry.text) + '</p>') +
      this.resolutionForm({ entry:resultObj.entry, previous, needsRuling:resultObj.entry.ruling || step.type === 'manual' }) + '</section>';
  }

  selectCandidate(candidate) {
    const submission = { ...this.submission, candidate };
    const result = preview(this.model.chapter, this.model.knight, submission);
    this.stage(submission, result);
    this.showResultDetails(result);
    this.querySelector('[data-candidate]').focus();
  }

  resolutionForm({ entry:entryObj, previous:previousObj, needsRuling }) {
    return '<form class="form-stack" data-form="resolution">' +
      effectFields(entryObj, previousObj, this.affectedScoreFields(entryObj, previousObj)) + awardFields(entryObj.checks, previousObj?.awardFields) +
      (needsRuling ? this.rulingFields(entryObj, previousObj) : '') +
      '<div class="actions compact"><button class="button" type="submit">Record result</button>' +
      button(this.editing ? 'Cancel change' : 'Change entry', 'reopen-result', secondary) + '</div></form>';
  }

  missingAffectedScores(entryObj) {
    const effects = entryObj.nameEffect ? entryObj.effects : [...entryObj.effects, entryObj.dice?.effect];
    const names = new Set(effects.filter((effect) => effect?.kind === 'Ability' && effect.amount <= 0).map(({ label }) => label));
    if (!names.size) return [];
    return [...names].filter((name) => this.scoreFor(name) === undefined);
  }

  affectedScoreFields(entryObj, previousObj) {
    const fixed = this.missingAffectedScores(entryObj).map((name) =>
      numberField(name + ' before this result', 'affected:' + name, '', 'min="0" max="9007199254740991"')).join('');
    const named = entryObj.currentScoreMax === undefined ? '' :
      '<div data-named-effect-score>' + this.namedEffectScore(entryObj, previousObj?.effectName) + '</div>';
    return (fixed ? '<fieldset class="form-stack"><legend>Current ability scores</legend>' + fixed + '</fieldset>' : '') + named;
  }

  namedEffectScore(entryObj, nameStr = '') {
    const name = ability(nameStr.trim());
    if (!name) return '';
    const score = this.scoreFor(name);
    const existing = this.model.chapter.resolved?.effects.filter(({ kind, label }) => kind === 'Ability' && label === name)
      .reduce((sum, { amount }) => sum + amount, 0) || 0;
    return numberField(name + ' before this result', 'affected:' + name, score === undefined ? '' : score - existing,
      'min="0" max="' + entryObj.currentScoreMax + '" required');
  }

  extraScoreField(kindStr, labelStr = '') {
    const name = ability(labelStr.trim());
    return kindStr === 'Ability' && name && this.scoreFor(name) === undefined
      ? numberField(name + ' before this result', 'affected:' + name, '', 'min="0" max="9007199254740991"') : '';
  }

  rulingFields(entryObj, previousObj) {
    const kinds = ['','Glory','Money','Ability','Item','Relationship','Event'];
    return '<label class="field"><span>Gamemaster ruling</span><textarea name="note" required maxlength="3000" placeholder="Record what happens and any changes.">' +
      h(previousObj?.note) + '</textarea></label>' +
      (entryObj.outsideRows ? '<label class="field"><span>GM follow-up table</span><select name="followup">' +
        option('', previousObj?.followup || '', 'End this branch') + Object.values(tables).filter((table) => !table.helper)
          .map((table) => option(table.id, previousObj?.followup, table.title)).join('') + '</select></label>' : '') +
      '<details><summary>Record a mechanical change</summary><div class="details-body form-stack">' +
      '<label class="field"><span>Change type</span><select name="extraKind">' +
      kinds.map((kind) => option(kind, previousObj?.extra?.kind || '', kind || 'No extra change')).join('') + '</select></label>' +
      '<div class="form-pair"><label class="field"><span>What changed?</span><input class="input" name="extraLabel" maxlength="100" value="' +
      h(previousObj?.extra?.label) + '"></label>' + numberField('Amount or score change', 'extraAmount', previousObj?.extra?.amount ?? '') +
      '</div><div data-extra-score>' + this.extraScoreField(previousObj?.extra?.kind, previousObj?.extra?.label) + '</div></div></details>';
  }

  finish(form) {
    if (!this.submission || !this.candidate) throw new Error('Roll or select a result first.');
    const resolution = readResolution(form, this.candidate.entry);
    const scores = [...form.querySelectorAll('input[name^="affected:"]')].filter((field) => field.value !== '')
      .map((field) => ({ name:field.name.slice('affected:'.length), value:field.valueAsNumber }));
    this.emit('resolve', { submission:this.submission, resolution, scores });
  }

  log(eventStr, detailsObj = {}) {
    const { chapter, groupTitle, year } = this.model;
    trace(eventStr, { table:tables[chapter.id].title, step:chapter.step, eventAndYear:groupTitle + ' / ' + year, ...detailsObj });
  }

  error(messageStr) {
    const region = this.querySelector('[data-error]');
    region.textContent = messageStr;
    region.hidden = !messageStr;
    if (messageStr) region.scrollIntoView({ block: 'nearest' });
  }

  emit(actionStr, detailObj = {}) {
    this.dispatchEvent(new CustomEvent('chapter-action', { bubbles: true, detail: { action: actionStr, ...detailObj } }));
  }
}
customElements.define('book-chapter', BookChapter);

function rollOptions(sourceObj) {
  if (!(sourceObj instanceof FormData)) return sourceObj || {};
  return { beneficiaryStatus:sourceObj.get('beneficiaryStatus'), bliss:Number(sourceObj.get('bliss')), plunder:sourceObj.getAll('plunder') };
}

function readDice(values, prefixStr, count) {
  return Array.from({ length:count }, (_, index) => Number(values.get(prefixStr + index)));
}

function needsResultDetails(resultObj, stepObj) {
  const { entry, choices } = resultObj;
  return choices?.length > 1 || entry.dice || entry.nameEffect || stepObj.type === 'manual' ||
    entry.ruling || entry.checks.some(({ name, condition }) => !name || condition);
}

function choicePreview(rowsArr) {
  return '<details><summary>Table results</summary><div class="details-body"><div class="table-wrap"><table><thead><tr><th scope="col">Choice</th><th scope="col">Result</th></tr></thead><tbody>' +
    rowsArr.map(([key, entry]) => '<tr><td>' + h(key) + '</td><td>' + h(entry.text) + '</td></tr>').join('') + '</tbody></table></div></div></details>';
}

function actionLabel(stepObj) {
  if (stepObj.type === 'choice' || stepObj.type === 'manual') {
    return stepObj.rows.length === 1 ? stepObj.rows[0][0] : 'Choose result';
  }
  return stepObj.type === 'pool' || stepObj.count > 1 ? 'Use entered rolls' : 'Use entered roll';
}

function choiceControl(rowsArr, selectedStr, headingStr) {
  return '<label class="field"><span>' + h(headingStr) + '</span><select name="choice" required>' + option('', selectedStr, 'Choose a result') +
    rowsArr.map(([label]) => option(label, selectedStr)).join('') + '</select></label>';
}

function modifierFields({ step:stepObj, chapter:chapterObj, snapshot:snapshotObj }) {
  if (chapterObj.context.beneficiary && ['knightStatus','fortune','questing'].includes(stepObj.modifier)) {
    const choices = stepObj.modifier === 'questing' ? [['Knight','Knight +2'],['Round Table','Round Table +4']] :
      stepObj.modifier === 'fortune' ? [['Knight','Knight +5'],['Landed','Landed +10']] : [['Knight','Knight +2'],['Landed','Landed +4']];
    return '<label class="field"><span>Heir’s status</span><select name="beneficiaryStatus" required>' +
      option('', snapshotObj?.beneficiaryStatus, 'Choose the heir’s status') +
      choices.map(([value,label]) => option(value, snapshotObj?.beneficiaryStatus, label)).join('') + '</select></label>';
  }
  if (stepObj.modifier === 'bliss') {
    return '<label class="field"><span>Love modifier</span><select name="bliss">' +
      [[0,'No Love bonus'],[2,'Love +2'],[4,'Mutual Love +4']].map(([value,label]) => option(String(value), String(snapshotObj?.bliss || 0), label)).join('') +
      '</select></label>';
  }
  if (stepObj.modifier === 'plunder') {
    return '<details' + (snapshotObj?.plunder?.length || chapterObj.context.instruction?.includes('Plunder') ? ' open' : '') + '><summary>Plunder modifiers</summary><div class="details-body">' +
      stepObj.plunder.map((name) => '<label class="tick"><input type="checkbox" name="plunder" value="' + h(name) + '"' +
        (snapshotObj?.plunder?.includes(name) ? ' checked' : '') + '><span>+1 and an experience check in ' + h(name) + '</span></label>').join('') + '</div></details>';
  }
  return '';
}

function awardFields(checksArr, savedArr) {
  if (!checksArr.length) return '';
  return '<fieldset><legend>Experience checks</legend><p class="hint">Confirm the abilities that earned checks. Ask the GM when the folio gives a category or leaves the ability unclear.</p><div class="award-grid">' +
    checksArr.flatMap(({ name, count, kind, condition }) => Array.from({ length: count }, (_, index) => ({ name, condition, label: (name || kind || 'Affected ability') + (count > 1 ? ' ' + (index + 1) + ' of ' + count : '') })))
      .map(({ name, condition, label }, index) => {
        const saved = savedArr?.[index];
        if (name) return '<label class="tick check-row"><span><input type="checkbox" name="award' + index + '" value="' + h(name) + '" ' +
          ((saved ?? (condition ? '' : name)) === name ? 'checked' : '') + '> ' + h(label) + '</span>' + (condition ? '<small class="hint">' + h(condition) + '</small>' : '') + '</label>';
        return '<label class="field check-row"><span>' + h(label) + '</span><input class="input" name="award' + index + '" list="known-abilities" maxlength="90" value="' + h(saved || '') +
          '" placeholder="Ability name"' + (condition ? '' : ' required') + '>' +
          (condition ? '<small class="hint">' + h(condition) + '</small>' : '') + '</label>';
      }).join('') + '</div></fieldset>';
}

function candidateSelect(choicesArr, current, isSample) {
  if (!choicesArr || choicesArr.length < 2) return '';
  return '<label class="field"><span>Result to keep</span><select data-candidate>' +
    choicesArr.map(({ key, entry, index }, choice) => option(String(choice), String(current),
      (isSample ? 'Roll ' + (index + 1) + ' · ' : '') + key + ' · ' + entry.text)).join('') + '</select></label>';
}

function effectFields(entryObj, previousObj, scoreFieldsStr) {
  const nameField = entryObj.nameEffect ? '<label class="field"><span>Affected ' + h(entryObj.nameEffect.toLowerCase()) +
    '</span><input class="input" name="effectName" list="known-abilities" required maxlength="90" value="' + h(previousObj?.effectName) + '"></label>' : '';
  if (!entryObj.dice) return nameField + scoreFieldsStr;
  return nameField + scoreFieldsStr + '<fieldset><legend>Consequence roll</legend>' +
    diceEntryMarkup({ die:entryObj.dice.die, count:entryObj.dice.count, prefix:'effectDie', values:previousObj?.effectFaces }) +
    '</fieldset>';
}

function readResolution(form, entryObj) {
  const values = new FormData(form);
  const awardFields = readAwardFields(form, values, entryObj.checks);
  const resolution = { awardFields, checks:awardFields.filter(Boolean), note:String(values.get('note') || '').trim() };
  if (entryObj.dice) resolution.effectFaces = readDice(values, 'effectDie', entryObj.dice.count);
  if (entryObj.outsideRows) resolution.followup = values.get('followup');
  if (entryObj.nameEffect) resolution.effectName = String(values.get('effectName') || '').trim();
  if (values.get('extraKind')) resolution.extra = readExtraChange(values);
  return resolution;
}

function readAwardFields(form, values, checksArr) {
  const requiredFields = [...form.querySelectorAll('input[name^="award"][required]')];
  if (requiredFields.some((field) => !field.value.trim())) throw new Error('Name each ability that earned a check.');
  const count = checksArr.reduce((sum, item) => sum + item.count, 0);
  return Array.from({ length:count }, (_, index) => String(values.get('award' + index) || '').trim());
}

function readExtraChange(values) {
  const kind = values.get('extraKind');
  const label = String(values.get('extraLabel') || '').trim();
  const amount = values.get('extraAmount');
  if (!label || (['Money','Glory','Ability'].includes(kind) && amount === '')) {
    throw new Error('Enter the extra change and its amount when applicable.');
  }
  return { kind, label:kind === 'Ability' ? ability(label) : label, amount:amount === '' ? undefined : Number(amount), ...(kind === 'Money' ? { unit:'£' } : {}) };
}
