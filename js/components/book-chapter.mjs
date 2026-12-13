import { includeMarkupIf } from '../text.mjs';
import { KNIGHT_STATUS } from '../domain/campaign-options.mjs';
import { CHAPTER_ACTION } from '../controllers/chapter-action-names.mjs';
import { LOVE_BONUSES, PLUNDER_BONUS_PER_TRAIT, ROLL_MODIFIER, STATUS_BONUSES } from '../domain/roll-modifiers.mjs';
import { ability, abilityKind, tables } from '../domain/tables.mjs';
import { abilityRoll, appearanceModifier, describeEffect, outcomeRolls, outcomeText, preview, rollChallenge, statusModifier, stepFor, withOutcomeDice } from '../domain/playbook.mjs';
import { eventResultMarkup, eventRollText, eventTitle, outcomeRollText, rollNotice } from '../views/event-result.mjs';
import { button, coverMarkup, disabledAttribute, escape as h, hiddenAttribute, numberField, option, selectField, switchYearLink, tableLabel, tableLink } from '../views/markup.mjs';
import { trace } from '../platform/trace.mjs';
import { diceControlsMarkup, diceFields, rollText, tableDiceMarkup } from './dice-entry.mjs';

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
    if (this.submission) {
      this.submission = withOutcomeDice(this.model.chapter, this.previewResult(this.submission), this.submission);
    }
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
    if (this.submission && this.submission !== this.model.chapter.pending) this.stage(this.submission, this.candidate);
  }

  disconnectedCallback() { this.listeners.abort(); }

  render() {
    const { chapter, heading } = this.model;
    const title = eventTitle(chapter, this.submission || chapter.resolved?.submission);
    const chapterHeading = heading ? heading(title) : this.chapterHeading(title);
    const instruction = chapter.context.instruction;
    const instructionNotice = includeMarkupIf(instruction, `<p class="notice">${h(instruction)}</p>`);
    const bodyMarkup = this.chapterBody();
    this.innerHTML = `
      ${chapterHeading}
      ${instructionNotice}
      ${bodyMarkup}
      <p class="error" data-error role="alert" hidden></p>
      <div data-resolution></div>`;
    if (this.submission) this.showResultDetails();
  }

  chapterHeading(titleStr) {
    const { chapter, year } = this.model;
    const table = tables[chapter.id];
    const tableId = table.sourceId || chapter.id;
    const yearLink = includeMarkupIf(year != null, switchYearLink(year, 'Year ' + year));
    const reference = includeMarkupIf(!table.retired || table.sourceId, () => tableLink(tableId, tableLabel(tableId)));
    const kickerMarkup = `<p class="kicker">${[reference, yearLink].filter(Boolean).join(' · ')}</p>`;
    return coverMarkup({ title:titleStr, table:chapter.id, kickerMarkup });
  }

  chapterBody() {
    const { chapter, knight } = this.model;
    if (this.submission) return '';
    if (chapter.resolved && !this.editing) return this.resolvedMarkup();

    const snapshot = this.entrySnapshot || (this.editing ? chapter.resolved?.submission : null);
    const isAlternative = this.alternative || (!this.editing && chapter.resolved?.submission.alternative);
    const original = stepFor(chapter, undefined, isAlternative);
    const savedVariant = snapshot?.variant || chapter.resolved?.submission.variant || knight[original.field];
    const variant = includeMarkupIf(original.type === 'context', () =>
      Object.hasOwn(original.variants, savedVariant) ? savedVariant : Object.keys(original.variants)[0]);
    const step = stepFor(chapter, variant, isAlternative);
    return this.entryMarkup({ original, step, variant, snapshot });
  }

  resolvedMarkup() {
    const resultMarkup = eventResultMarkup(this.model.chapter);
    const editButtonMarkup = includeMarkupIf(this.model.isDebugMode,
      `<button type="button" class="button secondary" data-action="${CHAPTER_ACTION.Edit}">Change result</button>`);
    return `
      <section class="result-box" aria-label="Result">
        ${resultMarkup}
        <div class="actions align-stretch chapter-actions">
          ${editButtonMarkup}
          ${button('Continue', CHAPTER_ACTION.Next)}
        </div>
      </section>`;
  }

  entryMarkup({ original:originalObj, step:stepObj, variant:variantStr, snapshot:snapshotObj }) {
    const table = tables[this.model.chapter.id];
    const situation = includeMarkupIf(originalObj.type === 'context', () => selectField({
      label:'Situation', name:'variant', options:Object.keys(originalObj.variants).map((nameStr) => [nameStr]), selected:variantStr
    }));
    const cancelChange = includeMarkupIf(this.editing, `<div class="actions">${button('Cancel change', CHAPTER_ACTION.Cancel, secondary)}</div>`);
    const notes = includeMarkupIf(table.note, `
      <details>
        <summary>Table notes</summary>
        <div class="details-body">${h(table.note)}</div>
      </details>`);
    const controlsMarkup = this.controls(stepObj, snapshotObj);
    return `
      <form class="stack" data-form="action" data-variant="${h(variantStr)}">
        ${situation}
        <div data-controls>${controlsMarkup}</div>
        ${cancelChange}
        ${notes}
      </form>`;
  }

  controls(stepObj, snapshotObj) {
    const instruction = stepObj.instruction || includeMarkupIf(stepObj.type === 'ability', 'Use the saved ability score and roll a d20.');
    const usesTableDice = stepObj.type === 'die' || stepObj.type === 'sample';
    const usesAbilityDice = stepObj.type === 'ability' || stepObj.type === 'pool';
    const submit = entrySubmit(stepObj, this.model.isDebugMode);
    const instructions = includeMarkupIf(instruction, `<p class="chapter-instruction">${h(instruction)}</p>`);
    if (usesTableDice) return instructions + this.tableDiceFields(stepObj, snapshotObj, submit);
    if (usesAbilityDice) return instructions + this.abilityFields(stepObj, snapshotObj, submit);
    if (stepObj.type === 'opposed') return instructions + this.challengeFields(snapshotObj?.challenge);
    const choiceMarkup = this.choiceFields(stepObj, snapshotObj);
    const useDiceMarkup = includeMarkupIf(this.alternative, button('Use dice instead', CHAPTER_ACTION.Normal, secondary));
    return `
      ${instructions}
      ${choiceMarkup}
      <div class="actions align-stretch chapter-actions">
        ${useDiceMarkup}
        ${submit}
      </div>`;
  }

  challengeFields(previousObj) {
    const { terms, wager, modifier = 0 } = this.model.challenge || {};
    const name = previousObj?.name || '';
    const signedModifier = modifier < 0 ? '−' + Math.abs(modifier) : '+' + modifier;
    const termsMarkup = includeMarkupIf(terms, `<p><strong>Terms</strong> ${h(terms)}</p>`);
    const wagerMarkup = includeMarkupIf(wager, `<p><strong>Wager</strong> ${h(wager)}</p>`);
    const modifierMarkup = includeMarkupIf(modifier, `<p class="muted text-small no-margin">Opponent’s skill modifier ${h(signedModifier)}</p>`);
    const weaponMarkup = `
      <label class="field">
        <span>Knight’s weapon skill</span>
        <input name="challengeWeapon" list="known-abilities" maxlength="90" pattern=".*\\S.*" required value="${h(name)}">
      </label>`;
    const scoreMarkup = this.scoreInput(name, 0, previousObj?.value);
    return `
      ${termsMarkup}
      ${wagerMarkup}
      ${modifierMarkup}
      <div class="form-pair">
        ${weaponMarkup}
        <div data-challenge-score>${scoreMarkup}</div>
      </div>
      <div class="actions align-stretch chapter-actions">
        <button class="button" type="submit">Roll both d20s</button>
      </div>`;
  }

  abilityFields(stepObj, snapshotObj, submitMarkup) {
    const count = stepObj.rollsAllowed || 1;
    const indexes = Array.from({ length:count }, (_, index) => index);
    const cards = indexes.map((index) => this.abilityCard(stepObj, index, snapshotObj?.rolls?.[index])).join('');
    const dice = indexes.map((index) => diceFields({
      die:20, count:1, prefix:`abilityDie${index}-`, values:[snapshotObj?.rolls?.[index]?.die],
      label:count > 1 ? `Ability ${index + 1} · d20` : 'd20'
    })).join('');
    const hints = indexes.map((index) => `<p class="hint" data-roll-hint="${index}"></p>`).join('');
    const digitalButton = button(count > 1 ? 'Roll all abilities' : 'Roll 1d20', CHAPTER_ACTION.RollAll);
    const rollRules = [
      stepObj.type === 'pool' && 'Each success or critical adds 1 to the result row.',
      stepObj.critical && `Gain +${stepObj.critical} Glory for each critical.`
    ].filter(Boolean).join(' ');
    const scoreSaveHint = this.scoreSaveHint();
    const diceMarkup = diceControlsMarkup({
      digitalButton, manualFields:dice, submit:submitMarkup, isDebugMode:this.model.isDebugMode,
      hints:`<div class="ability-roll-hints">${hints}</div>`
    });
    const rulesMarkup = includeMarkupIf(rollRules, `<p class="hint">${h(rollRules)}</p>`);

    return `
      <div class="roll-setup">
        <div class="ability-setup">${cards}</div>
        <p class="hint">${scoreSaveHint}</p>
      </div>
      ${diceMarkup}
      ${rulesMarkup}`;
  }

  tableDiceFields(stepObj, snapshotObj, submitMarkup) {
    const { chapter, knight, isDebugMode } = this.model;
    const bonus = statusModifier(knight, chapter, stepObj, rollOptions(snapshotObj));
    const gmChoiceLabel = chapter.id === 'summer' ? 'GM chooses solo' : 'GM chooses result';
    const modifiersMarkup = modifierFields({ step:stepObj, chapter, knight, snapshot:snapshotObj, bonus });
    const setupMarkup = includeMarkupIf(modifiersMarkup, `<div class="roll-setup">${modifiersMarkup}</div>`);
    const diceMarkup = tableDiceMarkup({
      die:stepObj.die, count:stepObj.count, prefix:'face', values:snapshotObj?.faces, bonus, submit:submitMarkup, isDebugMode
    });
    const alternativeMarkup = includeMarkupIf(stepObj.alternative,
      `<div class="actions">${button(gmChoiceLabel, CHAPTER_ACTION.Alternative, secondary)}</div>`);
    return setupMarkup + diceMarkup + alternativeMarkup;
  }

  choiceFields(stepObj, snapshotObj) {
    const { rows } = stepObj;
    const saved = snapshotObj?.key;
    const selected = rows.some(([key]) => key === saved) ? saved : rows[0][0];
    const showTable = stepObj.type === 'choice' && rows.length > 1;
    const control = rows.length === 1 ? `<input type="hidden" name="choice" value="${h(selected)}">` : choiceControl(rows, selected, 'Choice');
    return control + includeMarkupIf(showTable, () => choicePreview(rows));
  }

  abilityCard(stepObj, index, previousObj) {
    const names = stepObj.abilities;
    const sharesPool = stepObj.type === 'pool' && stepObj.rollsAllowed !== names.length;
    const choices = stepObj.type === 'ability' || sharesPool ? names : [names[index]];
    const pool = choices.flatMap((name) => specialAbilities[name]?.length ? specialAbilities[name] : [name]);
    const selected = pool.includes(previousObj?.name) ? previousObj.name : pool[sharesPool ? index : 0];
    const saved = previousObj?.name === selected || specialAbilities[selected]?.length === 0 ? previousObj : undefined;
    const legend = pool.length === 1 ? selected : stepObj.rollsAllowed > 1 ? 'Ability ' + (index + 1) : 'Ability roll';
    const usesAppearance = stepObj.appearanceModifier;
    const savedModifier = usesAppearance && previousObj?.appearance === undefined ? undefined : previousObj?.modifier;
    const selectionMarkup = pool.length > 1 ? selectField({
      label:'Ability to use', name:'ability' + index, options:pool.map((name) => [name]), selected, isRequired:true
    }) : `<input type="hidden" name="ability${index}" value="${h(selected)}">`;
    const appearanceMarkup = includeMarkupIf(usesAppearance, () => numberField({
      label:'Appearance', name:'appearance' + index, value:previousObj?.appearance ?? this.scoreFor('APP') ?? '',
      attributes:'min="1" max="9007199254740991" required'
    }));
    const scoreMarkup = this.scoreFields({ name:selected, index, value:saved?.value, previousName:saved?.name });
    const modifierMarkup = numberField({
      label:'Modifier', name:'modifier' + index, value:savedModifier ?? this.model.chapter.context.modifier ?? 0, attributes:'required'
    });
    return `
      <fieldset class="ability-card" data-ability-card="${index}">
        <legend>${h(legend)}</legend>
        ${selectionMarkup}
        ${appearanceMarkup}
        <div class="ability-card-fields">
          <div data-score-fields>${scoreMarkup}</div>
          ${modifierMarkup}
        </div>
      </fieldset>`;
  }

  scoreFields({ name:nameStr, index, value, previousName:previousNameStr }) {
    if (!nameStr) return '';
    if (specialAbilities[nameStr]?.length === 0) {
      const scoreMarkup = this.scoreInput(previousNameStr || '', index, value);
      return `
        <label class="field">
          <span>Name the ${h(nameStr.toLowerCase())} ability</span>
          <input name="custom${index}" list="known-abilities" required maxlength="90" pattern=".*\\S.*" value="${h(previousNameStr)}">
        </label>
        <div data-named-score>${scoreMarkup}</div>`;
    }
    return this.scoreInput(nameStr, index, value);
  }

  scoreInput(nameStr, index, value) {
    const saved = value ?? this.scoreFor(nameStr);
    return numberField({ label:'Saved score', name:'score' + index, value:saved ?? '', attributes:'min="0" max="9007199254740991" required data-score="' + index + '"' });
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
    if (input.name === 'challengeWeapon') {
      input.form.querySelector('[data-challenge-score]').innerHTML = this.scoreInput(ability(input.value.trim()), 0);
      return;
    }
    if (['bliss','plunder','beneficiaryStatus'].includes(input.name)) this.updateDiceLabel(input.form);
    const card = input.closest('[data-ability-card]');
    if (!card) {
      if (input.name.startsWith('abilityDie')) {
        input.form.querySelectorAll('[data-ability-card]').forEach((card, index) => this.updateRollHint(card, index));
      }
      return;
    }
    const index = Number(card.dataset.abilityCard);
    const isAppearance = input.name === 'appearance' + index;
    if (input.name === 'custom' + index) {
      card.querySelector('[data-named-score]').innerHTML = this.scoreInput(ability(input.value.trim()), index);
    } else if ((isAppearance || input.dataset.score !== undefined) && input.validity.valid && input.value !== '') {
      const name = isAppearance ? 'APP' : this.cardName(card, index);
      if (name) this.emit(CHAPTER_ACTION.Score, { name, value: input.valueAsNumber });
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
      card.querySelector('[data-score-fields]').innerHTML = this.scoreFields({ name:input.value, index });
      this.updateRollHint(card, index);
    }
  }

  selectSituation(form, variantStr) {
    form.dataset.variant = variantStr;
    const step = stepFor(this.model.chapter, variantStr);
    this.log('situation selected', { situation:variantStr });
    form.querySelector('[data-controls]').innerHTML = this.controls(step);
    this.error('');
  }

  cardName(card, index) {
    return ability((card.querySelector('[name="custom' + index + '"]') || card.querySelector('[name="ability' + index + '"]')).value.trim());
  }

  updateRollHint(card, index) {
    const name = this.cardName(card, index);
    const die = card.form.elements['abilityDie' + index + '-0'].valueAsNumber;
    const appearance = card.querySelector('[name="appearance' + index + '"]');
    const appBonus = appearance ? (appearance.validity.valid ? appearanceModifier(appearance.valueAsNumber) : NaN) : 0;
    const modifier = card.querySelector('[name="modifier' + index + '"]').valueAsNumber + appBonus;
    const value = card.querySelector('[data-score]')?.valueAsNumber;
    const field = card.form.querySelector('[data-roll-hint="' + index + '"]');
    const canPreview = name && Number.isInteger(die) && die >= 1 && die <= 20 && Number.isInteger(value) && Number.isInteger(modifier);
    field.textContent = includeMarkupIf(canPreview,
      () => 'Target ' + (value + modifier) + ' · ' + abilityRoll(value, modifier, die).outcome);
  }

  onClick(eventObj) {
    const control = eventObj.target.closest('button[data-action]');
    if (!control) return;
    switch (control.dataset.action) {
      case CHAPTER_ACTION.Roll: case CHAPTER_ACTION.RollAll: this.rollDigitally(control); break;
      case CHAPTER_ACTION.ReopenResult: this.reopenResult(); break;
      case CHAPTER_ACTION.Edit: this.setEditing(true); break;
      case CHAPTER_ACTION.Cancel: this.setEditing(false); break;
      case CHAPTER_ACTION.Alternative: this.switchEntryMethod(true); break;
      case CHAPTER_ACTION.Normal: this.switchEntryMethod(false); break;
      case CHAPTER_ACTION.Next: this.emit(CHAPTER_ACTION.Next); break;
    }
  }

  reopenResult() {
    this.entrySnapshot = this.editing ? null : this.submission;
    this.submission = null;
    this.editing = false;
    this.alternative = !!this.entrySnapshot?.alternative;
    this.emit(CHAPTER_ACTION.ClearPending);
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
    const field = this.querySelector('[data-controls] :is(input:not([type=hidden]), select):not([hidden] *)');
    (field || this.querySelector('dice-entry > button, [data-submit-roll]:not([hidden] *)'))?.focus();
  }

  rollDigitally(control) {
    const form = control.form;
    const rollsAbilities = control.dataset.action === CHAPTER_ACTION.RollAll;
    if (!this.canRoll(form)) return;
    if (rollsAbilities && !this.hasDistinctAbilities(form)) {
      this.error('Choose different abilities for the rolls.');
      return;
    }
    const rolled = control.closest('dice-entry').roll();
    this.log('digital dice rolled', { fields:rolled.map(({ field }) => field), dice:rolled.map(({ sides, value }) => ({ sides, value })) });
    if ([...form.elements].every((field) => !field.validity || field.validity.valid)) form.requestSubmit();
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
    const { chapter } = this.model;
    const step = stepFor(chapter, form.dataset.variant, this.alternative);
    const submission = this.readSubmission(form, step);
    const result = this.previewResult(submission);
    if (needsResultDetails(result, step) || this.missingAffectedScores(result.entry).length) {
      this.stage(submission, result);
      this.render();
      this.querySelector('[data-resolution] h2').focus();
      return;
    }
    const checks = result.entry.checks.flatMap(({ name, count }) => Array(count).fill(name));
    const previous = chapter.resolved?.label === result.label ? chapter.resolved.resolution : null;
    const scores = submission.challenge ? [{ name:submission.challenge.name, value:submission.challenge.value }] : [];
    this.emit(CHAPTER_ACTION.Resolve, { submission, scores, resolution:{
      awardFields:checks, checks, note:previous?.note ?? '', ...(previous?.extra ? { extra:previous.extra } : {})
    } });
  }

  previewResult(submissionObj) {
    const { chapter, knight, challenge } = this.model;
    return preview(chapter, knight, submissionObj, challenge?.modifier);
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
    if (stepObj.type === 'opposed') {
      const skills = {
        name:ability(String(values.get('challengeWeapon') || '').trim()),
        value:Number(values.get('score0') || NaN)
      };
      return { ...submission, challenge:rollChallenge(skills, this.model.challenge?.modifier ?? 0) };
    }
    return { ...submission, key:values.get('choice') };
  }

  readTableRoll(values, stepObj, submissionObj) {
    const { chapter, knight } = this.model;
    const options = rollOptions(values);
    submissionObj.faces = readDice(values, 'face', stepObj.count);
    if (options.beneficiaryStatus) submissionObj.beneficiaryStatus = options.beneficiaryStatus;
    if (stepObj.modifier === ROLL_MODIFIER.Plunder) submissionObj.plunder = options.plunder;
    if (stepObj.modifier === ROLL_MODIFIER.Love) submissionObj.bliss = options.bliss;
    submissionObj.tableBonus = statusModifier(knight, chapter, stepObj, submissionObj);
    return submissionObj;
  }

  readAbilityRolls(form, values, stepObj) {
    const rolls = Array.from(form.querySelectorAll('[data-ability-card]'), (card, index) => ({
      name:this.cardName(card, index), value:Number(values.get('score' + index)),
      modifier:Number(values.get('modifier' + index)), die:Number(values.get('abilityDie' + index + '-0')),
      ...(stepObj.appearanceModifier ? { appearance:Number(values.get('appearance' + index)) } : {})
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
    this.submission = withOutcomeDice(this.model.chapter, resultObj, submissionObj);
    this.emit(CHAPTER_ACTION.Stage, { submission:this.submission, outcome:{
      roll:resultObj.rollDescription, row:resultObj.label,
      result:outcomeText(resultObj.entry, this.submission.outcomeDice?.[this.submission.candidate ?? 0]),
      options:resultObj.choices?.map(({ key, entry }) => ({ row:key, result:outcomeText(entry) }))
    } });
  }

  showResultDetails(resultObj = this.previewResult(this.submission)) {
    const step = stepFor(this.model.chapter, this.submission.variant, this.submission.alternative);
    const candidates = candidateSelect(resultObj.choices, this.submission.candidate ?? 0, step.type === 'sample');
    const roll = eventRollText(resultObj, this.submission);
    this.querySelector('[data-resolution]').innerHTML = `
      <section class="result-box" aria-labelledby="event-result-title">
        <h2 id="event-result-title" tabindex="-1">Result</h2>
        ${rollNotice(roll)}
        ${candidates}
        <div data-consequence></div>
      </section>`;
    this.showConsequence(resultObj, step);
  }

  selectCandidate(candidate) {
    const submission = { ...this.submission, candidate };
    const result = this.previewResult(submission);
    this.stage(submission, result);
    const step = stepFor(this.model.chapter, submission.variant, submission.alternative);
    this.showConsequence(result, step);
  }

  showConsequence(resultObj, stepObj) {
    const { resolved } = this.model.chapter;
    const previous = this.editing && resolved?.label === resultObj.label ? resolved.resolution : undefined;
    const faces = this.submission.outcomeDice?.[this.submission.candidate ?? 0];
    const text = outcomeText(resultObj.entry, faces);
    const consequenceRoll = includeMarkupIf(faces, () => rollNotice(outcomeRollText(outcomeRolls(resultObj.entry, faces))));
    const preview = includeMarkupIf(text !== 'Gamemaster ruling recorded.', `<p class="notice event-outcome">${h(text)}</p>`);
    const criticalAwards = this.model.chapter.context.noGlory ? [] :
      resultObj.entry.effects.filter(({ criticalAbility }) => criticalAbility);
    const awardsMarkup = includeMarkupIf(criticalAwards.length, () => {
      const itemsMarkup = criticalAwards.map((effect) => `<li>${h(describeEffect(effect))}</li>`).join('');
      return `<ul class="result-list">${itemsMarkup}</ul>`;
    });
    const needsRuling = resultObj.entry.ruling || stepObj.type === 'manual';
    this.candidate = resultObj;
    const consequenceRegion = this.querySelector('[data-consequence]');
    const formMarkup = this.resolutionForm({ entry:resultObj.entry, previous, needsRuling });
    consequenceRegion.innerHTML = `
      ${consequenceRoll}
      ${preview}
      ${awardsMarkup}
      ${formMarkup}`;
  }

  resolutionForm({ entry:entryObj, previous:previousObj, needsRuling }) {
    const scoresMarkup = this.affectedScoreFields(entryObj, previousObj);
    const effectsMarkup = effectFields(entryObj, previousObj, scoresMarkup);
    const checksMarkup = awardFields(entryObj.checks, previousObj);
    const rulingMarkup = includeMarkupIf(needsRuling, () => this.rulingFields(entryObj, previousObj));
    const fieldsMarkup = effectsMarkup + checksMarkup + rulingMarkup;
    const reopenMarkup = button(this.editing ? 'Cancel change' : 'Change entry', CHAPTER_ACTION.ReopenResult, secondary);
    return `
      <form data-form="resolution">
        <div class="stack">${fieldsMarkup}</div>
        <div class="actions align-stretch chapter-actions">
          ${reopenMarkup}
          <button class="button" type="submit">Record result</button>
        </div>
      </form>`;
  }

  missingAffectedScores(entryObj) {
    const effects = entryObj.nameEffect ? entryObj.effects : [...entryObj.effects, ...(entryObj.dice || []).map(({ effect }) => effect)];
    const names = new Set(effects.filter((effect) => effect?.kind === 'Ability' && effect.amount <= 0).map(({ label }) => label));
    if (!names.size) return [];
    return [...names].filter((name) => this.scoreFor(name) === undefined);
  }

  affectedScoreFields(entryObj, previousObj) {
    const fixed = this.missingAffectedScores(entryObj).map((name) =>
      numberField({ label:name + ' before this result', name:'affected:' + name, value:'', attributes:'min="0" max="9007199254740991"' })).join('');
    const named = includeMarkupIf(entryObj.currentScoreMax !== undefined, () => `<div data-named-effect-score>${this.namedEffectScore(entryObj, previousObj?.effectName)}</div>`);
    return includeMarkupIf(fixed, `<fieldset class="stack"><legend>Current ability scores</legend>${fixed}</fieldset>`) + named;
  }

  namedEffectScore(entryObj, nameStr = '') {
    const name = ability(nameStr.trim());
    if (!name) return '';
    const score = this.scoreFor(name);
    const existing = this.model.chapter.resolved?.effects.filter(({ kind, label }) => kind === 'Ability' && label === name)
      .reduce((sum, { amount }) => sum + amount, 0) || 0;
    return numberField({ label:name + ' before this result', name:'affected:' + name, value:score === undefined ? '' : score - existing, attributes:'min="0" max="' + entryObj.currentScoreMax + '" required' });
  }

  extraScoreField(kindStr, labelStr = '') {
    const name = ability(labelStr.trim());
    const needsScore = kindStr === 'Ability' && name && this.scoreFor(name) === undefined;
    return includeMarkupIf(needsScore, () => numberField({
      label:name + ' before this result', name:'affected:' + name, value:'', attributes:'min="0" max="9007199254740991"'
    }));
  }

  rulingFields(entryObj, previousObj) {
    const kinds = ['','Glory','Money','Ability','Item','Relationship','Event'];
    const noteMarkup = `
      <label class="field">
        <span>Gamemaster ruling</span>
        <textarea name="note" required maxlength="3000" placeholder="Record what happens and any changes.">${h(previousObj?.note)}</textarea>
      </label>`;
    const followupMarkup = includeMarkupIf(entryObj.outsideRows, () => {
      const endBranchMarkup = option('', previousObj?.followup || '', 'End this branch');
      const optionsMarkup = Object.values(tables).filter((table) => !table.helper)
        .map((table) => option(table.id, previousObj?.followup, table.title)).join('');
      return `
        <label class="field">
          <span>GM follow-up table</span>
          <select name="followup">
            ${endBranchMarkup}
            ${optionsMarkup}
          </select>
        </label>`;
    });
    const kindOptionsMarkup = kinds.map((kind) => option(kind, previousObj?.extra?.kind || '', kind || 'No extra change')).join('');
    const amountMarkup = numberField({ label:'Amount or score change', name:'extraAmount', value:previousObj?.extra?.amount ?? '' });
    const extraScoreMarkup = this.extraScoreField(previousObj?.extra?.kind, previousObj?.extra?.label);
    const changeMarkup = `
      <details>
        <summary>Record a mechanical change</summary>
        <div class="details-body stack">
          <label class="field">
            <span>Change type</span>
            <select name="extraKind">${kindOptionsMarkup}</select>
          </label>
          <div class="form-pair">
            <label class="field">
              <span>What changed?</span>
              <input name="extraLabel" maxlength="100" value="${h(previousObj?.extra?.label)}">
            </label>
            ${amountMarkup}
          </div>
          <div data-extra-score>${extraScoreMarkup}</div>
        </div>
      </details>`;
    return noteMarkup + followupMarkup + changeMarkup;
  }

  finish(form) {
    if (!this.submission || !this.candidate) throw new Error('Roll or select a result first.');
    const { resolved } = this.model.chapter;
    const previous = this.editing && resolved?.label === this.candidate.label ? resolved.resolution : null;
    const resolution = readResolution(form, this.candidate.entry, previous);
    const scores = [...form.querySelectorAll('input[name^="affected:"]')].filter((field) => field.value !== '')
      .map((field) => ({ name:field.name.slice('affected:'.length), value:field.valueAsNumber }));
    this.emit(CHAPTER_ACTION.Resolve, { submission:this.submission, resolution, scores });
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
  return choices?.length > 1 || entry.nameEffect || stepObj.type === 'manual' ||
    entry.ruling || entry.checks.some(({ name, condition, options }) => options || !name || condition);
}

function choicePreview(rowsArr) {
  const rowsMarkup = rowsArr.map(([key, entry]) => `<tr><td>${h(key)}</td><td>${h(outcomeText(entry))}</td></tr>`).join('');
  const tableMarkup = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Choice</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>${rowsMarkup}</tbody>
      </table>
    </div>`;
  return `<details><summary>Table results</summary><div class="details-body">${tableMarkup}</div></details>`;
}

function actionLabel(stepObj) {
  if (stepObj.type === 'choice' || stepObj.type === 'manual') {
    return stepObj.rows.length === 1 ? stepObj.rows[0][0] : 'Choose result';
  }
  return stepObj.type === 'pool' || stepObj.count > 1 ? 'Use entered rolls' : 'Use entered roll';
}

function entrySubmit(stepObj, isDebugMode) {
  const isChoice = stepObj.type === 'choice' || stepObj.type === 'manual';
  return `<button class="button${includeMarkupIf(!isChoice, ' secondary')}" data-submit-roll type="submit"${disabledAttribute(!isChoice && !isDebugMode)}>${h(actionLabel(stepObj))}</button>`;
}

function choiceControl(rowsArr, selectedStr, headingStr) {
  const optionsMarkup = rowsArr.map(([label]) => option(label, selectedStr)).join('');
  return `
    <label class="field">
      <span>${h(headingStr)}</span>
      <select name="choice" required>${optionsMarkup}</select>
    </label>`;
}

function modifierFields({ step:stepObj, chapter:chapterObj, knight:knightObj, snapshot:snapshotObj, bonus }) {
  const statusBonuses = STATUS_BONUSES[stepObj.modifier];
  if (chapterObj.context.beneficiary && statusBonuses) {
    const choices = Object.entries(statusBonuses).map(([statusStr, bonus]) => [statusStr, `${statusStr} +${bonus}`]);
    const saved = snapshotObj?.beneficiaryStatus;
    const selected = choices.some(([value]) => value === saved) ? saved : choices[0][0];
    const optionsMarkup = choices.map(([value, label]) => option(value, selected, label)).join('');
    return `
      <label class="field">
        <span>Heir’s status</span>
        <select name="beneficiaryStatus" required>${optionsMarkup}</select>
      </label>`;
  }
  if (statusBonuses) {
    const source = stepObj.modifier === ROLL_MODIFIER.Questing ? (knightObj.roundTable ? KNIGHT_STATUS.RoundTable : 'Quest bonus') : knightObj.status;
    return `<p class="muted text-small no-margin">+${bonus} · ${h(source)}</p>`;
  }
  if (stepObj.modifier === ROLL_MODIFIER.Love) {
    const choices = [
      [LOVE_BONUSES.None, 'No Love bonus'],
      [LOVE_BONUSES.Love, `Love +${LOVE_BONUSES.Love}`],
      [LOVE_BONUSES.MutualLove, `Mutual Love +${LOVE_BONUSES.MutualLove}`]
    ];
    const selected = String(snapshotObj?.bliss || 0);
    const optionsMarkup = choices.map(([value, label]) => option(String(value), selected, label)).join('');
    return `
      <label class="field">
        <span>Love modifier</span>
        <select name="bliss">${optionsMarkup}</select>
      </label>`;
  }
  if (stepObj.modifier === ROLL_MODIFIER.Plunder) {
    const isOpen = snapshotObj?.plunder?.length || chapterObj.context.instruction?.includes('Plunder');
    const optionsMarkup = stepObj.plunder.map((name) =>
      `
        <label class="tick">
          <input type="checkbox" name="plunder" value="${h(name)}"${includeMarkupIf(snapshotObj?.plunder?.includes(name), ' checked')}>
          <span>+${PLUNDER_BONUS_PER_TRAIT} and an experience check in ${h(name)}</span>
        </label>`
    ).join('');
    return `
      <details${includeMarkupIf(isOpen, ' open')}>
        <summary>Plunder modifiers</summary>
        <div class="details-body">${optionsMarkup}</div>
      </details>`;
  }
  return '';
}

function awardFields(checksArr, previousObj) {
  if (!checksArr.length) return '';
  const slots = checksArr.flatMap(({ name, count, kind, condition, options }) => Array.from({ length:count }, (_, index) => ({
    name, condition, options,
    label:(name || kind || (options ? 'Ability to check' : 'Affected ability')) + includeMarkupIf(count > 1, ' ' + (index + 1) + ' of ' + count)
  })));
  const fieldsMarkup = slots.map(({ name, condition, label, options }, index) => {
    const saved = previousObj?.awardFields?.[index];
    if (options) {
      const selected = saved ?? previousObj?.checks?.[index];
      return selectField({
        label, name:`award${index}`, selected:includeMarkupIf(options.includes(selected), selected), isRequired:true,
        options:[['', 'Choose an ability'], ...options.map((abilityStr) => [abilityStr])]
      });
    }
    const conditionMarkup = includeMarkupIf(condition, `<small class="hint">${h(condition)}</small>`);
    if (name) {
      const isChecked = (saved ?? includeMarkupIf(!condition, name)) === name;
      return `
        <label class="tick check-row">
          <span><input type="checkbox" name="award${index}" value="${h(name)}" ${includeMarkupIf(isChecked, 'checked')}> ${h(label)}</span>
          ${conditionMarkup}
        </label>`;
    }
    return `
      <label class="field check-row">
        <span>${h(label)}</span>
        <input name="award${index}" list="known-abilities" maxlength="90" value="${h(saved || '')}" placeholder="Ability name"${includeMarkupIf(!condition, ' required')}>
        ${conditionMarkup}
      </label>`;
  }).join('');
  return `<fieldset><legend>Experience checks</legend><div class="award-grid">${fieldsMarkup}</div></fieldset>`;
}

function candidateSelect(choicesArr, current, isSample) {
  if (!choicesArr || choicesArr.length < 2) return '';
  const optionsMarkup = choicesArr.map(({ key, entry, index }, choice) => {
    const rollLabel = includeMarkupIf(isSample, 'Roll ' + (index + 1) + ' · ');
    return option(String(choice), String(current), rollLabel + key + ' · ' + outcomeText(entry));
  }).join('');
  return `
    <label class="field">
      <span>Result to keep</span>
      <select data-candidate>${optionsMarkup}</select>
    </label>`;
}

function effectFields(entryObj, previousObj, scoreFieldsStr) {
  const nameField = includeMarkupIf(entryObj.nameEffect, () => `
    <label class="field">
      <span>Affected ${h(entryObj.nameEffect.toLowerCase())}</span>
      <input name="effectName" list="known-abilities" required maxlength="90" value="${h(previousObj?.effectName)}">
    </label>`);
  return nameField + scoreFieldsStr;
}

function readResolution(form, entryObj, previousObj) {
  const values = new FormData(form);
  const awardFields = readAwardFields(form, values, entryObj.checks);
  const resolution = { awardFields, checks:awardFields.filter(Boolean), note:String(values.get('note') ?? previousObj?.note ?? '').trim() };
  if (entryObj.outsideRows) resolution.followup = values.get('followup');
  if (entryObj.nameEffect) resolution.effectName = String(values.get('effectName') || '').trim();
  if (values.get('extraKind')) resolution.extra = readExtraChange(values);
  else if (!values.has('extraKind') && previousObj?.extra) resolution.extra = previousObj.extra;
  return resolution;
}

function readAwardFields(form, values, checksArr) {
  const requiredFields = [...form.querySelectorAll('input[name^="award"][required]')];
  if (requiredFields.some((field) => !field.value.trim())) throw new Error('Name each ability that earned a check.');
  const count = checksArr.reduce((sum, item) => sum + item.count, 0);
  const awards = Array.from({ length:count }, (_, index) => String(values.get('award' + index) || '').trim());
  if (awards.some((name) => abilityKind(name) === 'Attribute')) throw new Error('Experience checks apply to skills, traits, or passions.');
  return awards;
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
