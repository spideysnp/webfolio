import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function ServerData() {
  return (
    <Panel label="SERVER_DATA" area="srv">
      <ol className="hud-log">
        {hud.serverLog.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </Panel>
  );
}
