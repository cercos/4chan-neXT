import { expect, it, vi } from 'vitest';

vi.mock('../main/Main', () => ({ default: { handleErrors: () => {}, features: [] } }));

import Settings from './Settings';
import SearchHighlight from './SearchHighlight';

it('highlights and restores literal label text in the legacy settings search', () => {
  const supported = vi.spyOn(SearchHighlight, 'supported', 'get').mockReturnValue(false);
  const previousTerms = Settings.searchTerms;
  const root = document.createElement('div');
  const label = document.createElement('summary');
  const source = '<b>Sale</b> & sale';
  label.textContent = source;
  root.append(label);
  try {
    Settings.searchTerms = ['sale'];
    Settings.highlightSettingRow(root);
    expect(label.textContent).toBe(source);
    expect([...label.querySelectorAll('mark')].map(mark => mark.textContent)).toEqual(['Sale', 'sale']);
    expect(label.querySelector('b')).toBeNull();

    Settings.searchTerms = [];
    Settings.highlightSettingRow(root);
    expect(label.textContent).toBe(source);
    expect(label.childElementCount).toBe(0);
  } finally {
    Settings.searchTerms = previousTerms;
    supported.mockRestore();
  }
});
