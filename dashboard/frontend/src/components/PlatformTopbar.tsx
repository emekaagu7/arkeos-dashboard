import { Link, NavLink } from "react-router-dom";
import { ArrowUpRight, GraduationCap, Home, LayoutDashboard, Newspaper, RadioTower, Sparkles } from "lucide-react";
import "../styles/platform.css";

const NAV = [
  { to: "/", label: "Home", Icon: Home },
  { to: "/signals", label: "Signals", Icon: RadioTower },
  { to: "/terminal/deep-view", label: "Terminal", Icon: LayoutDashboard },
  { to: "/intelligence", label: "Intelligence", Icon: Sparkles },
  { to: "/education", label: "Education", Icon: GraduationCap },
  { to: "/news", label: "News", Icon: Newspaper },
] as const;

export function PlatformTopbar({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <header className={`platform-topbar platform-topbar--${tone}`}>
      <Link to="/" className="platform-topbar-brand platform-topbar-brand--lockup">
        <img src="/arkeos-logo.png" alt="Arkeos" height={32} style={{ width: "auto" }} />
      </Link>
      <nav className="platform-topbar-nav" aria-label="Arkeos platform navigation">
        {NAV.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `platform-topbar-link${isActive ? " platform-topbar-link--active" : ""}`}
          >
            <Icon size={13} />
            {label}
          </NavLink>
        ))}
      </nav>
      <Link to="/terminal/deep-view" className="platform-topbar-action">
        Open Terminal
        <ArrowUpRight size={13} />
      </Link>
    </header>
  );
}
