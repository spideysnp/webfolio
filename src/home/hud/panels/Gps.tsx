import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function Gps() {
  return (
    <Panel label="GPS_DATA" area="gps">
      <dl className="hud-gps">
        {hud.gps.map((g) => (
          <div key={g.label}>
            <dt>{g.label}</dt>
            <dd>{g.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
