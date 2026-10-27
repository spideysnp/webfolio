import { hud } from '../../../content/hud';
import { Panel, WidgetSlot } from '../Panel';

export function SignalStrength() {
  return (
    <Panel label="SIGNAL_STRENGTH" area="signal">
      <div className="hud-signal">
        <WidgetSlot name="sparkline" />
        <span className="hud-big num">{hud.signal.value}</span>
      </div>
    </Panel>
  );
}
