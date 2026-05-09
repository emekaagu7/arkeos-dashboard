import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

type LandingNavId =
  | "landing"
  | "signals"
  | "terminal"
  | "intelligence"
  | "education"
  | "news"
  | "access";

const LINKS: Array<{ id: LandingNavId; label: string }> = [
  { id: "landing", label: "Home" },
  { id: "signals", label: "Signals" },
  { id: "intelligence", label: "Intelligence" },
  { id: "education", label: "Education" },
  { id: "news", label: "News" },
  { id: "access", label: "Access" },
];

export function LandingNav({
  active,
  tone = "light",
}: {
  active: LandingNavId;
  tone?: "light" | "dark";
}) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = useCallback(
    (id: LandingNavId) => {
      setMenuOpen(false);
      if (id === "landing") navigate("/");
      else if (id === "signals") navigate("/signals");
      else if (id === "terminal") navigate("/terminal");
      else if (id === "intelligence") navigate("/intelligence");
      else if (id === "education") navigate("/education");
      else if (id === "news") navigate("/news");
      else if (id === "access") navigate("/terminal");
    },
    [navigate]
  );

  const toneClass = tone === "dark" ? " lp-nav--dark" : "";

  return (
    <header className={`lp-nav${toneClass}${scrolled ? " lp-nav--scrolled" : ""}`}>
      <div className="lp-wrap lp-nav-inner">
        <button type="button" className="lp-nav-brand" onClick={() => go("landing")}>
          <div className="lp-nav-wordmark">
            Arkeos<span className="lp-nav-dot">.</span>
          </div>
        </button>

        <nav className="lp-nav-links" aria-label="Primary navigation">
          {LINKS.map((link) => (
            <button
              type="button"
              key={link.id}
              className={`lp-nav-link${link.id === active ? " active" : ""}`}
              aria-current={link.id === active ? "page" : undefined}
              onClick={() => go(link.id)}
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="lp-nav-actions">
          <button type="button" className="lp-btn lp-btn--ghost lp-btn--sm" onClick={() => go("terminal")}>
            Log in
          </button>
          <button type="button" className="lp-btn lp-btn--primary lp-btn--sm" onClick={() => go("terminal")}>
            Open Terminal <ArrowUpRight size={12} />
          </button>
        </div>

        <button className="lp-nav-hamburger" aria-label="Menu" type="button" onClick={() => setMenuOpen(!menuOpen)}>
          <span className={menuOpen ? "open" : ""} />
        </button>
      </div>

      {menuOpen && (
        <div className="lp-nav-mobile">
          {LINKS.map((link) => (
            <button
              type="button"
              key={link.id}
              className="lp-nav-mobile-link"
              onClick={() => go(link.id)}
            >
              {link.label}
            </button>
          ))}
          <button type="button" className="lp-btn lp-btn--primary lp-mobile-cta" onClick={() => go("terminal")}>
            Open Terminal <ArrowUpRight size={12} />
          </button>
        </div>
      )}
    </header>
  );
}
