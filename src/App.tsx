import { useEffect, useRef } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Contact from './pages/Contact';
import Home from './pages/Home';
import Projects from './pages/Projects';
import CalmBadge from './shell/CalmBadge';
import Cursor from './shell/Cursor';
import { startKeyboard } from './shell/keyboard';
import Menu from './shell/Menu';
import { cancelGlide, startScroll } from './shell/scroll';
import Scrollbar from './shell/Scrollbar';
import { PAGE_CONTENT_ID } from './shell/scrollbarModel';
import TopBar from './shell/TopBar';

function Shell() {
  const { pathname } = useLocation();
  // The scroll and keyboard controllers read the page through a ref, so they start once.
  const page = useRef(pathname);
  useEffect(() => {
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
  // A new page starts at the top, not at the previous page's scroll position.
  useEffect(() => {
    cancelGlide();
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <TopBar />
      <Menu />
      <div id={PAGE_CONTENT_ID}>
        <Outlet />
      </div>
      <Scrollbar />
      <CalmBadge />
      <Cursor />
    </>
  );
}

/** All routes; rendered inside a router (HashRouter in main.tsx, MemoryRouter in tests). */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:slug" element={<Projects />} />
        <Route path="contact" element={<Contact />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return <AppRoutes />;
}
