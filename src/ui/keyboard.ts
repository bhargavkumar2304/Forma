/**
 * When the on-screen keyboard opens, the page gets shorter and a sticky button can end up on top of
 * the field being typed in. Keep that field in view. The clearance is `scroll-margin` in base.css.
 */
const reveal = (): void => {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.scrollIntoView({ block: 'nearest' });
};
const soon = (): void => void requestAnimationFrame(reveal);

export function keepFieldVisible(): void {
  window.addEventListener('resize', soon);
  window.visualViewport?.addEventListener('resize', soon);
  document.addEventListener('focusin', soon);
}
