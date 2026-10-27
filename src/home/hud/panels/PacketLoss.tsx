import { hud } from '../../../content/hud';
import { Panel } from '../Panel';
import { useBootSlot } from '../useBoot';
import { LossBar } from '../widgets/LossBar';

export function PacketLoss() {
  const boot = useBootSlot('bars');
  const { flowA, flowB, labelA, labelB } = hud.packetLoss;
  return (
    <Panel label="PACKET_LOSS" area="loss">
      <LossBar {...boot} segments={hud.packetLoss.segments} />
      {/* name before value in the markup; CSS shows the value first, as the reference does */}
      <dl className="hud-flows">
        <div>
          <dt>{labelA}</dt>
          <dd className="num" data-count="">
            {flowA}
          </dd>
        </div>
        <div>
          <dt>{labelB}</dt>
          <dd className="num" data-count="">
            {flowB}
          </dd>
        </div>
      </dl>
    </Panel>
  );
}
