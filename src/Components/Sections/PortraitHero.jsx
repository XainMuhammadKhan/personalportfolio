import { useLayoutEffect, useRef } from 'react';
import { mountPortrait } from '../../portrait/hero';
import '../../portrait/hero.css';

export default function PortraitHero() {
  const stage = useRef(null);
  useLayoutEffect(() => {
    const element = stage.current;
    const html = document.documentElement;
    html.setAttribute('data-portrait-lock', '');
    const setCover = active => html.toggleAttribute('data-portrait-cover', active);
    setCover(element.getBoundingClientRect().bottom > 105);
    const observer = new IntersectionObserver(([entry]) => setCover(entry.isIntersecting), {
      rootMargin: '-105px 0px 0px 0px',
    });
    observer.observe(element);
    const dispose = mountPortrait(element, { assetBase: import.meta.env.BASE_URL + 'hero/', landing: document.getElementById('intro') });
    return () => {
      observer.disconnect();
      setCover(false);
      dispose();
    };
  }, []);

  return (
    <section id="hero" aria-label="Xain Khan’s interactive portrait" style={{ position: 'relative' }}>
      <a className="portrait-skip" href="#intro">Skip to portfolio</a>
      <div className="portrait-hero" ref={stage} />
    </section>
  );
}
