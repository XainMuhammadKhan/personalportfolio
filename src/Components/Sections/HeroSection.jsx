import React from 'react';
import { FaGithub, FaLinkedinIn } from 'react-icons/fa';
import { HiArrowDown, HiOutlineDocumentText, HiOutlineLocationMarker } from 'react-icons/hi';
import { HiArrowUpRight } from 'react-icons/hi2';
import TypewriterSkills from '../Ui/TypeWriterSkills';

const HeroSection = ({ entered }) => (
  <section
    id="intro"
    aria-labelledby="hero-heading"
    className={`hero hero-3d section-wrap ${entered ? 'is-entered' : ''}`}
    tabIndex="-1"
  >
    <div className="hero-3d-frame content-width">
      {/* Top HUD telemetry row */}
      <div className="hero-3d-top">
        <div className="availability-pill">
          <span className="status-dot" /> Available for selected projects
        </div>

        <div className="hero-telemetry-tag">
          <span>SYS // 00</span>
          <strong>3D SPACE ACTIVE</strong>
        </div>
      </div>

      {/* Open centerpiece viewport so the spinning 3D Orbital Cube-Ring Core shines unobstructed */}
      <div className="hero-3d-aperture" aria-hidden="true">
        <div className="aperture-corner tl" />
        <div className="aperture-corner tr" />
        <div className="aperture-corner bl" />
        <div className="aperture-corner br" />
      </div>

      {/* Bottom editorial stage inspired by the 2027 WebGL hero */}
      <div className="hero-3d-bottom">
        <div className="hero-3d-headline-col">
          <p className="hero-kicker">Hello, I&apos;m Xain Muhammad Khan</p>
          <h1 id="hero-heading" className="hero-display-title">
            BUILDING DIGITAL
            <span>EXPERIENCES.</span>
          </h1>

          <div className="role-line">
            <span className="role-label">I&apos;m a</span>
            <TypewriterSkills />
          </div>

          <p className="hero-summary">
            Full-stack and mobile developer turning ambitious ideas into fast, useful and memorable products—from polished interfaces to production-ready backends.
          </p>

          <div className="hero-actions">
            <a href="#projects" className="neo-button">
              Explore my work <HiArrowDown />
            </a>
            <a href="#contact" className="neo-button neo-button-ghost">
              Hire me <HiArrowUpRight />
            </a>
            <a
              href="/XAIN_KHAN_RESUME.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="neo-button neo-button-ghost"
            >
              Resume <HiOutlineDocumentText />
            </a>
          </div>
        </div>

        {/* Compact Developer ID Card with Portrait + Stats tucked cleanly on the right */}
        <aside className="hero-id-card glass-hud-panel" aria-label="Developer profile summary">
          <div className="hero-id-photo">
            <picture>
              <source srcSet="/projects/me.webp" type="image/webp" />
              <img
                src="/projects/me.png"
                alt="Portrait of Xain Muhammad Khan, Full-Stack and Mobile Software Engineer based in Karachi"
                width="657"
                height="900"
                loading="eager"
                decoding="async"
                fetchPriority="high"
              />
            </picture>
            <span className="hero-id-live">LIVE</span>
          </div>

          <div className="hero-id-meta">
            <div className="hero-id-stats">
              <div>
                <strong>03+</strong>
                <span>Years building</span>
              </div>
              <div>
                <strong>12+</strong>
                <span>Projects shipped</span>
              </div>
            </div>

            <div className="hero-meta hero-id-links">
              <span><HiOutlineLocationMarker /> Karachi, PK</span>
              <a href="https://github.com/XainMuhammadKhan" target="_blank" rel="noopener noreferrer">
                <FaGithub /> GitHub
              </a>
              <a href="https://www.linkedin.com/in/xain-muhammad-khan-8a746b319/" target="_blank" rel="noopener noreferrer">
                <FaLinkedinIn /> LinkedIn
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>

    <a href="#about" className="scroll-cue" aria-label="Scroll to fly through 3D portfolio">
      <span>Scroll to fly through 3D space</span>
      <HiArrowDown />
    </a>
  </section>
);

export default HeroSection;
