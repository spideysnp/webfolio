import { NavLink } from 'react-router-dom';

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/projects', label: 'Projects', end: false },
  { to: '/contact', label: 'Contact', end: false },
] as const;

/** Glass capsule nav, fixed top-right. NavLink sets aria-current="page" on the active link. */
export default function TopBar() {
  return (
    <header className="fixed top-4 right-4 z-50">
      <nav aria-label="Main" className="glass font-display flex gap-1 rounded-full p-1.5 text-sm font-semibold">
        {LINKS.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `rounded-full px-4 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-sky1 ${
                isActive ? 'bg-sky1 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]' : 'text-ink hover:bg-white/60'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
