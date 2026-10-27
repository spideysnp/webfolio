import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function ServerStatus() {
  return (
    <Panel label="SERVER_STATUS" area="status">
      <ul className="hud-status">
        {hud.serverStatus.map((s, i) => (
          <li key={s.label} data-row="">
            <span className="sr-only">{s.label} </span>
            <span className={`hud-pill ${s.state === 'ONLINE' ? 'is-on' : 'is-off'}`}>{s.state}</span>
            <span className="hud-pill-n" aria-hidden="true">
              {i + 1}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
