import { escape as h } from '../views/markup.mjs';

class DiscordCopy extends HTMLElement {
  connectedCallback() {
    this.addEventListener('click', this.copyMessage);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.copyMessage);
  }

  async show(messagesArr) {
    const isCopied = messagesArr.length === 1 && await writeClipboard(messagesArr[0]);
    const dialog = this.querySelector('dialog');
    dialog.innerHTML = '<h2 id="discord-copy-title">Copy for Discord</h2><p class="caption">' +
      (messagesArr.length > 1 ? 'Copy and paste each message separately.' : 'Paste this message into Discord.') +
      '</p><p class="status" role="status">' + (isCopied ? 'Copied to clipboard.' : '') + '</p>' +
      '<div class="form-stack">' + messagesArr.map(messageMarkup).join('') +
      '</div><form method="dialog" class="actions"><button class="button secondary" autofocus>Close</button></form>';
    if (!dialog.open) dialog.showModal();
  }

  async copyMessage(eventObj) {
    const button = eventObj.target.closest('button[data-copy]');
    if (!button) return;
    const field = button.parentElement.querySelector('textarea');
    const status = this.querySelector('[role="status"]');
    if (await writeClipboard(field.value)) {
      status.textContent = 'Copied to clipboard.';
    } else {
      field.focus();
      field.select();
      status.textContent = 'Use your browser’s copy command to copy the selected message.';
    }
  }
}

customElements.define('discord-copy', DiscordCopy);

function messageMarkup(messageStr, index) {
  const number = index + 1;
  return '<div><label class="field"><span>Message ' + number + ' · ' + messageStr.length + ' / 2,000</span>' +
    '<textarea class="copy-text" readonly>' + h(messageStr) + '</textarea></label>' +
    '<button type="button" class="button secondary" data-copy>Copy message ' + number + '</button></div>';
}

async function writeClipboard(messageStr) {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(messageStr);
    return true;
  } catch {
    return false;
  }
}
