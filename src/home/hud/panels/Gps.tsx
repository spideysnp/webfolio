import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function Gps() {
  return (
    <Panel label="GPS_DATA" area="gps">
      <dl className="hud-gps">
        <dt>LONGITUDE</dt>
        <dd>{hud.gps.lon}</dd>
        <dt>LATITUDE</dt>
        <dd>{hud.gps.lat}</dd>
      </dl>
    </Panel>
  );
}
