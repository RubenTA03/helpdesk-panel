// After a failed submit, move the focus to the first field with an error,
// so keyboard and screen reader users land right where the problem is.
export function focusFirstError(form) {
  requestAnimationFrame(() => form?.querySelector('[aria-invalid="true"]')?.focus());
}
