import { Conf } from '../../globals/globals';
import FilterLists from '../../Filtering/FilterLists';
import $ from '../../platform/$';

export default function FilterListsSettings() {
  const panel = $.el('details');
  const summary = $.el('summary', { textContent: 'Subscribed lists' });
  const text = $.el('p', {
    textContent: 'Subscribe to a text list of neXT hide rules. Lists refresh hourly while you browse.',
  });
  const form = $.el('form');
  const input = $.el('input', { type: 'url', placeholder: 'https://example.com/filters.txt', required: true });
  input.setAttribute('aria-label', 'Filter list URL');
  const subscribe = $.el('button', { type: 'submit', textContent: 'Subscribe' });
  const message = $.el('p');
  message.setAttribute('role', 'status');
  const list = $.el('ul');
  const reload = $.el('button', { type: 'button', textContent: 'Reload to apply', hidden: true });
  const busy = new Set<string>();
  let renderID = 0;

  async function render() {
    const id = ++renderID;
    const { lists, changed } = await FilterLists.status();
    if (id !== renderID) return;
    $.rmAll(list);
    for (const { url, cache } of lists) {
      const row = $.el('li');
      const name = $.el('span', { textContent: url });
      name.style.overflowWrap = 'anywhere';
      const update = $.el('button', { type: 'button', textContent: 'Update now', disabled: busy.has(url) });
      const remove = $.el('button', { type: 'button', textContent: 'Remove' });
      const snapshot = cache?.snapshot;
      const status = snapshot
        ? `${snapshot.count} ${snapshot.count === 1 ? 'rule' : 'rules'} · Last checked successfully ${new Date(snapshot.lastSuccess).toLocaleString()}`
        : 'Awaiting first successful download.';
      const details = $.el('div', { textContent: busy.has(url) ? 'Updating…' : status });
      $.on(update, 'click', () => {
        busy.add(url);
        update.disabled = true;
        details.textContent = 'Updating…';
        void run(async () => {
          try {
            await FilterLists.update(url);
          } finally {
            busy.delete(url);
          }
        });
      });
      $.on(remove, 'click', () => {
        remove.disabled = true;
        void run(() => FilterLists.remove(url));
      });
      $.add(row, [name, $.tn(' '), update, $.tn(' '), remove, details]);
      if (cache?.error) $.add(row, $.el('div', { textContent: cache.error }));
      $.add(list, row);
    }
    reload.hidden = !changed;
  }

  async function run(action: () => Promise<void>) {
    message.textContent = '';
    try {
      await action();
    } catch (error) {
      message.textContent = (error as Error).message;
    } finally {
      await render().catch(() => { message.textContent = 'Could not read the saved lists.'; });
    }
  }

  $.on(form, 'submit', (event: SubmitEvent) => {
    event.preventDefault();
    subscribe.disabled = true;
    void run(async () => {
      try {
        await FilterLists.subscribe(input.value);
        input.value = '';
      } finally {
        subscribe.disabled = false;
      }
    });
  });
  $.on(reload, 'click', () => location.reload());
  $.on(panel, 'toggle', () => {
    if (panel.open) void render().catch(() => { message.textContent = 'Could not read the saved lists.'; });
  });

  $.add(form, [input, $.tn(' '), subscribe]);
  $.add(panel, [summary, text, form, message, list, reload]);
  if (!Conf['Filter']) {
    $.add(panel, $.el('p', { textContent: 'Enable Filter in Content Controls to apply subscribed lists.' }));
  }
  return panel;
}
