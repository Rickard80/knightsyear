import { submitPhaseRoll, updatePhaseRollField } from '../../controllers/phase-actions.mjs';
import { showFormError } from '../../platform/form-controls.mjs';
import { trace } from '../../platform/trace.mjs';
import { ElementWithListeners } from '../../platform/web-components/element-with-listeners.mjs';

export class PhaseRollEditor extends ElementWithListeners {
  configure({ record:recordObj, year:yearObj }) {
    this.record = recordObj;
    this.year = yearObj;
  }

  connect(signal) {
    this.addEventListener('input', (eventObj) => this.onInput(eventObj), { signal });
    this.addEventListener('submit', (eventObj) => this.onSubmit(eventObj), { signal });
  }

  onInput(eventObj) {
    const field = eventObj.target;
    if (field.form?.dataset.form !== 'phase-roll' || !field.name) return;
    eventObj.stopPropagation();
    updatePhaseRollField(this.record, this.year, field);
    this.fieldsChanged();
  }

  onSubmit(eventObj) {
    eventObj.preventDefault();
    eventObj.stopPropagation();
    const form = eventObj.target;
    if (form.dataset.form !== 'phase-roll') return;
    try {
      if (submitPhaseRoll(this.record, this.year, form)) this.fieldsChanged();
    } catch (error) {
      trace('form error', { form:form.dataset.form, error:error.message });
      showFormError(form, error.message);
    }
  }

  fieldsChanged() {
    this.dispatchEvent(new CustomEvent('phase-fields-changed', { bubbles:true }));
  }
}

customElements.define('family-rolls', PhaseRollEditor);
