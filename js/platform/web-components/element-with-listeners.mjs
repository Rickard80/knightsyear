export class ElementWithListeners extends HTMLElement {
  #listeners;

  connectedCallback() {
    this.#listeners = new AbortController();
    this.connect(this.#listeners.signal);
  }

  disconnectedCallback() {
    this.#listeners.abort();
    this.disconnect?.();
  }
}
