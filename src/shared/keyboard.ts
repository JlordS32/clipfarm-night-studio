// Single-key shortcuts must not fire while the owner types in a field, works a dropdown list or a dialog,
// where letters mean typeahead or text.
export function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.getAttribute('role') === 'combobox' ||
    target.closest('[role="listbox"], [role="dialog"], [role="menu"]') !== null)
}
