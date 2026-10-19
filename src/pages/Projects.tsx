import { Link, Navigate, useParams } from 'react-router-dom';
import { mediaUrl, projectBySlug, projects, type Project } from '../content/projects';

function Tile({ p }: { p: Project }) {
  return (
    <li>
      <Link
        to={`/projects/${p.slug}`}
        data-testid="project-tile"
        data-cursor="click to open"
        className="tile group relative block aspect-[4/3] overflow-hidden rounded-3xl bg-sky2 bg-cover bg-center shadow-lg focus-visible:outline-3 focus-visible:outline-sky1"
        style={{ backgroundImage: `url(${mediaUrl(p.image, 480)})` }}
      >
        <span className="glass absolute inset-x-3 bottom-3 rounded-2xl px-4 py-2 text-left">
          <span className="font-display block text-lg font-semibold text-ink">{p.name}</span>
          <span className="sr-only">, </span>
          <span className="block text-sm text-ink/75">{p.tags}</span>
        </span>
      </Link>
    </li>
  );
}

function Grid() {
  return (
    <>
      <h1 className="font-display mb-8 text-5xl font-bold text-ink">Projects</h1>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <Tile key={p.slug} p={p} />
        ))}
      </ul>
    </>
  );
}

function Detail({ p }: { p: Project }) {
  return (
    <article>
      <Link to="/projects" data-cursor="back" className="glass font-display inline-block rounded-full px-4 py-1.5 font-semibold text-ink">
        ← Back to projects
      </Link>
      <h1 className="font-display mt-6 text-5xl font-bold text-ink">{p.name}</h1>
      <p className="mt-2 text-lg text-ink/75">{p.tags}</p>
      <img src={mediaUrl(p.image)} alt="" className="mt-6 w-full rounded-3xl shadow-lg" />
    </article>
  );
}

/** `/projects` shows the grid; `/projects/:slug` the project; an unknown slug redirects to `/projects`. */
export default function Projects() {
  const { slug } = useParams();
  const project = slug ? projectBySlug(slug) : undefined;
  if (slug && !project) return <Navigate to="/projects" replace />;
  return (
    <main className="min-h-screen bg-gradient-to-b from-sky3 to-white px-6 pt-24 pb-16">
      <div className="mx-auto max-w-6xl">{project ? <Detail p={project} /> : <Grid />}</div>
    </main>
  );
}
