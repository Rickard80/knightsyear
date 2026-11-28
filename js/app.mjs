import './components/page-cover.mjs';
import './components/book-chapter.mjs';
import './components/branch-tree.mjs';
import './components/discord-copy.mjs';
import { applyChapterAction } from './controllers/chapter-actions.mjs';
import { registerKnight, updateAbility, updateIdentity, updatePendingCheck, updateTotals } from './controllers/knight-actions.mjs';
import { tables } from './domain/tables.mjs';
import { beginYear, blankRecord, heirScores, knightName, nextCursor, openYearlyBranch, totals } from './domain/playbook.mjs';
import { EVENT_STEP, RECAP_STEP, currentPhaseStep, followingPhaseStep, phaseEntry, savePhaseEntry, selectPhaseStep } from './domain/winter-phase.mjs';
import { discordMessages } from './views/discord-messages.mjs';
import { loadRecord, saveRecord, storageKey } from './platform/record-storage.mjs';
import { trace } from './platform/trace.mjs';
import { chapterHistory, eventRecap, visibleChapter, yearRecap } from './views/event-views.mjs';
import { knightSheet } from './views/knight-sheet-view.mjs';
import { guideStepMarkup, phaseLayout, phaseReference } from './views/phase-views.mjs';
import { abilityDatalist } from './views/record-markup.mjs';
import { branchOverview, referenceView } from './views/reference-views.mjs';
import { setupView } from './views/setup-view.mjs';

const main = document.querySelector('main');
const navLinks = [...document.querySelectorAll('.site-nav [data-view]')];
const storageError = document.querySelector('#storage-error');
const confirmDialog = document.querySelector('#confirm-dialog');
const discordCopy = document.querySelector('discord-copy');
let record = blankRecord();
let canSave = true;

const currentRoute = () => {
  const [pageStr = '', detailStr = ''] = location.hash.slice(1).split('/');
  return navLinks.some((link) => link.dataset.view === pageStr) ? { page:pageStr, detail:detailStr } : { page:'play', detail:'' };
};
const activeYear = () => record.years[record.activeYear];

start();

function start() {
  restoreRecord();
  bindEvents();
  render();
}

function render({ focus = false } = {}) {
  const { page, detail } = currentRoute();
  for (const link of navLinks) {
    if (link.dataset.view === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (page === 'tables') {
    if (renderReferences(detail)) return;
  } else if (page === 'branches') main.innerHTML = branchOverview();
  else if (page === 'knight') {
    const openSection = main.querySelector('.sheet-accordion details[open]')?.id;
    main.innerHTML = record.knight ? knightSheet(record, openSection) : setupView(record, page);
  } else if (page === 'reference') main.innerHTML = phaseReference(activeYear(), detail);
  else renderPlay(detail);
  if (focus) focusHeadline();
  if (page === 'reference' && detail) document.getElementById('phase-' + detail)?.scrollIntoView({ block:'start' });
}

function renderPlay(detailStr) {
  const year = activeYear();
  if (!record.knight || !year || detailStr === 'new') {
    main.innerHTML = setupView(record);
    return;
  }
  const step = currentPhaseStep(year);
  if (step.id === EVENT_STEP) renderEvents(year);
  else if (step.id === RECAP_STEP) main.innerHTML = phaseLayout(year, yearRecap(record, year));
  else {
    const utility = ['experience','economy','glory','bonuses'].includes(step.id) ? '<a href="#knight">Open knight sheet</a>' : '';
    main.innerHTML = phaseLayout(year, guideStepMarkup(year, step, utility));
  }
}

function renderEvents(yearObj) {
  resumeYearlyBranch(yearObj);
  const [groupIndex, chapterIndex] = yearObj.cursor;
  const group = yearObj.groups[groupIndex];
  const chapter = group?.chapters[chapterIndex];
  trace('chapter displayed', { ...chapterScope(yearObj, chapter),
    state:chapter?.pending ? 'awaiting details' : chapter?.resolved ? 'resolved' : chapter ? 'awaiting entry' : 'recap' });
  const body = chapter ? '<div data-chapter-slot></div>' : eventRecap(yearObj);
  main.innerHTML = phaseLayout(yearObj, body + chapterHistory(yearObj)) + abilityDatalist(totals(record).abilities);
  if (chapter) mountChapter({ year:yearObj, group, chapter });
}

function resumeYearlyBranch(yearObj) {
  const opening = openYearlyBranch(yearObj, record.knight);
  if (!opening) return;
  trace(opening.rolled ? 'yearly auto-roll' : 'yearly branch resumed', {
    year:yearObj.year, roll:opening.result.rollDescription, result:opening.result.text, next:tables[opening.next]?.title
  });
  save();
}

function mountChapter({ year:yearObj, group:groupObj, chapter:chapterObj }) {
  const content = document.createElement('book-chapter');
  content.className = 'book-chapter';
  content.configure({ chapter:chapterObj, groupTitle:tables[groupObj.id].title, year:yearObj.year, knight:record.knight,
    scores:() => chapterObj.context.beneficiary === 'Heir' ? heirScores(record) : totals(record).abilities });
  main.querySelector('[data-chapter-slot]').append(content);
}

function renderReferences(idStr) {
  const previous = main.querySelector('#reference-detail');
  if (previous?.dataset.reference === idStr || (!idStr && main.querySelector('#reference-grid'))) return false;
  main.innerHTML = referenceView(idStr);
  if (main.querySelector('#reference-title')) {
    focusHeadline();
    return true;
  }
  if (!previous) return false;
  document.getElementById('reference-button-' + previous.dataset.indexReference)?.focus();
  return true;
}

function focusHeadline() {
  main.querySelector('h1')?.focus({ preventScroll:true });
  window.scrollTo({ top:0, behavior:'instant' });
}

function openPage(hashStr) {
  if (location.hash === '#' + hashStr) render({ focus:true });
  else location.hash = hashStr;
}

function onChapter(eventObj) {
  const detail = eventObj.detail;
  const year = activeYear();
  const [groupIndex, chapterIndex] = year.cursor;
  const chapter = year.groups[groupIndex].chapters[chapterIndex];
  const scope = chapterScope(year, chapter);
  try {
    if (detail.action === 'next') {
      jumpToChapter(nextCursor(year, groupIndex, chapterIndex));
      return;
    }
    applyChapterAction({ record, year, detail, scope });
    save();
    if (detail.action === 'resolve') render({ focus:true });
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
  const year = activeYear();
  const [groupIndex, chapterIndex] = cursorArr;
  const target = year.groups[groupIndex]?.chapters[chapterIndex];
  trace('navigate', { ...chapterScope(year, target), from:year.cursor, to:cursorArr });
  year.cursor = cursorArr;
  openPhaseStep(EVENT_STEP);
}

function onForm(eventObj) {
  const form = eventObj.target;
  if (form.closest('book-chapter')) return;
  eventObj.preventDefault();
  try {
    const values = new FormData(form);
    const data = Object.fromEntries(values);
    if (form.dataset.form === 'phase-entry') {
      submitPhaseEntry(form, eventObj.submitter?.value || 'save', data.note);
    } else {
      submitRecordForm(form.dataset.form, data, values.has('roundTable'));
    }
  } catch (error) {
    trace('form error', { form:form.dataset.form, error:error.message });
    formFeedback({ form, selector:'[data-form-error]', role:'alert', message:error.message });
  }
}

function submitRecordForm(formStr, dataObj, isRoundTable) {
  switch (formStr) {
    case 'create-knight': registerKnight(record, dataObj); break;
    case 'begin-year': startYear(dataObj); break;
    case 'edit-knight': updateIdentity(record, dataObj, isRoundTable); break;
    case 'edit-totals': updateTotals(record, dataObj); break;
    case 'add-ability': updateAbility(record, dataObj.abilityName, Number(dataObj.abilityValue)); break;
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
  const complete = operationStr === 'complete' || (operationStr !== 'reopen' && entry.complete);
  savePhaseEntry(year, { id, note:noteStr, complete });
  trace('phase step saved', { year:year.year, step:id, complete, note:noteStr });
  const shouldAdvance = operationStr === 'complete' || operationStr === 'continue';
  const next = shouldAdvance ? followingPhaseStep(id) : undefined;
  if (next) selectPhaseStep(year, next);
  save();
  if (operationStr === 'save') {
    formFeedback({ form, selector:'[data-phase-status]', role:'status', message:'Note saved.' });
  } else render({ focus:true });
}

function formFeedback({ form, selector:selectorStr, role:roleStr, message:messageStr }) {
  let feedback = form.querySelector(selectorStr);
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.setAttribute(selectorStr.slice(1, -1), '');
    feedback.setAttribute('role', roleStr);
    if (roleStr === 'alert') feedback.className = 'error';
    form.append(feedback);
  }
  feedback.textContent = messageStr;
  feedback.hidden = false;
}

function onChange(eventObj) {
  const field = eventObj.target;
  if (field.matches('[data-form="phase-entry"] textarea')) savePhaseNote(field);
  else if (field.id === 'saved-years' && field.value) resumeSavedYear(field.value);
  else if (field.dataset.pending) {
    updatePendingCheck(record, field.dataset.pending, field.checked);
    save();
  }
}

function savePhaseNote(field) {
  const year = activeYear();
  const id = field.form.dataset.step;
  const entry = phaseEntry(year, id);
  if (field.value.trim() === entry.note) return;
  savePhaseEntry(year, { id, note:field.value, complete:entry.complete });
  trace('phase note saved', { year:year.year, step:id, note:field.value });
  save();
}

function resumeSavedYear(yearStr) {
  record.activeYear = yearStr;
  trace('year resumed', { year:yearStr, cursor:activeYear().cursor });
  save();
  openPage('play');
}

function onMainClick(eventObj) {
  const control = eventObj.target.closest('button');
  if (!control || control.closest('book-chapter')) return;
  if (control.dataset.reference) openPage('tables/' + encodeURIComponent(control.dataset.reference));
  else if (control.dataset.group !== undefined) jumpToChapter([Number(control.dataset.group), Number(control.dataset.chapter)]);
  else if (control.getAttribute('aria-current') === 'step') focusHeadline();
  else if (control.dataset.phaseStep) openPhaseStep(control.dataset.phaseStep);
  else if (control.dataset.action === 'copy-year') copyYear();
  else if (control.dataset.action === 'delete-knight') confirmDelete();
}

function openPhaseStep(stepStr) {
  const year = activeYear();
  selectPhaseStep(year, stepStr);
  trace('phase step opened', { year:year.year, step:stepStr });
  save();
  openPage('play');
}

function copyYear() {
  const year = activeYear();
  const chapters = year.groups.flatMap((group) => group.chapters.filter((chapter) => chapter.resolved && visibleChapter(chapter)));
  const messages = discordMessages(record.knight, year, chapters, true);
  trace('Discord recap opened', { year:year.year, chapters:chapters.length, messages:messages.length });
  discordCopy.show(messages);
}

function confirmDelete() {
  confirmDialog.querySelector('h2').textContent = 'Delete ' + knightName(record.knight) + '?';
  confirmDialog.returnValue = 'cancel';
  confirmDialog.showModal();
}

function deleteKnight() {
  if (confirmDialog.returnValue !== 'delete') return;
  trace('knight deleted', { year:record.activeYear });
  record = blankRecord();
  save();
  openPage('play');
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

function bindEvents() {
  main.addEventListener('chapter-action', onChapter);
  main.addEventListener('submit', onForm);
  main.addEventListener('click', onMainClick);
  main.addEventListener('change', onChange);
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
  main.addEventListener('input', (eventObj) => {
    const field = eventObj.target;
    if (field.id === 'campaign-year') {
      const warning = document.getElementById('campaign-year-warning');
      const exists = field.validity.valid && Object.hasOwn(record.years, Number(field.value));
      warning.textContent = exists ? 'This year already exists. Opening it will resume your saved progress.' : '';
    } else if (field.dataset.sheetScore && field.validity.valid && field.value !== '') {
      updateAbility(record, field.dataset.sheetScore, field.valueAsNumber);
      save();
    }
  });
  document.querySelector('.skip').addEventListener('click', (eventObj) => {
    eventObj.preventDefault();
    main.focus();
  });
  confirmDialog.addEventListener('close', deleteKnight);
  window.addEventListener('hashchange', () => {
    trace('view opened', { view:currentRoute().page, location:location.hash, year:record.activeYear });
    render({ focus:true });
  });
  window.addEventListener('error', (eventObj) => {
    trace('browser error', { year:record.activeYear, error:eventObj.message, file:eventObj.filename, line:eventObj.lineno });
  });
  window.addEventListener('unhandledrejection', (eventObj) => {
    trace('unhandled error', { year:record.activeYear, error:String(eventObj.reason) });
  });
  window.addEventListener('storage', onStorage);
}
