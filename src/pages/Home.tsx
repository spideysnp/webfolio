import { Component, lazy, startTransition, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { layout } from '../engine/layout';
import Hero from '../home/hero/Hero';

/** The HUD is its own chunk: fetched when the browser is idle after the first paint, mounted when near. */
const loadHud = () => import('../home/hud/Hud');
/** Prefetch only: a failure here is retried by the lazy import, and caught by HudBoundary there. */
const prefetchHud = () => void loadHud().catch(() => {});
const Hud = lazy(() => loadHud().then((m) => ({ default: m.Hud })));
/** Without requestIdleCallback (Safari), fetch this long after mounting. */
const PREFETCH_FALLBACK_MS = 1500;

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

/**
 * If the HUD chunk fails to load (a stale hash after a redeploy, a flaky network) or the HUD throws,
 * the section keeps its placeholder and the rest of the page stays.
 */
class HudBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * The Systems section's contents. Until the section is within one screen of view (and the chunk
 * has arrived) it holds an empty one-window placeholder; the section and its h2 are Home's, so the
 * layout store, the menu and the keyboard stops see #hud from the start. The mount is a transition,
 * so React renders the HUD in slices rather than one long task.
 */
function HudSlot() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (typeof requestIdleCallback === 'function') {
      const cancel = cancelIdleCallback;
      const id = requestIdleCallback(prefetchHud, { timeout: 4000 });
      return () => cancel(id);
    }
    const id = setTimeout(prefetchHud, PREFETCH_FALLBACK_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const section = ref.current?.closest('section');
    const show = () => startTransition(() => setNear(true));
    if (!section || typeof IntersectionObserver !== 'function') {
      show();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        show();
      },
      { rootMargin: '100% 0px' },
    );
    io.observe(section);
    return () => io.disconnect();
  }, []);

  const placeholder = <div ref={ref} className="hud-placeholder" aria-hidden="true" />;
  if (!near) return placeholder;
  return (
    <HudBoundary fallback={placeholder}>
      <Suspense fallback={placeholder}>
        <Hud />
      </Suspense>
    </HudBoundary>
  );
}

export default function Home() {
  return (
    <main>
      <Section id="hero">
        <Hero />
      </Section>
      <Section id="hud" bare className="hud-section">
        <h2 id="hud-title" className="sr-only">
          Systems
        </h2>
        <HudSlot />
      </Section>
      <Placeholder id="about" title="About" />
      <Placeholder id="pipeline" title="Pipeline" />
      <Placeholder id="talk" title="Say hi" />
    </main>
  );
}
