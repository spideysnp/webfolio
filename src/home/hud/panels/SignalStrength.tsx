import { hud } from '../../../content/hud';
import { Panel } from '../Panel';
import { Sparkline } from '../widgets/Sparkline';

export function SignalStrength() {
  return (
    <Panel label="SIGNAL_STRENGTH" area="signal">
      <div className="hud-signal">
        <Sparkline values={hud.signal.series} />
        <span className="hud-big num">{hud.signal.value}</span>
      </div>
    </Panel>
  );
}
