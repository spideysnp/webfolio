import { hud } from '../../../content/hud';

/** The title row: the typed title with its sub-label and rule (left), the badge with its tick ruler (right). */
export function Header() {
  return (
    <>
      <div className="hud-title" data-boot="title" style={{ gridArea: 'title' }}>
        <p className="hud-title-line">
          <span className="hud-title-text font-wide" data-type="title">{hud.title}</span>
          <span className="hud-sub" data-type="title">{hud.sub}</span>
        </p>
        <span className="hud-title-rule" aria-hidden="true" />
      </div>
      <div className="hud-badge" data-boot="badge" style={{ gridArea: 'badge' }}>
        <p className="hud-badge-plate font-wide">{hud.badge}</p>
        <span className="hud-badge-ruler" aria-hidden="true" />
      </div>
    </>
  );
}
