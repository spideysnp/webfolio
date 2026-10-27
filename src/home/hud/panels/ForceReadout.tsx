import { hud } from '../../../content/hud';
import { Panel, WidgetSlot } from '../Panel';

export function ForceReadout() {
  return (
    <Panel label="FORCE" area="force">
      <div className="hud-force">
        <WidgetSlot name="dial" />
        <ol className="hud-force-nums num">
          {hud.force.map((v, i) => (
            <li key={i}>{String(v).padStart(2, '0')}</li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
