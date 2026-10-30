import { createPortal } from 'react-dom';
import { site } from '../content/site';

/**
 * The résumé isn't uploaded yet: a small pill above the button that was pressed (v44 `.resume-tip`).
 * Visual only (Contact's live region speaks the notice); it lives on <body> so no transformed ancestor moves it.
 */
export default function ResumeTip({ anchor, open }: { anchor: HTMLElement | null; open: boolean }) {
  if (!open || !anchor) return null;
  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.innerWidth - 16, Math.max(16, r.left + r.width / 2));
  return createPortal(
    <div aria-hidden="true" className="resume-tip" style={{ left, top: r.top - 12 }}>
      {site.resumeNotice}
    </div>,
    document.body,
  );
}
