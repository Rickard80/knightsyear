class PhaseRail extends HTMLElement {
  connectedCallback() {
    this.addEventListener('click', this.onClick);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
  }

  onClick(eventObj) {
    const step = eventObj.target.closest('button[data-phase-step]');
    if (step) this.dispatchEvent(new CustomEvent('phase-select', { bubbles:true, detail:step.dataset.phaseStep }));
  }
}

customElements.define('phase-rail', PhaseRail);
