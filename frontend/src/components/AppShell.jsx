import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { CalendarCheck, Home, MapPinned, Menu, Phone, UserCog, Wrench, X } from "lucide-react";
import EmergencyCTA from "./EmergencyCTA";
import { brand } from "../data/brand";

const sections = [
  ["services", "Services"], ["about", "About us"], ["areas", "Service areas"],
  ["reviews", "Reviews"], ["contact", "Contact"]
];
const portals = [
  ["/login/customer", "Customer", CalendarCheck],
  ["/login/engineer", "Engineer", Wrench],
  ["/login/admin", "Admin", UserCog]
];

export function BrandLogo({ className = "" }) {
  return <img className={`brand-logo ${className}`} src={brand.assets.logo} alt={brand.name} />;
}

export default function AppShell() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isDashboard = ["/admin", "/engineer", "/customer"].includes(location.pathname);

  useEffect(() => {
    setMenuOpen(false);
    const titles = {
      "/": "Heating & Plumbing in Essex",
      "/quote": "Get a Quote",
      "/customer": "Customer Dashboard",
      "/engineer": "Engineer Dashboard",
      "/admin": "Operations Dashboard"
    };
    document.title = `${titles[location.pathname] || "Heating & Plumbing Services"} | ${brand.name}`;
    if (location.hash) {
      const frame = requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="app-header">
        <div className="header-inner">
          <NavLink className="brand-lockup" to="/" aria-label={`${brand.name} home`}><BrandLogo /></NavLink>
          <button className="menu-toggle" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="site-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X /> : <Menu />}
          </button>
          <nav id="site-navigation" className={`site-navigation ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
            {sections.map(([id, label]) => <NavLink key={id} to={`/#${id}`} onClick={() => setMenuOpen(false)}>{label}</NavLink>)}
            <details className="portal-menu">
              <summary>Sign in</summary>
              <div>{portals.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</div>
            </details>
            <NavLink className="nav-quote" to="/quote" onClick={() => setMenuOpen(false)}>Get a free quote</NavLink>
          </nav>
        </div>
      </header>
      {location.pathname !== "/" && !isDashboard && <EmergencyCTA compact />}
      <main id="main" tabIndex="-1" className={isDashboard ? "page-main dashboard-main" : "page-main"}><Outlet /></main>
      {isDashboard && <nav className="dashboard-nav" aria-label="Dashboard navigation">
        <NavLink to="/"><Home size={16} /> Home</NavLink>
        <NavLink to="/areas/braintree"><MapPinned size={16} /> Areas</NavLink>
        {portals.map(([to, label, Icon]) => <NavLink key={to} to={to.replace("/login", "")}><Icon size={16} /> {label}</NavLink>)}
      </nav>}
      <footer className="site-footer" id="footer">
        <div className="footer-inner">
          <div className="footer-brand"><BrandLogo /><p>{brand.trustLine}</p></div>
          <div><h2>Explore</h2>{sections.map(([id, label]) => <NavLink key={id} to={`/#${id}`}>{label}</NavLink>)}</div>
          <div><h2>Customer access</h2>{portals.map(([to, label]) => <NavLink key={to} to={to}>{label} sign in</NavLink>)}</div>
          <div><h2>Contact</h2><a href={`tel:${brand.phoneTel}`}><Phone size={16} /> {brand.phoneDisplay}</a><p>{brand.locationLine}</p><NavLink to="/quote">Request a quote</NavLink></div>
        </div>
        <div className="footer-bottom">© {new Date().getFullYear()} {brand.name}. All rights reserved.</div>
      </footer>
    </div>
  );
}
