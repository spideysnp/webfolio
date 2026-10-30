import { useEffect, useState } from 'react';
import Listen from '../contact/Listen';
import ResumeTip from '../contact/ResumeTip';
import { site } from '../content/site';

const TIP_MS = 2600;

/** Each letter rises in after the one before; words never break. Calm (html.calm) shows it at once. */
function Reveal({ text, delay = 0 }: { text: string; delay?: number }) {
  let i = 0;
  return (
    <>
      {text.split(/(\s+)/).map((tok, w) =>
        /^\s+$/.test(tok) ? (
          tok
        ) : (
          <span key={w} className="ct-word">
            {[...tok].map((ch) => (
              <span key={i} className="ct-ch" style={{ animationDelay: `${delay + i++ * 40}ms` }}>
                {ch}
              </span>
            ))}
          </span>
        ),
      )}
    </>
  );
}

const LINKS = [
  { label: 'Email', handle: site.email, href: `mailto:${site.email}`, cursor: 'email', external: false },
  { label: 'GitHub', handle: '@spideysnp', href: site.github, cursor: 'github', external: true },
  { label: 'LinkedIn', handle: '/in/ciriloperez', href: site.linkedin, cursor: 'linkedin', external: true },
] as const;

export default function Contact() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [tip, setTip] = useState(0);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(0), TIP_MS);
    return () => clearTimeout(id);
  }, [tip]);

  return (
    <main>
      <section id="contactTop">
        <div className="ct-inner">
          <div>
            <div className="eyebrow">Contact</div>
            <h1 className="ct-title">
              <Reveal text="Let's talk." />
            </h1>
            <p className="ct-line">Placeholder: a line about the roles you're looking for and the best way to reach you.</p>
          </div>
          <div className="ct-links">
            {LINKS.map((l) => (
              <a
                key={l.label}
                className="glass"
                href={l.href}
                data-cursor={l.cursor}
                {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {l.label} <em>{l.handle}</em>
              </a>
            ))}
            <button
              type="button"
              className="glass"
              data-cursor="résumé"
              onClick={(e) => {
                setAnchor(e.currentTarget);
                setTip((n) => n + 1);
              }}
            >
              Résumé <em>coming soon</em>
            </button>
          </div>
        </div>
      </section>
      <Listen />
      <ResumeTip anchor={anchor} open={tip > 0} />
      {/* always present and empty until a press, so screen readers announce the change; a new key re-announces a repeat press */}
      <div role="status" className="sr-only">
        {tip > 0 && <span key={tip}>{site.resumeNotice}</span>}
      </div>
    </main>
  );
}
