import { Link } from 'react-router-dom';

export default function App() {
  return (
    <>
      <nav className="glass font-display" aria-label="Main">
        <Link to="/">Home</Link>
        <Link to="/projects">Projects</Link>
        <Link to="/contact">Contact</Link>
      </nav>
      <main />
    </>
  );
}
