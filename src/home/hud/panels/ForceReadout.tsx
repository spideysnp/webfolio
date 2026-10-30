import { hud } from '../../../content/hud';
import { Panel } from '../Panel';
import { useBootSlot } from '../useBoot';
import { Dial } from '../widgets/Dial';

export function ForceReadout() {
  const boot = useBootSlot('bars');
  return (
    <Panel label="FORCE" area="force">
      <div className="hud-force">
        <Dial {...boot} values={hud.force} />
        <ol className="hud-force-nums num">
          {hud.force.map((v, i) => (
            <li key={i} data-row="" data-count="">
              {String(v).padStart(2, '0')}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
