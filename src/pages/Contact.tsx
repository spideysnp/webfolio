import { site } from '../content/site';

const linkClass = 'glass font-display block rounded-full px-6 py-3 text-lg font-semibold text-ink hover:bg-white focus-visible:outline-3 focus-visible:outline-sky1';

export default function Contact() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-sky3 to-white px-6 pt-24 pb-16 text-center">
      <h1 className="font-display text-5xl font-bold text-ink">Contact</h1>
      <ul className="mt-8 flex flex-col gap-4 sm:flex-row">
        <li>
          <a className={linkClass} href={`mailto:${site.email}`} data-cursor="write to me">
            {site.email}
          </a>
        </li>
        <li>
          <a className={linkClass} href={site.github} target="_blank" rel="noopener noreferrer" data-cursor="open">
            GitHub
          </a>
        </li>
        <li>
          <a className={linkClass} href={site.linkedin} target="_blank" rel="noopener noreferrer" data-cursor="open">
            LinkedIn
          </a>
        </li>
      </ul>
      <p className="mt-8 text-ink/75">{site.resumeNotice}</p>
    </main>
  );
}
