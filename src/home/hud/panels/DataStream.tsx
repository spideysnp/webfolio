import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function DataStream() {
  return (
    <Panel label="DATA_STREAM" area="stream">
      <span className="hud-tag" aria-hidden="true">
        {hud.streamTag}
      </span>
      <ol className="hud-code">
        {hud.stream.map((line, i) => (
          <li key={i} data-row="" data-type="">
            {line}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
