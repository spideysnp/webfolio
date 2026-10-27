import { hud } from '../../../content/hud';
import { Panel, WidgetSlot } from '../Panel';

export function PacketLoss() {
  return (
    <Panel label="PACKET_LOSS" area="loss">
      <WidgetSlot name="loss-bar" />
      <dl className="hud-flows">
        <div>
          <dd className="num">{hud.packetLoss.flowA}</dd>
          <dt>FLOW A</dt>
        </div>
        <div>
          <dd className="num">{hud.packetLoss.flowB}</dd>
          <dt>FLOW B</dt>
        </div>
      </dl>
    </Panel>
  );
}
