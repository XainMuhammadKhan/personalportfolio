import { mountPortrait } from '../../src/portrait/hero.js';
import '../../src/portrait/hero.css';

const options = JSON.parse(document.getElementById('portrait-assets').textContent);
mountPortrait(document.querySelector('.portrait-hero'), options);
