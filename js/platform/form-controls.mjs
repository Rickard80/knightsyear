export function showFormError(form, messageStr) {
  let feedback = form.querySelector('[data-form-error]');
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.dataset.formError = '';
    feedback.setAttribute('role', 'alert');
    feedback.className = 'error';
    form.append(feedback);
  }
  feedback.textContent = messageStr;
  feedback.hidden = false;
}

const CHECKED = 'on';
const UNCHECKED = '';

export function savedRollFieldValue(field) {
  if (field.type !== 'checkbox') return field.value;
  return field.checked ? CHECKED : UNCHECKED;
}
