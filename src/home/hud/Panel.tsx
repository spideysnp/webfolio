import type { ReactNode } from 'react';

/**
 * A frosted-glass HUD panel: a labelled <section> placed in the `.hud` grid by its area name.
 * `data-boot` (the area name) is the hook the boot clock (Task 5) uses to find and time it.
 */
export function Panel({ label, area, className = '', children }: { label: string; area: string; className?: string; children?: ReactNode }) {
  return (
    <section aria-label={label} data-boot={area} className={`panel ${className}`} style={{ gridArea: area }}>
      <span className="panel-tab" aria-hidden="true">
        {label}
      </span>
      <span className="panel-tick panel-tick-tl" aria-hidden="true" />
      <span className="panel-tick panel-tick-tr" aria-hidden="true" />
      <span className="panel-tick panel-tick-bl" aria-hidden="true" />
      <span className="panel-tick panel-tick-br" aria-hidden="true" />
      <div className="panel-body">{children}</div>
    </section>
  );
}

/** An empty, decorative box where a graphic widget mounts (filled in by Task 4). */
export function WidgetSlot({ name, className = '' }: { name: string; className?: string }) {
  return <div className={`hud-widget ${className}`} data-widget={name} aria-hidden="true" />;
}
