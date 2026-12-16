import React from 'react';
import { HiCode, HiLightBulb, HiOutlineCube, HiOutlineSparkles } from 'react-icons/hi';

const stats = [
  { value: '03+', label: 'Years of practice' },
  { value: '12+', label: 'Projects built' },
  { value: '04', label: 'Core disciplines' },
  { value: '100%', label: 'Curiosity driven' },
];

const principles = [
  { icon: HiCode, title: 'Built properly', text: 'Readable code, thoughtful architecture and interfaces that hold up beyond the demo.' },
  { icon: HiLightBulb, title: 'Purpose first', text: 'Every interaction has a job. I reduce friction before I add decoration.' },
  { icon: HiOutlineCube, title: 'End to end', text: 'Comfortable moving from UI and state to APIs, databases and deployment.' },
];

const AboutSection = () => (
  <section id="about" aria-labelledby="about-heading" className="section-wrap stage-section stage-right-focus">
    <div className="content-width">
      <div className="stage-asymmetric-grid">
        {/* Left spatial window frames the 3D Holographic Circuit Monolith */}
        <div className="stage-3d-window" aria-hidden="true">
          <div className="stage-counter-badge">
            <strong>01</strong>
            <span>/ 06</span>
          </div>
          <p className="stage-window-caption">SECTOR 01 // ARCHITECTURAL CORE</p>
        </div>

        {/* Right editorial HUD column */}
        <div className="stage-content-col">
          <header className="section-heading compact-heading">
            <span className="eyebrow"><HiOutlineSparkles /> 01 / About</span>
            <h2 id="about-heading">Developer by craft.<br /><em>Builder by nature.</em></h2>
            <p>
              I&apos;m Xain, a software engineer based in Karachi. I build across mobile and web, combining visual detail with the engineering discipline needed to make products dependable.
            </p>
          </header>

          <div className="glass-hud-panel about-story">
            <span className="panel-number">01</span>
            <p className="lead-copy">I like the difficult middle ground where design, logic and real-world constraints meet.</p>
            <p>
              My work spans <a href="#skills" className="inline-internal-link">Flutter applications, modern React experiences, Django backends</a> and practical database systems. I care about the tiny interaction and the big architectural decision in equal measure.
            </p>
            <p>
              The goal is always the same: turn a rough idea into software that feels simple, confident and genuinely useful. Explore my <a href="#projects" className="inline-internal-link">selected work</a> or <a href="#contact" className="inline-internal-link">start a conversation</a>.
            </p>
          </div>

          <div className="stats-grid stats-grid-4">
            {stats.map((stat) => (
              <div className="glass-hud-panel stat-card" key={stat.label}>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="principles-grid">
        {principles.map(({ icon: Icon, title, text }) => (
          <article className="glass-hud-panel principle-card" key={title}>
            <div className="icon-well"><Icon /></div>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export default AboutSection;
