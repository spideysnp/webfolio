import { useLayoutEffect, useRef } from 'react';
import { hud } from '../../content/hud';
import { HudScene } from './HudScene';
import { Panel, WidgetSlot } from './Panel';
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

/** The HUD is laid out on a fixed 1440 × 900 frame and scaled to fit the window at ≥ 1024 px. */
const FRAME_W = 1440;
const FRAME_H = 900;

/** min(1, w / 1440, h / 900): the frame's scale for a stage of w × h. */
function hudScale(w: number, h: number): number {
  return Math.min(1, w / FRAME_W, h / FRAME_H);
}

/**
 * The Systems HUD: the background2 scene, then the panel grid in reading order
 * (the grid areas place them like the reference at ≥ 1024 px; below, one column in this order).
 */
export function Hud() {
  const stage = useRef<HTMLDivElement>(null);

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
    <div className="hud" ref={stage}>
      <HudScene />
      <h2 id="hud-title" className="sr-only">
        Systems
      </h2>
      <div className="hud-frame">
        <Header />
        <ServerStatus />
        <LookupData />
        <Gps />
        <div className="hud-core" data-boot="ring" style={{ gridArea: 'ring' }}>
          <WidgetSlot name="ring" />
        </div>
        <Panel label="TRANSMISSION" area="trans">
          <WidgetSlot name="transmission" />
          <p className="hud-caption" aria-hidden="true">
            {hud.transmission.labels.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </p>
        </Panel>
        <Panel label="12-AT" area="scope">
          <WidgetSlot name="scope" />
        </Panel>
        <Panel label="VIEW" area="view">
          <WidgetSlot name="view" />
        </Panel>
        <Panel label="SLIDERS" area="sliders">
          <WidgetSlot name="sliders" />
        </Panel>
        <ForceReadout />
        <Panel label="COMPUTER_GRID" area="grid">
          <ol className="hud-code">
            {hud.grid.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </Panel>
        <Panel label="LOCATION" area="loc" className="panel-big">
          <WidgetSlot name="globe" />
        </Panel>
        <ServerData />
        <Panel label="TREE_DEPTH" area="tree">
          <WidgetSlot name="tree" />
        </Panel>
        <Panel label="SECTOR_SCAN" area="sector">
          <WidgetSlot name="sector" />
        </Panel>
        <DataStream />
        <SignalStrength />
        <MatrixData />
        <Panel label="PACKET_DATA_FLOW" area="flow">
          <WidgetSlot name="flow" />
        </Panel>
        <Panel label="VISUAL_ANALYSIS" area="visual">
          <WidgetSlot name="scatter" />
        </Panel>
        <PacketLoss />
        <Panel label="DIAGNOSTIC_DATA" area="diag">
          <WidgetSlot name="network" />
        </Panel>
        <div className="hud-wave" data-boot="wave" style={{ gridArea: 'wave' }}>
          <WidgetSlot name="wave" />
        </div>
      </div>
    </div>
  );
}
