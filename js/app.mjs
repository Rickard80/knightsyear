import { includeMarkupIf } from './text.mjs';
import { CHAPTER_ACTION } from './controllers/chapter-action-names.mjs';
import './components/page-cover.mjs';
import './components/book-chapter.mjs';
import { applyChapterAction } from './controllers/chapter-actions.mjs';
import './components/household-editor.mjs';
import './components/family-rolls.mjs';
import { addCustomAbility, registerKnight, updateAbility, updateIdentity, updatePendingCheck, updateTotals } from './controllers/knight-actions.mjs';
import { saveAgingScores, submitPhaseRoll, updatePhaseRollField } from './controllers/phase-actions.mjs';
import { knightAttributes, tables } from './domain/tables.mjs';
import { beginYear, blankRecord, challengeSetup, createSandboxRecord, heirScores, knightName, nextCursor, records,
  SANDBOX_DEFAULT_STATUS, sandboxStartingScore, totals } from './domain/playbook.mjs';
import { hasPendingPhaseRoll } from './domain/phase-rolls.mjs';
import { EVENT_STEP, RECAP_STEP, currentPhaseStep, followingPhaseStep, phaseEntry, savePhaseEntry, selectPhaseStep } from './domain/winter-phase.mjs';
import { showFormError } from './platform/form-controls.mjs';
import { isDebugMode } from './platform/location.mjs';
import { importKnightRecord, knightExportFilename, loadRecord, saveRecord, storageKey } from './platform/record-storage.mjs';
import { trace } from './platform/trace.mjs';
import { chapterHistory, eventJournal, eventRecap, yearRecap } from './views/event-views.mjs';
import { abilitySheet, knightDeathText, knightSheet, knightSheetAgeText } from './views/knight-sheet-view.mjs';
import { escape as h } from './views/markup.mjs';
import { guideStepMarkup, phaseLayout, phaseReference } from './views/phase-views.mjs';
import { agingBirthLabel } from './views/phase-roll-views.mjs';
import { abilityDatalist, historyMarkup } from './views/record-markup.mjs';
import { referenceHeader, referenceView, sandboxIndexView, sandboxTable } from './views/reference-views.mjs';
import { setupView } from './views/setup-view.mjs';

const main = document.querySelector('main');
const navLinks = [...document.querySelectorAll('#site-nav [data-view]')];
const storageError = document.querySelector('#storage-error');
const confirmDialog = document.querySelector('#confirm-dialog');
const importInput = document.querySelector('#knight-import');
let record = blankRecord();
let sandboxRecord;
let sandboxStatus = SANDBOX_DEFAULT_STATUS;
let canSave = true;
let tableBackSteps = history.state?.tableBackSteps ?? 0;
let chapterBeforeReference;
let pendingImport;

const currentRoute = () => {
  const [pageStr = '', detailStr = '', stepStr = ''] = location.hash.slice(1).split('/');
  const isKnownPage = pageStr === 'tables' || navLinks.some((link) => link.dataset.view === pageStr);
  return isKnownPage ? { page:pageStr, detail:detailStr, step:stepStr } : { page:'play', detail:'' };
};
const activeYear = (recordObj = record) => recordObj.years[recordObj.activeYear];
const isTableRoute = ({ page, detail }) => detail && (page === 'tables' || page === 'sandbox');

start();

function start() {
  if (isTableRoute(currentRoute()) && history.state?.tableBackSteps === undefined) {
    history.replaceState({ ...history.state, tableBackSteps }, '');
  }
  restoreRecord();
  bindEvents();
  render();
}

function render({ focus = false } = {}) {
  updateKnightBackground();
  const { page, detail, step } = currentRoute();
  let didFocus = false;
  for (const link of navLinks) {
    if (link.dataset.view === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (page === 'tables') {
    if (renderReferences(detail, step)) return;
  } else if (page === 'sandbox') {
    didFocus = renderSandbox(detail);
  } else if (page === 'knight') {
    const openSection = main.querySelector('.sheet-accordion details[open]')?.id;
    main.innerHTML = record.knight ? knightSheet(record, openSection) : setupView(record, page);
  } else if (page === 'reference') main.innerHTML = phaseReference(activeYear(), detail);
  else renderPlay(detail);
  for (const component of main.querySelectorAll('household-editor, family-rolls')) {
    component.configure({ record, year:activeYear() });
  }
  if (page !== 'tables') chapterBeforeReference = undefined;
  if (focus && !didFocus) focusHeadline();
  if (page === 'reference' && detail) document.getElementById('phase-' + detail)?.scrollIntoView({ block:'start' });
}

function renderSandbox(idStr) {
  if (!Object.hasOwn(tables, idStr) || tables[idStr].helper) {
    const previousId = main.querySelector('#reference-detail[data-sandbox-reference]')?.dataset.sandboxReference;
    main.innerHTML = sandboxIndexView(sandboxStatus);
    return focusReferenceButton(previousId);
  }
  if (!sandboxRecord || activeYear(sandboxRecord).groups[0].id !== idStr) sandboxRecord = createSandboxRecord(idStr, sandboxStatus);
  const year = activeYear(sandboxRecord);
  const [groupIndex, chapterIndex] = year.cursor;
  const group = year.groups[groupIndex];
  const chapter = group?.chapters[chapterIndex];
  const tableId = chapter?.id || idStr;
  const heading = (title) => referenceHeader({ title, tableId, showPaging:true, sandboxYear:year.year });
  const bodyMarkup = chapter ? `<div data-chapter-slot></div>${chapterHistory(year)}` :
    `${heading('Event results')}<div class="event-log">${eventJournal(year)}</div>`;
  const abilities = totals(sandboxRecord, sandboxStartingScore).abilities;
  const tableMarkup = sandboxTable(tableId);
  const abilitiesMarkup = abilityDatalist(abilities);
  main.innerHTML = `
    <section class="reading-width surface" id="reference-detail" data-sandbox-reference="${h(idStr)}" aria-labelledby="reference-title">
      ${bodyMarkup}
    </section>
    ${tableMarkup}
    ${abilitiesMarkup}`;
  if (chapter) mountChapter({ year, group, chapter, record:sandboxRecord, heading, startingScore:sandboxStartingScore });
  return false;
}

function updateKnightBackground() {
  const summary = record.knight ? totals(record) : null;
  const showDeathArt = summary && (summary.death || knightAttributes.some((name) => summary.abilities[name] <= 3));
  document.body.toggleAttribute('data-knight-death-art', Boolean(showDeathArt));
}

function renderPlay(detailStr) {
  const year = activeYear();
  if (!record.knight || !year || detailStr === 'new') {
    main.innerHTML = setupView(record);
    return;
  }
  const step = currentPhaseStep(year);
  if (step.id === EVENT_STEP) {
    renderEvents(year);
    return;
  }
  const bodyMarkup = step.id === RECAP_STEP ? yearRecap(record, year) : guideStepMarkup(year, step, record);
  main.innerHTML = phaseLayout(year, bodyMarkup);
}

function renderEvents(yearObj) {
  const [groupIndex, chapterIndex] = yearObj.cursor;
  const group = yearObj.groups[groupIndex];
  const chapter = group?.chapters[chapterIndex];
  trace('chapter displayed', { ...chapterScope(yearObj, chapter),
    state:chapter?.pending ? 'awaiting details' : chapter?.resolved ? 'resolved' : chapter ? 'awaiting entry' : 'recap' });
  const bodyMarkup = chapter ? `
    <section class="play-event surface">
      <div data-chapter-slot></div>
      ${chapterHistory(yearObj)}
    </section>` :
    eventRecap(yearObj);
  const layoutMarkup = phaseLayout(yearObj, bodyMarkup);
  const abilitiesMarkup = abilityDatalist(totals(record).abilities);
  main.innerHTML = layoutMarkup + abilitiesMarkup;
  if (chapter) mountChapter({ year:yearObj, group, chapter });
}

function mountChapter({ year:yearObj, group:groupObj, chapter:chapterObj, record:recordObj = record, heading, startingScore }) {
  const slot = main.querySelector('[data-chapter-slot]');
  if (chapterBeforeReference?.model.chapter === chapterObj && chapterBeforeReference.model.knight === recordObj.knight) {
    slot.append(chapterBeforeReference);
    return;
  }
  const content = document.createElement('book-chapter');
  const challenge = chapterObj.id === '28' && chapterObj.step === 'outcome' ? challengeSetup(groupObj, yearObj.cursor[1]) : undefined;
  content.configure({ chapter:chapterObj, groupTitle:tables[groupObj.id].title, year:yearObj.year, knight:recordObj.knight,
    heading, startingScore, challenge, isDebugMode:isDebugMode(),
    scores:() => chapterObj.context.beneficiary === 'Heir' ? heirScores(recordObj) : totals(recordObj, startingScore).abilities });
  slot.append(content);
}

function renderReferences(idStr, stepStr) {
  const previous = main.querySelector('#reference-detail[data-reference]');
  const alreadyRendered = previous?.dataset.reference === idStr ||
    (!idStr && main.querySelector('#reference-grid[data-index-page="tables"]'));
  if (!alreadyRendered) {
    chapterBeforeReference = main.querySelector('book-chapter') || chapterBeforeReference;
    main.innerHTML = referenceView(idStr, { showPaging:isDebugMode() });
  }
  const heading = stepStr && document.getElementById(location.hash.slice(1));
  if (heading) {
    heading.focus({ preventScroll:true });
    heading.scrollIntoView({ block:'start' });
    return true;
  }
  if (alreadyRendered) return false;
  if (main.querySelector('#reference-title')) {
    focusHeadline();
    return true;
  }
  return focusReferenceButton(previous?.dataset.indexReference);
}

function focusReferenceButton(idStr) {
  if (!idStr) return false;
  const button = document.getElementById('reference-button-' + idStr);
  button?.focus();
  return Boolean(button);
}

function focusHeadline() {
  main.querySelector('h1')?.focus({ preventScroll:true });
  window.scrollTo({ top:0, behavior:'instant' });
}

function openPage(hashStr) {
  if (location.hash === '#' + hashStr) render({ focus:true });
  else location.hash = hashStr;
}

function onRouteChange(eventObj) {
  if (eventObj.newURL !== location.href) return;
  const route = currentRoute();

  // Store the distance on each entry so browser Back, Forward, and reload keep its return destination.
  if (isTableRoute(route) && history.state?.tableBackSteps === undefined) {
    const [previousPage, previousDetail] = new URL(eventObj.oldURL).hash.slice(1).split('/');
    const fromTable = previousPage === route.page && Boolean(previousDetail);
    const steps = fromTable ? (tableBackSteps ? tableBackSteps + 1 : 0) : 1;
    history.replaceState({ ...history.state, tableBackSteps:steps }, '');
  }
  tableBackSteps = history.state?.tableBackSteps ?? 0;
  renderRoute();
}

function renderRoute() {
  trace('view opened', { view:currentRoute().page, location:location.hash, year:record.activeYear });
  render({ focus:true });
}

function backFromReference() {
  if (tableBackSteps) history.go(-tableBackSteps);
  else location.replace('#' + currentRoute().page);
}

function onChapter(eventObj) {
  const detail = eventObj.detail;
  const isSandbox = currentRoute().page === 'sandbox';
  const eventRecord = isSandbox ? sandboxRecord : record;
  const year = activeYear(eventRecord);
  const [groupIndex, chapterIndex] = year.cursor;
  const chapter = year.groups[groupIndex].chapters[chapterIndex];
  const scope = chapterScope(year, chapter);
  try {
    if (detail.action === CHAPTER_ACTION.Next) {
      jumpToChapter(nextCursor(year, groupIndex, chapterIndex));
      return;
    }
    applyChapterAction({ record:eventRecord, year, detail, scope });
    if (!isSandbox) save();
    if (detail.action === CHAPTER_ACTION.Resolve) render({ focus:true });
  } catch (error) {
    trace('chapter error', { ...scope, action:detail.action, error:error.message });
    eventObj.target.error(error.message);
  }
}

function chapterScope(yearObj, chapterObj) {
  return { year:yearObj.year, cursor:yearObj.cursor,
    table:chapterObj ? tables[chapterObj.id].title : 'Event results', step:chapterObj?.step };
}

function jumpToChapter(cursorArr) {
  const isSandbox = currentRoute().page === 'sandbox';
  const year = activeYear(isSandbox ? sandboxRecord : record);
  const [groupIndex, chapterIndex] = cursorArr;
  const target = year.groups[groupIndex]?.chapters[chapterIndex];
  trace('navigate', { ...chapterScope(year, target), from:year.cursor, to:cursorArr });
  year.cursor = cursorArr;
  if (isSandbox) render({ focus:true });
  else openPhaseStep(EVENT_STEP);
}

function onForm(eventObj) {
  const form = eventObj.target;
  if (form.closest('book-chapter')) return;
  eventObj.preventDefault();
  if (form.dataset.form === 'edit-knight') return;
  try {
    if (form.dataset.form === 'add-ability') {
      const { name, score } = Object.fromEntries(new FormData(form));
      const label = addCustomAbility(record, { name, score, kind:form.dataset.kind });
      form.closest('dialog').close();
      refreshAbilitySheet();
      main.querySelector(`[data-sheet-score="${CSS.escape(label)}"]`).focus();
      save();
      return;
    }
    if (form.dataset.form === 'phase-roll') {
      const year = activeYear();
      if (submitPhaseRoll(record, year, form)) {
        updatePhaseEntryActions(year);
        save();
      }
      return;
    }
    if (form.dataset.form === 'aging-birth-year') {
      const birth = form.elements.birth;
      if (birth.reportValidity()) {
        record.knight.birthYear = birth.valueAsNumber;
        save();
        render({ focus:true });
      }
      return;
    }
    if (form.matches('[data-form="phase-entry"], [data-form="phase-note"]')) {
      const operation = eventObj.submitter?.value || (form.dataset.form === 'phase-note' ? 'save' : 'complete');
      submitPhaseEntry(form, operation, form.elements.note?.value);
    } else {
      submitRecordForm(form.dataset.form, Object.fromEntries(new FormData(form)));
    }
  } catch (error) {
    trace('form error', { form:form.dataset.form, error:error.message });
    showFormError(form, error.message);
  }
}

function submitRecordForm(formStr, dataObj) {
  switch (formStr) {
    case 'create-knight': registerKnight(record, dataObj); break;
    case 'begin-year': startYear(dataObj); break;
    case 'edit-totals': updateTotals(record, dataObj); break;
    default: return;
  }
  save();
  if (formStr === 'create-knight' || formStr === 'begin-year') openPage('play');
  else {
    render();
    main.querySelector('.sheet-accordion details[open] > summary')?.focus({ preventScroll:true });
  }
}

function startYear(dataObj) {
  const number = Number(dataObj.year);
  const alreadySaved = Object.hasOwn(record.years, number);
  const year = beginYear(record, number, dataObj.mode);
  trace(alreadySaved ? 'year resumed' : 'year opened', { year:year.year, events:year.groups.map(({ id }) => id), cursor:year.cursor });
}

function submitPhaseEntry(form, operationStr, noteStr) {
  const year = activeYear();
  const id = form.dataset.step;
  const entry = phaseEntry(year, id);
  const complete = operationStr === 'complete' || (operationStr === 'save' && entry.complete);
  const note = noteStr ?? entry.note;
  if (id === 'aging' && operationStr === 'complete') {
    const scoresForm = main.querySelector('#phase-entry-aging');
    if (!scoresForm.checkValidity()) throw new Error('Enter a valid score for each affected attribute before continuing.');
    saveAgingScores(record, year, Object.fromEntries(new FormData(scoresForm)));
  }
  savePhaseEntry(year, { id, note, complete });
  trace('phase step saved', { year:year.year, step:id, complete, note });
  const next = operationStr === 'complete' ? followingPhaseStep(id) : undefined;
  if (next) selectPhaseStep(year, next);
  save();
  if (operationStr === 'save') {
    const notes = form.closest('[data-phase-entry]').querySelector('[data-phase-notes]');
    const savedNote = phaseEntry(year, id).note;
    notes.querySelector('[data-phase-note]').textContent = savedNote;
    notes.hidden = !savedNote;
  }
  form.closest('dialog')?.close();
  if (operationStr !== 'save') render({ focus:true });
}

function updatePhaseEntryActions(yearObj) {
  const actions = main.querySelector('[data-form="phase-entry"]');
  if (actions) actions.hidden = hasPendingPhaseRoll(record, yearObj, actions.dataset.step);
}

function onChange(eventObj) {
  const field = eventObj.target;
  if (field.matches('.sandbox-status input[name="status"]:checked')) {
    sandboxStatus = field.value;
    sandboxRecord = undefined;
  } else if (field.matches('[data-phase-jump]')) openPhaseStep(field.value);
  else if (field.id === 'saved-years' && field.value) resumeSavedYear(field.value);
  else if (field.form?.dataset.form === 'edit-knight') {
    if (field.reportValidity()) saveIdentityField(field);
  } else if (field.matches('[data-household-skill] input[type="number"]')) field.reportValidity();
  else if (field.dataset.pending) {
    if (!updatePendingCheck(record, field.dataset.pending, field.checked)) return;
    refreshKnightHistory();
    save();
  }
}

function saveIdentityField(field) {
  const isBirthYear = field.name === 'birthYear';
  const value = isBirthYear ? (field.value ? field.valueAsNumber : undefined) :
    field.type === 'checkbox' ? field.checked : field.value;
  if (!updateIdentity(record, field.name, value)) return;
  if (field.name === 'firstName' || field.name === 'title') {
    main.querySelector('.year-cover-heading h1').textContent = knightName(record.knight);
  }
  if (isBirthYear) {
    main.querySelector('[data-knight-age]').textContent = knightSheetAgeText(record.knight, Number(record.activeYear));
    refreshKnightDeath();
    refreshKnightHistory();
    refreshAbilitySheet();
  }
  save();
}

function refreshAbilitySheet() {
  main.querySelector('[data-sheet-abilities]').innerHTML = abilitySheet(record);
}

function refreshKnightHistory() {
  main.querySelector('[data-sheet-history]').innerHTML = historyMarkup(records(record).reverse());
}

function refreshKnightDeath() {
  const status = main.querySelector('[data-knight-death]');
  const { death } = totals(record);
  status.textContent = knightDeathText(death);
  status.hidden = !death;
}

function savePhaseNote(field) {
  const year = activeYear();
  const id = field.closest('[data-phase-entry]').dataset.phaseEntry;
  const entry = phaseEntry(year, id);
  const note = field.innerText.trim().slice(0, 3000);
  if (note === entry.note) return;
  savePhaseEntry(year, { id, note, complete:entry.complete });
  save();
}

function openPhaseNote(control) {
  const dialog = control.closest('[data-phase-entry]').querySelector('dialog');
  const form = dialog.querySelector('form');
  form.elements.note.value = phaseEntry(activeYear(), form.dataset.step).note;
  form.querySelector('[data-form-error]')?.remove();
  dialog.showModal();
}

function resumeSavedYear(yearStr) {
  if (!Object.hasOwn(record.years, yearStr)) return;
  record.activeYear = yearStr;
  trace('year resumed', { year:yearStr, cursor:activeYear().cursor });
  save();
  openPage('play');
}

function onMainClick(eventObj) {
  const pagingLink = eventObj.target.closest('[data-reference-page]');
  if (pagingLink && eventObj.button === 0 && !eventObj.metaKey && !eventObj.ctrlKey && !eventObj.shiftKey && !eventObj.altKey) {
    eventObj.preventDefault();
    if (currentRoute().page === 'sandbox') sandboxRecord = undefined;
    history.replaceState({ ...history.state, tableBackSteps }, '', pagingLink.hash);
    renderRoute();
    return;
  }
  const control = eventObj.target.closest('button');
  if (control?.dataset.action === 'back-from-reference') {
    backFromReference();
    return;
  }
  if (!control || control.closest('book-chapter')) return;
  if (control.dataset.reference) {
    const id = control.dataset.reference;
    const isSandbox = currentRoute().page === 'sandbox';
    if (isSandbox) sandboxRecord = createSandboxRecord(id, sandboxStatus);
    openPage((isSandbox ? 'sandbox/' : 'tables/') + encodeURIComponent(id));
  }
  else if (control.dataset.group !== undefined) jumpToChapter([Number(control.dataset.group), Number(control.dataset.chapter)]);
  else if (control.dataset.resumeYear) resumeSavedYear(control.dataset.resumeYear);
  else if (control.getAttribute('aria-current') === 'step') focusHeadline();
  else if (control.dataset.phaseStep) openPhaseStep(control.dataset.phaseStep);
  else if (control.dataset.action === 'copy-year') copyYear(control);
  else if (control.dataset.action === 'add-phase-note') openPhaseNote(control);
  else if (control.dataset.action === 'cancel-phase-note') control.closest('dialog').close();
  else if (control.dataset.addAbility) openAddAbilityDialog(control);
  else if (control.dataset.action === 'cancel-add-ability') control.closest('dialog').close();
  else if (control.dataset.action === 'delete-knight') confirmDelete();
  else if (control.dataset.action === 'import-knight') importInput.click();
  else if (control.dataset.action === 'export-knight') exportKnight();
}

function openAddAbilityDialog(control) {
  const dialog = main.querySelector('[data-add-ability-dialog]');
  const form = dialog.querySelector('form');
  form.reset();
  form.dataset.kind = control.dataset.addAbility;
  const feedback = form.querySelector('[data-form-error]');
  if (feedback) feedback.hidden = true;
  dialog.querySelector('h2').textContent = control.textContent;
  dialog.showModal();
}

function openPhaseStep(stepStr) {
  const year = activeYear();
  selectPhaseStep(year, stepStr);
  trace('phase step opened', { year:year.year, step:stepStr });
  save();
  openPage('play');
}

async function copyYear(control) {
  const message = control.closest('[data-discord-message]');
  const field = message.querySelector('textarea');
  const status = message.querySelector('[role="status"]');
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = 'Copied to clipboard.';
  } catch {
    field.focus();
    field.select();
    status.textContent = 'Message selected. Use your browser’s copy command.';
  }
}

function confirmDelete() {
  confirmKnightAction({
    title:'Delete ' + knightName(record.knight) + '?',
    message:'This removes the knight, saved years, and campaign history from this browser.',
    action:'delete', label:'Delete knight'
  });
}

function confirmKnightAction({ title, message, action, label }) {
  confirmDialog.querySelector('h2').textContent = title;
  confirmDialog.querySelector('#confirm-message').textContent = message;
  const confirmButton = confirmDialog.querySelector('[data-confirm-action]');
  confirmButton.value = action;
  confirmButton.textContent = label;
  confirmDialog.returnValue = 'cancel';
  confirmDialog.showModal();
}

function completeKnightAction() {
  const incoming = pendingImport;
  pendingImport = undefined;
  if (confirmDialog.returnValue === 'delete') deleteKnight();
  if (confirmDialog.returnValue === 'import' && incoming) {
    if (incoming.current !== record) {
      reportStorage('The current knight changed. Select the file again to confirm the replacement.');
      return;
    }
    replaceKnight(incoming.candidate);
  }
}

function deleteKnight() {
  trace('knight deleted', { year:record.activeYear });
  record = blankRecord();
  save();
  openPage('play');
}

async function selectKnightImport() {
  const file = importInput.files[0];
  importInput.value = '';
  if (!file) return;
  const current = record;
  try {
    const candidate = importKnightRecord(await file.text());
    if (current !== record) throw new Error('The current knight changed. Select the file again.');
    if (!current.knight) {
      replaceKnight(candidate);
      return;
    }
    pendingImport = { current, candidate };
    confirmKnightAction({
      title:'Replace ' + knightName(current.knight) + '?',
      message:'Importing ' + knightName(candidate.knight) + ' replaces the current knight, saved years, and campaign history in this browser.',
      action:'import', label:'Replace knight'
    });
  } catch (error) {
    reportStorage(error.message);
  }
}

function replaceKnight(candidateObj) {
  try {
    saveRecord(localStorage, candidateObj);
  } catch {
    reportStorage('Browser storage could not save the import. The current record was kept.');
    return;
  }
  record = candidateObj;
  canSave = true;
  reportStorage('');
  openPage('play');
}

function exportKnight() {
  const file = new Blob([JSON.stringify(record, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = knightExportFilename(record);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function restoreRecord() {
  try {
    record = loadRecord(localStorage);
    trace('app loaded', { knight:record.knight?.firstName, status:record.knight?.status, activeYear:record.activeYear,
      savedYears:Object.keys(record.years), cursor:activeYear()?.cursor });
  } catch (error) {
    canSave = false;
    trace('load error', { error:error.message });
    reportStorage(error.message + ' A new record in this tab will stay in memory.');
  }
}

function save() {
  updateKnightBackground();
  if (!canSave) return;
  try {
    saveRecord(localStorage, record);
    trace('saved', { year:record.activeYear, cursor:activeYear()?.cursor });
    reportStorage('');
  } catch (error) {
    trace('save error', { error:error.message });
    reportStorage('Your latest changes are open in this tab. Browser storage could not save them.');
  }
}

function reportStorage(messageStr) {
  storageError.textContent = messageStr;
  storageError.hidden = !messageStr;
}

function onStorage(eventObj) {
  if (eventObj.key !== storageKey) return;
  try {
    const candidate = loadRecord(localStorage);
    record = candidate;
    canSave = true;
    reportStorage('');
    render();
  } catch {
    reportStorage('Another tab changed the saved record. The update could not be read.');
  }
}

function onMainInput(eventObj) {
  const field = eventObj.target;
  if (field.id === 'campaign-year') {
    const warning = document.getElementById('campaign-year-warning');
    const exists = field.validity.valid && Object.hasOwn(record.years, Number(field.value));
    warning.textContent = includeMarkupIf(exists, 'This year already exists. Opening it will resume your saved progress.');
  } else if (field.form?.dataset.form === 'aging-birth-year' && field.name === 'birth') {
    const label = field.labels[0].querySelector('span');
    label.textContent = agingBirthLabel(field.value, activeYear().year);
  } else if (field.form?.dataset.form === 'phase-roll' && field.name) {
    const year = activeYear();
    updatePhaseRollField(record, year, field);
    updatePhaseEntryActions(year);
    save();
  } else if (field.form?.dataset.form === 'edit-knight' && field.name && field.name !== 'birthYear') {
    const isReady = !eventObj.isComposing && field.validity.valid;
    if (isReady) saveIdentityField(field);
  } else if (field.matches('[data-phase-note]')) {
    if (!eventObj.isComposing) savePhaseNote(field);
  } else if (field.dataset.sheetScore && field.validity.valid && field.value !== '') {
    updateAbility(record, field.dataset.sheetScore, field.valueAsNumber);
    refreshKnightDeath();
    save();
  }
}

function onPhaseNoteBlur(eventObj) {
  const field = eventObj.target;
  if (!field.matches('[data-phase-note]') || !field.isConnected) return;
  const year = activeYear();
  const id = field.closest('[data-phase-entry]').dataset.phaseEntry;
  if (!year || id !== currentPhaseStep(year).id) return;
  savePhaseNote(field);
  const { note } = phaseEntry(year, id);
  if (field.innerText !== note) field.textContent = note;
  field.closest('[data-phase-notes]').hidden = !note;
}

function bindEvents() {
  main.addEventListener('chapter-action', onChapter);
  main.addEventListener('phase-fields-changed', () => {
    updatePhaseEntryActions(activeYear());
    save();
  });
  main.addEventListener('submit', onForm);
  main.addEventListener('click', onMainClick);
  main.addEventListener('change', onChange);
  main.addEventListener('focusout', onPhaseNoteBlur);
  main.addEventListener('focusin', (eventObj) => {
    if (eventObj.target.id === 'campaign-year') eventObj.target.select();
  });
  main.addEventListener('mousedown', (eventObj) => {
    const field = eventObj.target;
    if (field.id === 'campaign-year' && eventObj.button === 0 && document.activeElement !== field) {
      eventObj.preventDefault();
      field.focus();
    }
  });
  main.addEventListener('input', onMainInput);
  document.querySelector('.skip').addEventListener('click', (eventObj) => {
    eventObj.preventDefault();
    main.focus();
  });
  confirmDialog.addEventListener('close', completeKnightAction);
  importInput.addEventListener('change', selectKnightImport);
  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('error', (eventObj) => {
    trace('browser error', { year:record.activeYear, error:eventObj.message, file:eventObj.filename, line:eventObj.lineno });
  });
  window.addEventListener('unhandledrejection', (eventObj) => {
    trace('unhandled error', { year:record.activeYear, error:String(eventObj.reason) });
  });
  window.addEventListener('storage', onStorage);
}
