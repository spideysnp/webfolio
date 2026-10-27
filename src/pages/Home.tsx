import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { layout } from '../engine/layout';
import Hero from '../home/hero/Hero';
import { Hud } from '../home/hud/Hud';

/** A full-height section registered with the layout store under its id; `bare` drops the centred-column layout. */
function Section({ id, bare, className = '', style, children }: { id: string; bare?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    return el ? layout.register(id, el) : undefined;
  }, [id]);
  return (
    <section ref={ref} id={id} aria-labelledby={`${id}-title`} className={`relative ${bare ? '' : 'flex min-h-screen flex-col items-center justify-center px-6 text-center'} ${className}`} style={style}>
      {children}
    </section>
  );
}

function Placeholder({ id, title }: { id: string; title: string }) {
  return (
    <Section id={id} className="bg-gradient-to-b from-sky3 to-white">
      <h2 id={`${id}-title`} className="font-display text-4xl font-semibold text-ink">
        {title}
      </h2>
      <p className="mt-3 text-ink/70">Coming in a later plan.</p>
    </Section>
  );
}

export default function Home() {
  return (
    <main>
      <Section id="hero">
        <Hero />
      </Section>
      <Section id="hud" bare className="hud-section">
        <Hud />
      </Section>
      <Placeholder id="about" title="About" />
      <Placeholder id="pipeline" title="Pipeline" />
      <Placeholder id="talk" title="Say hi" />
    </main>
  );
}
