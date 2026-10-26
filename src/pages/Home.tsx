import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { layout } from '../engine/layout';
import Hero from '../home/hero/Hero';

/** A full-height section registered with the layout store under its id. */
function Section({ id, className = '', style, children }: { id: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    return el ? layout.register(id, el) : undefined;
  }, [id]);
  return (
    <section ref={ref} id={id} aria-labelledby={`${id}-title`} className={`relative flex min-h-screen flex-col items-center justify-center px-6 text-center ${className}`} style={style}>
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
      <Section id="hud" className="bg-gradient-to-b from-white to-sky3">
        <h2 id="hud-title" className="font-display text-4xl font-semibold text-ink">
          Systems
        </h2>
      </Section>
      <Placeholder id="about" title="About" />
      <Placeholder id="pipeline" title="Pipeline" />
      <Placeholder id="talk" title="Say hi" />
    </main>
  );
}
