import { useLayoutEffect, useRef } from 'react';
import { hud } from '../../content/hud';
import { HudScene } from './HudScene';
import { Panel } from './Panel';
import { BootProvider, useBoot, type WidgetBootId } from './useBoot';
import { DataStream } from './panels/DataStream';
import { ForceReadout } from './panels/ForceReadout';
import { Gps } from './panels/Gps';
import { Header } from './panels/Header';
import { LookupData } from './panels/LookupData';
import { MatrixData } from './panels/MatrixData';
import { PacketLoss } from './panels/PacketLoss';
import { ServerData } from './panels/ServerData';
import { ServerStatus } from './panels/ServerStatus';
import { SignalStrength } from './panels/SignalStrength';
import { BarChart } from './widgets/BarChart';
import { Globe } from './widgets/Globe';
import { Network } from './widgets/Network';
import { RingCore } from './widgets/RingCore';
import { Scatter } from './widgets/Scatter';
import { Scope } from './widgets/Scope';
import { SectorMap } from './widgets/SectorMap';
import { Sliders } from './widgets/Sliders';
import { Transmission } from './widgets/Transmission';
import { ViewMeter } from './widgets/ViewMeter';
import { Wave } from './widgets/Wave';

/** The HUD is laid out on a fixed 1440 × 900 frame and scaled to fit the window at ≥ 1024 px. */
const FRAME_W = 1440;
const FRAME_H = 900;

/** Chart series, built once (the widgets memoise on them). */
const FLOW = [hud.packetFlow.a, hud.packetFlow.b];
const TREE = [hud.treeDepth];

/** min(1, w / 1440, h / 900): the frame's scale for a stage of w × h. */
function hudScale(w: number, h: number): number {
  return Math.min(1, w / FRAME_W, h / FRAME_H);
}

/**
 * The Systems HUD: the background2 scene, then the panel grid in reading order
 * (the grid areas place them like the reference at ≥ 1024 px; below, one column in this order).
 * It boots up when it comes into view (useBoot), then idles. Home owns the section and its h2,
 * and lazy-loads this module.
 */
export function Hud() {
  const stage = useRef<HTMLDivElement>(null);
  const { done, ctx } = useBoot(stage);
  const w = (id: WidgetBootId) => ({ t: ctx.t, ref: ctx.slot(id) });

  // layout effect: the first paint is already at the fitted scale
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    let last = '';
    const fit = () => {
      const s = String(Math.round(hudScale(el.clientWidth, el.clientHeight) * 1000) / 1000);
      if (s !== last) {
        last = s;
        el.style.setProperty('--hud-scale', s);
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <BootProvider value={ctx}>
      <div className={done ? 'hud' : 'hud is-booting'} ref={stage} aria-busy={done ? undefined : true}>
        <HudScene />
        <div className="hud-frame">
          <Header />
          <ServerStatus />
          <LookupData />
          <Gps />
          <div className="hud-core" data-boot="ring" style={{ gridArea: 'ring' }}>
            <RingCore {...w('ring')} />
          </div>
          <Panel label="TRANSMISSION" area="trans">
            <Transmission {...w('bars')} a={hud.transmission.a} b={hud.transmission.b} />
            <p className="hud-caption" aria-hidden="true">
              {hud.transmission.labels.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </p>
          </Panel>
          <Panel label="12-AT" area="scope">
            <Scope {...w('globe')} />
          </Panel>
          <Panel label="VIEW" area="view">
            <ViewMeter {...w('bars')} value={hud.view.value} levels={hud.view.levels} />
          </Panel>
          <Panel label="SLIDERS" area="sliders">
            <Sliders {...w('bars')} values={hud.sliders} />
          </Panel>
          <ForceReadout />
          <Panel label="COMPUTER_GRID" area="grid">
            <ol className="hud-code">
              {hud.grid.map((line) => (
                <li key={line} data-row="" data-type="">
                  {line}
                </li>
              ))}
            </ol>
          </Panel>
          <Panel label="LOCATION" area="loc" className="panel-big">
            <Globe {...w('globe')} />
          </Panel>
          <ServerData />
          <Panel label="TREE_DEPTH" area="tree">
            <BarChart {...w('bars')} name="tree" series={TREE} />
          </Panel>
          <Panel label="SECTOR_SCAN" area="sector">
            <SectorMap {...w('globe')} />
          </Panel>
          <DataStream />
          <SignalStrength />
          <MatrixData />
          <Panel label="PACKET_DATA_FLOW" area="flow">
            <BarChart {...w('bars')} name="flow" series={FLOW} />
          </Panel>
          <Panel label="VISUAL_ANALYSIS" area="visual">
            <Scatter {...w('scatter')} />
          </Panel>
          <PacketLoss />
          <Panel label="DIAGNOSTIC_DATA" area="diag">
            <Network {...w('network')} nodes={hud.nodes} />
          </Panel>
          <div className="hud-wave" data-boot="wave" style={{ gridArea: 'wave' }}>
            <span className="hud-rule" data-boot="rule" aria-hidden="true" />
            <Wave {...w('wave')} values={hud.wave} />
          </div>
        </div>
      </div>
    </BootProvider>
  );
}
