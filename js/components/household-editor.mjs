import { editHousehold, editHouseholdSkills, updateHouseholdField } from '../controllers/household-actions.mjs';
import { updateRollOutput } from '../controllers/phase-actions.mjs';
import { PhaseRollEditor } from './phase-roll-editor.mjs';

const MEMBER_BUTTONS = '[data-household-add], [data-household-remove]';
const SKILL_BUTTONS = '[data-household-skill-add], [data-household-skill-remove]';

class HouseholdEditor extends PhaseRollEditor {
  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('click', (eventObj) => this.onClick(eventObj), { signal:this.listeners.signal });
  }

  onInput(eventObj) {
    const field = eventObj.target;
    const editsKnightSheet = field.form?.dataset.form === 'edit-household' && field.name;
    if (editsKnightSheet) {
      eventObj.stopPropagation();
      if (updateHouseholdField(this.record, this.year, field)) this.fieldsChanged();
      return;
    }
    super.onInput(eventObj);
  }

  onClick(eventObj) {
    const button = eventObj.target.closest('button');
    if (!button?.form) return;
    const form = button.form;
    if (button.matches(MEMBER_BUTTONS)) editHousehold(this.record, this.year, button);
    else if (button.matches(SKILL_BUTTONS)) editHouseholdSkills(this.record, this.year, button);
    else return;

    eventObj.stopPropagation();
    if (form.dataset.form === 'phase-roll') updateRollOutput(this.record, this.year, form);
    this.fieldsChanged();
  }
}

customElements.define('household-editor', HouseholdEditor);
