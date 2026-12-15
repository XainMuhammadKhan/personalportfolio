import React, { useEffect, useState } from 'react';
import { HiMenuAlt3, HiOutlineSparkles, HiX } from 'react-icons/hi';
import { HiArrowUpRight } from 'react-icons/hi2';

const navLinks = [
  { name: 'About', href: '#about', id: 'about' },
  { name: 'Skills', href: '#skills', id: 'skills' },
  { name: 'Experience', href: '#experience', id: 'experience' },
  { name: 'Projects', href: '#projects', id: 'projects' },
  { name: 'Credentials', href: '#certifications', id: 'certifications' },
  { name: 'Contact', href: '#contact', id: 'contact' },
];

const Navbar = ({ onReplayPortal }) => {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState('intro');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const ids = ['intro', ...navLinks.map((l) => l.id)];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveId(visible.target.id);
      },
      { rootMargin: '-28% 0px -52%', threshold: [0, 0.25, 0.5] }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <header className={`site-header hud-header ${scrolled ? 'is-scrolled' : ''}`}>
      <nav className="nav-shell hud-nav-shell" aria-label="Main navigation">
        <a href="#intro" className="brand-mark" aria-label="Xain Khan home">
          <span className="brand-pulse" aria-hidden="true" />
          <span className="brand-bracket">&lt;</span>
          <span>XK</span>
          <span className="brand-bracket">/&gt;</span>
          <span className="brand-sub">PORTFOLIO</span>
        </a>

        <div className="desktop-nav">
          <ul className="nav-links hud-nav-pills">
            {navLinks.map((link) => (
              <li key={link.name}>
                <a
                  href={link.href}
                  className={activeId === link.id ? 'is-active' : ''}
                >
                  {link.name}
                </a>
              </li>
            ))}
          </ul>

          <div className="hud-nav-actions">
            {onReplayPortal && (
              <button
                type="button"
                className="hud-portal-btn"
                onClick={onReplayPortal}
                title="Replay Glyph Binary Portal"
              >
                <HiOutlineSparkles />
                <span>Portal</span>
              </button>
            )}
            <a className="neo-button neo-button-small" href="#contact">
              Hire me <HiArrowUpRight />
            </a>
          </div>
        </div>

        <button
          className="menu-button"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <HiX /> : <HiMenuAlt3 />}
        </button>

        <div className={`mobile-menu ${open ? 'is-open' : ''}`} aria-hidden={!open}>
          <ul>
            {navLinks.map((link, index) => (
              <li key={link.name}>
                <span>0{index + 1}</span>
                <a href={link.href} onClick={() => setOpen(false)}>{link.name}</a>
              </li>
            ))}
          </ul>
          <div className="mobile-menu-actions">
            {onReplayPortal && (
              <button
                type="button"
                className="neo-button neo-button-ghost"
                onClick={() => {
                  setOpen(false);
                  onReplayPortal();
                }}
              >
                <HiOutlineSparkles /> Replay Portal
              </button>
            )}
            <a
              className="neo-button"
              href="#contact"
              onClick={() => {
                setOpen(false);
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(() => {
                    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
                  });
                });
              }}
            >
              Hire me <HiArrowUpRight />
            </a>
          </div>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
