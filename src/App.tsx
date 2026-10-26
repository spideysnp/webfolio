import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Contact from './pages/Contact';
import Home from './pages/Home';
import Projects from './pages/Projects';
import CalmBadge from './shell/CalmBadge';
import Cursor from './shell/Cursor';
import { startKeyboard } from './shell/keyboard';
import Menu from './shell/Menu';
import PageTransition, { useShownLocation } from './shell/PageTransition';
import Ribbons from './shell/Ribbons';
import { startScroll } from './shell/scroll';
import Scrollbar from './shell/Scrollbar';
import { PAGE_CONTENT_ID } from './shell/scrollbarModel';
import { TargetPathContext } from './shell/targetLocation';
import TopBar from './shell/TopBar';

/**
 * Rendered inside `<Routes location={shown}>`, so `useLocation()` here and in every
 * child (pages, Menu, Scrollbar) is the SHOWN location: nothing acts on the page that
 * the bubble flood is about to bring in. The scroll reset happens at the swap
 * (PageTransition). Only TopBar's pill reads the target (`useTargetPathname`).
 */
function Shell() {
  const { pathname } = useLocation();
  // The scroll and keyboard controllers read the page through a ref, so they start once.
  const page = useRef(pathname);
  useLayoutEffect(() => {
    page.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const getPage = () => page.current;
    const stopScroll = startScroll(getPage);
    const stopKeyboard = startKeyboard(getPage);
    return () => {
      stopKeyboard();
      stopScroll();
    };
  }, []);
  return (
    <>
      <TopBar />
      <Menu />
      <Ribbons />
      <div id={PAGE_CONTENT_ID}>
        <Outlet />
      </div>
      <Scrollbar />
      <CalmBadge />
      <Cursor />
      <PageTransition />
    </>
  );
}

/** All routes; rendered inside a router (HashRouter in main.tsx, MemoryRouter in tests). */
export function AppRoutes() {
  const { pathname: target } = useLocation();
  const shown = useShownLocation();
  // The routes element changes only at the swap; a target change (mid-flood) just updates the context.
  // (Routes itself still reads the router's location context, so it re-renders, but with the same shown location.)
  const routes = useMemo(
    () => (
      <Routes location={shown}>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:slug" element={<Projects />} />
          <Route path="contact" element={<Contact />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    ),
    [shown],
  );
  return <TargetPathContext.Provider value={target}>{routes}</TargetPathContext.Provider>;
}

export default function App() {
  return <AppRoutes />;
}
