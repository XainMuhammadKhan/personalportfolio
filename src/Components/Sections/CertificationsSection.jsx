import React from 'react';
import { HiCheck, HiOutlineAcademicCap, HiOutlineBadgeCheck } from 'react-icons/hi';

const credentials = [
  { title: 'Flutter Development', type: 'Specialization', detail: 'Cross-platform mobile apps, state management and clean architecture.' },
  { title: 'Web Development', type: 'Specialization', detail: 'Responsive frontends, backend services and database-driven applications.' },
  { title: 'AI & Machine Learning', type: 'Specialization', detail: 'Applied intelligent systems, model integration and data-led features.' },
];

const CertificationsSection = () => (
  <section id="certifications" aria-labelledby="certifications-heading" className="section-wrap stage-section stage-left-focus">
    <div className="content-width">
      <div className="stage-asymmetric-grid stage-asymmetric-reverse">
        <div className="stage-content-col">
          <header className="section-heading compact-heading">
            <span className="eyebrow"><HiOutlineBadgeCheck /> 05 / Credentials</span>
            <h2 id="certifications-heading">Learning that compounds.<br /><em>Skills that ship.</em></h2>
            <p>
              A technical foundation supported by continued specialisation across my <a href="#skills" className="inline-internal-link">core stack</a>—or view my full <a href="/XAIN_KHAN_RESUME.pdf" target="_blank" rel="noopener noreferrer" className="inline-internal-link">resume PDF</a>.
            </p>
          </header>

          <div className="credential-layout">
            <article className="glass-hud-panel education-card">
              <div className="education-icon"><HiOutlineAcademicCap /></div>
              <div>
                <span className="project-type">Formal education</span>
                <h3>Bachelor&apos;s of Science in Software Engineering</h3>
                <p>Department of Computer Science (UBIT), University of Karachi</p>
              </div>
              <span className="credential-seal">SE</span>
            </article>

            <div className="credentials-grid credentials-grid-compact">
              {credentials.map((credential, index) => (
                <article className="glass-hud-panel credential-card" key={credential.title}>
                  <div className="credential-top">
                    <span>0{index + 1}</span>
                    <div className="check-well"><HiCheck /></div>
                  </div>
                  <span className="project-type">{credential.type}</span>
                  <h3>{credential.title}</h3>
                  <p>{credential.detail}</p>
                </article>
              ))}
            </div>
          </div>
        </div>

        {/* Right spatial window frames the 3D Ascension Spire */}
        <div className="stage-3d-window stage-3d-window-right" aria-hidden="true">
          <div className="stage-counter-badge">
            <strong>05</strong>
            <span>/ 06</span>
          </div>
          <p className="stage-window-caption">SECTOR 05 // ASCENSION SPIRE</p>
        </div>
      </div>
    </div>
  </section>
);

export default CertificationsSection;
