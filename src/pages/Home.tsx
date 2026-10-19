import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { mediaUrl } from '../content/projects';
import { site } from '../content/site';
import { layout } from '../engine/layout';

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
      <Section id="hero" className="bg-cover bg-center" style={{ backgroundImage: `url(${mediaUrl('grass_shore_blue_waves')})` }}>
        <h1 id="hero-title" className="font-display text-7xl font-bold tracking-wide text-white [text-shadow:0_0_24px_rgba(95,216,255,0.8),0_2px_6px_rgba(11,63,107,0.45)] sm:text-9xl">
          {site.name}
        </h1>
        <p className="font-display mt-4 max-w-2xl text-sm font-medium tracking-widest text-white [text-shadow:0_1px_4px_rgba(11,63,107,0.6)] sm:text-base">
          {site.subtitle}
        </p>
      </Section>
      <Placeholder id="about" title="About" />
      <Placeholder id="pipeline" title="Pipeline" />
      <Placeholder id="talk" title="Say hi" />
    </main>
  );
}
