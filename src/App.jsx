import React, { useCallback, useEffect, useRef, useState } from 'react';
import GlyphPortalIntro from './portal/GlyphPortalIntro';
import Portfolio3DWorld from './experience/Portfolio3DWorld';
import Navbar from './Components/Layouts/Navbar';
import HeroSection from './Components/Sections/HeroSection';
import AboutSection from './Components/Sections/AboutSection';
import SkillsSection from './Components/Sections/SkillsSection';
import ExperienceSection from './Components/Sections/ExperienceSection';
import PortfolioSection from './Components/Sections/PortfolioSection';
import CertificationsSection from './Components/Sections/CertificationsSection';
import ContactSection from './Components/Sections/ContactSection';
import Footer from './Components/Layouts/Footer';
import SectionIndicator from './Components/Layouts/SectionIndicator';
import BackToTop from './Components/Layouts/BackToTop';
import CursorGlow from './Components/Ui/CursorGlow';
import './experience/experience.css';

function isAutomatedCrawler() {
  if (typeof navigator === 'undefined') return false;
  return /bot|crawler|spider|lighthouse|pagespeed|gtmetrix|prerender|slurp|facebookexternalhit|linkedinbot|twitterbot|gptbot|claudebot|perplexitybot/i.test(
    navigator.userAgent
  );
}

function App() {
  const [showPortal, setShowPortal] = useState(() => !isAutomatedCrawler());
  const [entered, setEntered] = useState(() => isAutomatedCrawler());
  const [arrivalSignal, setArrivalSignal] = useState(0);
  const [telemetry, setTelemetry] = useState({ progress: 0, depthZ: 15.2 });
  const hoveredProjectRef = useRef(-1);

  const handlePortalComplete = useCallback(() => {
    setShowPortal(false);
    setEntered(true);
    setArrivalSignal((n) => n + 1);

    if (window.location.hash) {
      window.setTimeout(() => {
        document.querySelector(window.location.hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 280);
    }
  }, []);

  const handleReplayPortal = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setEntered(false);
    setShowPortal(true);
  }, []);

  const handleHoverProject = useCallback((index) => {
    hoveredProjectRef.current = index;
  }, []);

  useEffect(() => {
    if (!showPortal) return undefined;
    window.scrollTo({ top: 0, behavior: 'instant' });
    return undefined;
  }, [showPortal]);

  return (
    <div className="app-shell app-shell-3d">
      {/* Live 3D Scroll-Driven WebGL World mounted immediately behind the portal for zero-lag hand-off */}
      <Portfolio3DWorld
        arrivalSignal={arrivalSignal}
        hoveredProjectRef={hoveredProjectRef}
        onTelemetry={setTelemetry}
      />

      {/* Opening Halftone Binary Glyph Portal — automatically dives into 3D space on completion */}
      {showPortal && <GlyphPortalIntro onComplete={handlePortalComplete} />}

      <div className="noise-layer" aria-hidden="true" />
      <CursorGlow />
      <Navbar onReplayPortal={handleReplayPortal} />
      <SectionIndicator telemetry={telemetry} />

      <main>
        <HeroSection entered={entered} />
        <AboutSection />
        <SkillsSection />
        <ExperienceSection />
        <PortfolioSection onHoverProject={handleHoverProject} />
        <CertificationsSection />
        <ContactSection />
      </main>

      <Footer onReplayPortal={handleReplayPortal} />
      <BackToTop />
    </div>
  );
}

export default App;
