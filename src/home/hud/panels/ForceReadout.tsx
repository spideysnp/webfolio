import { hud } from '../../../content/hud';
import { Panel } from '../Panel';
import { Dial } from '../widgets/Dial';

export function ForceReadout() {
  return (
    <Panel label="FORCE" area="force">
      <div className="hud-force">
        <Dial values={hud.force} />
        <ol className="hud-force-nums num">
          {hud.force.map((v, i) => (
            <li key={i}>{String(v).padStart(2, '0')}</li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
