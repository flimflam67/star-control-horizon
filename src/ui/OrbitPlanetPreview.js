// Smooth animated shaded planet globe rendered onto the Orbit panel's dedicated canvas.
import { PLANET_ARCHETYPES } from '../data/galaxy.js';

export class OrbitPlanetPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.planet = null;
    this.time = 0;
  }

  setPlanet(planet) {
    this.planet = planet;
  }

  render(dt) {
    if (!this.planet) return;
    this.time += dt;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 122;
    const arch = PLANET_ARCHETYPES[this.planet.type] || PLANET_ARCHETYPES.barren;
    const [br, bg, bb] = arch.baseColor.map((v) => Math.round(v * 255));
    const [lr, lg, lb] = arch.landColor.map((v) => Math.round(v * 255));
    const [ar, ag, ab] = arch.atmoColor.map((v) => Math.round(v * 255));

    ctx.clearRect(0, 0, w, h);

    // Outer Rayleigh glow
    const halo = ctx.createRadialGradient(cx - 18, cy - 18, r * 0.85, cx, cy, r * 1.42);
    halo.addColorStop(0, `rgba(${ar},${ag},${ab},0.38)`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.42, 0, Math.PI * 2);
    ctx.fill();

    // Back ring
    if (this.planet.rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.26);
      ctx.strokeStyle = 'rgba(210,190,158,0.34)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.46, r * 0.36, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sphere body
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    const g = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.32, r * 0.14, cx, cy, r * 1.15);
    g.addColorStop(0, `rgb(${Math.min(255, br + 65)},${Math.min(255, bg + 65)},${Math.min(255, bb + 65)})`);
    g.addColorStop(0.58, `rgb(${br},${bg},${bb})`);
    g.addColorStop(1, '#080c12');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Scrolling surface bands / continents / fissures
    const scroll = (this.time * 18) % 240;
    ctx.globalAlpha = arch.planetKind === 2 ? 0.8 : 0.48;
    for (let i = 0; i < 9; i++) {
      const yy = cy - r + 18 + i * 26;
      const ox = ((i * 53 + scroll) % 260) - 130;
      ctx.fillStyle = `rgb(${lr},${lg},${lb})`;
      ctx.beginPath();
      if (arch.planetKind === 3) {
        ctx.fillRect(cx - r, yy, r * 2, 11 + (i % 3) * 4);
      } else {
        ctx.ellipse(cx + ox, yy, 36 + (i % 3) * 16, 10 + (i % 2) * 8, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Shadow terminator
    ctx.globalAlpha = 1;
    const term = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.25, r * 0.35, cx + r * 0.4, cy + r * 0.3, r * 1.25);
    term.addColorStop(0, 'rgba(0,0,0,0)');
    term.addColorStop(0.65, 'rgba(4,7,12,0.52)');
    term.addColorStop(1, 'rgba(2,4,8,0.92)');
    ctx.fillStyle = term;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Animated crimson Slave Shield hex lattice
    if (this.planet.type === 'shielded') {
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${0.36 + 0.16 * Math.sin(this.time * 2.4)})`;
      ctx.lineWidth = 1.2;
      const step = 22;
      for (let y = cy - r; y <= cy + r; y += step * 0.86) {
        const shift = (Math.round(y / step) % 2) * (step / 2);
        for (let x = cx - r; x <= cx + r; x += step) {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
            const px = x + shift + Math.cos(a) * 11;
            const py = y + Math.sin(a) * 11;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    }

    ctx.restore();

    // Rim highlight
    ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.5)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Front ring
    if (this.planet.rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.26);
      ctx.strokeStyle = 'rgba(220,200,165,0.48)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.46, r * 0.36, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }
  }
}
