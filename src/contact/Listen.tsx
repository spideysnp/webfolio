/**
 * "A little Aero soundtrack" (v44 #listen): a ring of glass spokes around a glossy orb that react
 * to the music, bubbles rising on strong beats, and a Play/Pause button for the placeholder synth.
 * The music shares sfx.ts's AudioContext; it stops when the page goes and pauses while the tab is
 * hidden (a hidden tab slows the scheduler's timer, which would leave gaps). The canvas draws in
 * one frame task, only while the section is in view and the page isn't covered.
 */
import { useEffect, useRef, useState } from 'react';
import { isCalm } from '../engine/calm';
import { sizeCanvas, sprite } from '../engine/canvas';
import { addFrameTask } from '../engine/loop';
import { layout } from '../engine/layout';
import { withAudioContext } from '../engine/sfx';
import { getShell, pageHidden, subscribeShell } from '../shell/shellState';
import { createSynth, MUSIC_GAIN } from './synth';
import { bassOf, idleLevels, shouldSpawn, SPOKES, spokeLevel } from './vizModel';

type Bub = { x: number; y: number; vx: number; vy: number; r: number; life: number };

/** Glide a gain to `v` in ~30 ms (no click). */
function fadeTo(ac: AudioContext, node: GainNode, v: number) {
  const t = ac.currentTime;
  node.gain.cancelScheduledValues(t);
  node.gain.setTargetAtTime(v, t, 0.01);
}

const orbSprite = () =>
  sprite('listen-orb', 64, (g, S) => {
    const r = S / 2;
    const gr = g.createRadialGradient(r - r * 0.35, r - r * 0.4, 0, r, r, r);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.42, 'rgba(60,170,240,.9)');
    gr.addColorStop(1, 'rgba(60,170,240,.6)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(r, r, r - 1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2;
    g.stroke();
  });
const bubSprite = () =>
  sprite('listen-bub', 64, (g, S) => {
    const r = S / 2;
    const gr = g.createRadialGradient(r - r * 0.35, r - r * 0.4, 0, r, r, r);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.45, 'rgba(210,240,255,.9)');
    gr.addColorStop(1, 'rgba(40,150,230,.8)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.fill();
  });

export default function Listen() {
  const secRef = useRef<HTMLElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  /** The audio graph, built on the first Play and kept until the page goes. */
  const audio = useRef<{ ac: AudioContext; synth: ReturnType<typeof createSynth>; analyser: AnalyserNode; master: GainNode } | null>(null);
  /** Bumped on unmount, so a context that arrives late doesn't start music on a page that has gone. */
  const alive = useRef(true);

  /** Stop scheduling and fade out what is already ringing (the pad lasts 4.2 s); the shared context stays on for the pops. */
  const stop = () => {
    const a = audio.current;
    if (a) {
      a.synth.stop();
      fadeTo(a.ac, a.master, 0);
    }
    setPlaying(false);
  };
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  });
  const play = () => {
    withAudioContext((ac) => {
      if (!alive.current) return;
      if (!audio.current) {
        const master = ac.createGain();
        master.gain.value = MUSIC_GAIN;
        const analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.82;
        master.connect(analyser);
        analyser.connect(ac.destination);
        audio.current = { ac, synth: createSynth(ac, master), analyser, master };
      }
      const a = audio.current;
      fadeTo(ac, a.master, MUSIC_GAIN);
      a.synth.start();
      // Only claim it is playing once the browser lets audio run (it can stay suspended without a fresh gesture).
      const settle = () => {
        if (!alive.current || audio.current !== a) return;
        if (ac.state === 'running') setPlaying(true);
        else a.synth.stop();
      };
      if (ac.state === 'running') settle();
      else ac.resume().then(settle, () => a.synth.stop());
    });
  };

  useEffect(() => {
    alive.current = true;
    const onVis = () => {
      if (document.hidden && audio.current?.synth.playing) stopRef.current();
    };
    document.addEventListener('visibilitychange', onVis);
    // a page change has started: go quiet now, not when the flood swaps the page ~0.4 s later
    const offShell = subscribeShell(() => {
      if (getShell().flooding && audio.current?.synth.playing) stopRef.current();
    });
    return () => {
      alive.current = false;
      offShell();
      document.removeEventListener('visibilitychange', onVis);
      if (audio.current) {
        audio.current.synth.stop();
        audio.current.master.disconnect();
        audio.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const sec = secRef.current;
    const cv = cvRef.current;
    if (!sec || !cv) return;
    const offLayout = layout.register('listen', sec);
    let g: CanvasRenderingContext2D | null = null;
    let W = 0;
    let H = 0;
    const size = () => {
      W = sec.clientWidth;
      H = sec.clientHeight;
      g = W && H ? sizeCanvas(cv, W, H) : null;
    };
    size();
    const offResize = layout.onResize(size);

    const freq = new Uint8Array(128);
    const bubs: Bub[] = [];
    let lastBass = 0;
    const offFrame = addFrameTask({
      write: (t) => {
        if (!g || pageHidden() || !layout.inView('listen')) return;
        const calm = isCalm();
        const a = audio.current;
        const on = !!a?.synth.playing;
        if (on) a!.analyser.getByteFrequencyData(freq);
        else idleLevels(t, calm, freq);
        const bass = bassOf(freq);
        const cx = W / 2;
        const cy = H * 0.52;
        const R = Math.min(W, H) * 0.17;
        g.clearRect(0, 0, W, H);
        // a ring of glass capsules, one per band: a soft green glow, then the bright core
        g.lineCap = 'round';
        for (const core of [false, true]) {
          g.lineWidth = core ? 7 : 16;
          for (let i = 0; i < SPOKES; i++) {
            const v = spokeLevel(freq, i);
            const ang = (i / SPOKES) * Math.PI * 2 - Math.PI / 2;
            const len = 10 + v * R * 1.25;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            g.strokeStyle = core
              ? `rgba(${Math.round(120 + 70 * v)},${Math.round(220 + 35 * v)},255,${0.55 + 0.4 * v})`
              : `rgba(150,255,170,${0.1 + 0.15 * v})`;
            g.beginPath();
            g.moveTo(cx + c * (R + 14), cy + s * (R + 14));
            g.lineTo(cx + c * (R + 14 + len), cy + s * (R + 14 + len));
            g.stroke();
          }
        }
        // the glossy orb breathes with the bass
        const orbR = R * (0.92 + bass * 0.35);
        g.drawImage(orbSprite(), cx - orbR, cy - orbR, orbR * 2, orbR * 2);
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath();
        g.ellipse(cx - orbR * 0.25, cy - orbR * 0.45, orbR * 0.45, orbR * 0.2, -0.4, 0, Math.PI * 2);
        g.fill();
        // bubbles rise off the orb on each strong beat
        if (shouldSpawn(bass, lastBass, bubs.length, on, calm))
          for (let k = 0; k < 4; k++) {
            const ang = Math.random() * Math.PI * 2;
            bubs.push({ x: cx + Math.cos(ang) * orbR, y: cy + Math.sin(ang) * orbR, vx: Math.cos(ang) * 1.2, vy: -1 - Math.random() * 1.5, r: 4 + Math.random() * 10, life: 1 });
          }
        lastBass = bass;
        const spr = bubSprite();
        for (let i = bubs.length - 1; i >= 0; i--) {
          const b = bubs[i];
          b.x += b.vx;
          b.y += b.vy;
          b.vx *= 0.98;
          b.vy -= 0.02;
          b.life -= 0.008;
          if (b.life <= 0) {
            bubs.splice(i, 1);
            continue;
          }
          g.globalAlpha = b.life;
          g.drawImage(spr, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
        }
        g.globalAlpha = 1;
      },
    });
    return () => {
      offFrame();
      offResize();
      offLayout();
    };
  }, []);

  return (
    <section id="listen" ref={secRef} aria-labelledby="listen-title">
      <canvas ref={cvRef} className="listen-viz" aria-hidden="true" />
      <div className="listen-head">
        <div className="eyebrow">Listen</div>
        <h2 id="listen-title">A little Aero soundtrack</h2>
      </div>
      <button type="button" className="glass listen-play" data-cursor="play" onClick={() => (playing ? stop() : play())}>
        {playing ? '❚❚ Pause' : '▶ Play'}
      </button>
      <div className="listen-note">Placeholder music: a soft synth loop generated in the browser. Swap in your own track later.</div>
    </section>
  );
}
