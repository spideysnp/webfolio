/**
 * The Home hero, assembled inside `<section id="hero">`: the photo, the fixed
 * sun/bokeh canvas, the soap bubbles, then the liquid-metal title on top. One
 * frame task marks `#hero` with `.off` while it is out of view (pausing the
 * film spin) and fades the title as it nears the top of the screen, writing
 * the opacity only when it changes.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { mediaUrl } from '../../content/projects';
import { site } from '../../content/site';
import { addFrameTask } from '../../engine/loop';
import { layout } from '../../engine/layout';
import { clamp } from '../../engine/math';
import { whenIdle } from '../../engine/slice';
import { pageHidden } from '../../shell/shellState';
import { bakeFilm } from './film';
import HeroBubbles from './HeroBubbles';
import HeroLight from './HeroLight';
import LiquidTitle from './LiquidTitle';

export default function Hero() {
  const bgRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  // the bubbles' film is a one-time paint (~15 ms): once the first frames are out, not in the start-up task
  useEffect(() => whenIdle(bakeFilm), []);

  useEffect(() => {
    const hero = bgRef.current?.parentElement;
    if (!hero) return;
    const title = hero.querySelector<HTMLElement>('.h-title');
    const h1 = hero.querySelector<HTMLElement>('#hero-title');

    // the letters' top in document coordinates, re-read only when the layout changes
    let titleTop = 0;
    const measure = () => {
      if (h1) titleTop = h1.getBoundingClientRect().top + window.scrollY;
    };
    measure();
    const offResize = layout.onResize(measure);
    const offChange = layout.onLayoutChange(measure);

    let off = hero.classList.contains('off');
    let opacity = NaN;
    const offFrame = addFrameTask({
      write: () => {
        if (pageHidden()) return;
        const on = pathRef.current === '/' && layout.inView('hero');
        if (on === off) {
          off = !on;
          hero.classList.toggle('off', off);
        }
        if (!on || !title) return;
        const vh = layout.vh || window.innerHeight;
        const o = clamp((titleTop - layout.sy - 70) / (vh * 0.22), 0, 1);
        if (o === opacity) return;
        opacity = o;
        title.style.opacity = String(o);
      },
    });

    return () => {
      offFrame();
      offResize();
      offChange();
    };
  }, []);

  return (
    <>
      <div id="heroBg" ref={bgRef} aria-hidden="true" style={{ backgroundImage: `url(${mediaUrl('grass_shore_blue_waves')})` }} />
      <HeroLight />
      <HeroBubbles />
      <LiquidTitle name={site.name} subtitle={site.subtitle} />
    </>
  );
}
