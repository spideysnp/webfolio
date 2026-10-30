import { hud } from '../../../content/hud';
import { Panel } from '../Panel';
import { useBootSlot } from '../useBoot';
import { Sparkline } from '../widgets/Sparkline';

export function SignalStrength() {
  const boot = useBootSlot('bars');
  return (
    <Panel label="SIGNAL_STRENGTH" area="signal">
      <div className="hud-signal">
        <Sparkline {...boot} values={hud.signal.series} />
        <span className="hud-big num" data-count="">{hud.signal.value}</span>
      </div>
    </Panel>
  );
}
