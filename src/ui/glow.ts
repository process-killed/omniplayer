/**
 * Pointer-following glow for cards.
 *
 * One delegated listener on the document, coalesced to one update per frame, and
 * it only writes two CSS custom properties. No per-card listeners, no layout
 * reads beyond the single bounding box of the hovered element.
 */
const SELECTOR = '.card, .media-row, .tools-preset, .sd-issue, .setting-row';

export function installHoverGlow(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  // Pointer-only: on touch there is no hover, so this would just be wasted work.
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return () => undefined;

  let frame = 0;
  let pending: { node: HTMLElement; x: number; y: number } | null = null;

  const apply = () => {
    frame = 0;
    if (!pending) return;
    const { node, x, y } = pending;
    const rect = node.getBoundingClientRect();
    node.style.setProperty('--glow-x', `${Math.round(x - rect.left)}px`);
    node.style.setProperty('--glow-y', `${Math.round(y - rect.top)}px`);
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null;
    if (!target) return;
    pending = { node: target, x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(apply);
  };

  document.addEventListener('pointermove', onMove, { passive: true });
  return () => {
    document.removeEventListener('pointermove', onMove);
    if (frame) cancelAnimationFrame(frame);
  };
}
