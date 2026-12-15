import React, { useEffect, useState } from 'react';

const sections = [
  ['intro', 'Core'],
  ['about', 'About'],
  ['skills', 'Skills'],
  ['experience', 'Experience'],
  ['projects', 'Projects'],
  ['certifications', 'Credentials'],
  ['contact', 'Contact'],
];

const SectionIndicator = ({ telemetry }) => {
  const [active, setActive] = useState('intro');

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: '-30% 0px -55%', threshold: [0, 0.2, 0.5] });

    sections.forEach(([id]) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  const progress = telemetry?.progress ?? 0;
  const depthZ = telemetry?.depthZ ?? 15.2;
  const zText = `${depthZ >= 0 ? '+' : ''}${depthZ.toFixed(1)}`;

  return (
    <aside className="hud-depth-rail" aria-label="3D depth and section navigation">
      <div className="hud-scroll-rings" aria-hidden="true" title="Scroll to fly through 3D space">
        <span />
        <span />
        <span />
      </div>

      <div className="hud-depth-track" aria-hidden="true">
        <div
          className="hud-depth-fill"
          style={{ transform: `scaleY(${Math.max(0.04, progress)})` }}
        />
      </div>

      <div className="hud-waypoints">
        {sections.map(([id, label], index) => (
          <a
            className={active === id ? 'active' : ''}
            href={`#${id}`}
            key={id}
            aria-label={label}
            title={label}
          >
            <span>{String(index).padStart(2, '0')}</span>
          </a>
        ))}
      </div>

      <div className="hud-depth-readout" aria-hidden="true">
        <span>Z</span>
        <strong>{zText}</strong>
      </div>
    </aside>
  );
};

export default SectionIndicator;
