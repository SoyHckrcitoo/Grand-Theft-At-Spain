import * as THREE from 'three';

export interface MadridTexturePack {
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  plazaGranite: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  facadeWarm: THREE.CanvasTexture;
  facadeBrick: THREE.CanvasTexture;
  facadeIndustrial: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  bankMarble: THREE.CanvasTexture;
  crosswalk: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createMadridTextures(maxAniso: number): MadridTexturePack {
  // 1. Crisp 512px Asphalt grain + subtle tire wear + micro-cracks
  const [asphC, asphCtx] = makeCanvas(512, 512);
  const [asphBC, asphBCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#2b2f35';
  asphCtx.fillRect(0, 0, 512, 512);
  asphBCtx.fillStyle = '#808080';
  asphBCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 14000; i++) {
    const x = (i * 131 + (i % 19) * 7) % 512;
    const y = (i * 257 + (i % 13) * 11) % 512;
    const v = 30 + (i % 28);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, 2, 2);

    const bv = 100 + (i % 56);
    asphBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    asphBCtx.fillRect(x, y, 2, 2);
  }
  // Subtle repaired tar crack lines
  asphCtx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
  asphCtx.lineWidth = 2;
  asphCtx.beginPath();
  asphCtx.moveTo(40, 120);
  asphCtx.quadraticCurveTo(180, 145, 290, 96);
  asphCtx.moveTo(310, 360);
  asphCtx.quadraticCurveTo(395, 390, 470, 355);
  asphCtx.stroke();

  const asphalt = configureTexture(asphC, 28, 28, maxAniso, true);
  const asphaltBump = configureTexture(asphBC, 28, 28, maxAniso, false);

  // 2. Madrid granite sidewalk flagstones (512x512)
  const [sideC, sideCtx] = makeCanvas(512, 512);
  sideCtx.fillStyle = '#b6afa4';
  sideCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const shade = 172 + ((x * 7 + y * 13) % 20);
      sideCtx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      sideCtx.fillRect(x + 2, y + 2, 60, 60);
      // Bevel highlight & mortar edge
      sideCtx.fillStyle = 'rgba(255,255,255,0.16)';
      sideCtx.fillRect(x + 2, y + 2, 60, 2);
      sideCtx.fillRect(x + 2, y + 2, 2, 60);
      sideCtx.strokeStyle = '#81796f';
      sideCtx.lineWidth = 2;
      sideCtx.strokeRect(x, y, 64, 64);
    }
  }
  const sidewalk = configureTexture(sideC, 16, 16, maxAniso, true);

  // 3. Puerta del Sol / Plaza Mayor herringbone granite cobbles (512x512)
  const [plazaC, plazaCtx] = makeCanvas(512, 512);
  plazaCtx.fillStyle = '#8b8378';
  plazaCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 512; x += 48) {
      const v = 148 + ((x * 11 + y * 5) % 24);
      plazaCtx.fillStyle = `rgb(${v}, ${v - 7}, ${v - 16})`;
      plazaCtx.fillRect(x + offset + 2, y + 2, 44, 28);
      plazaCtx.fillStyle = 'rgba(255,255,255,0.1)';
      plazaCtx.fillRect(x + offset + 2, y + 2, 44, 2);
    }
  }
  const plazaGranite = configureTexture(plazaC, 8, 8, maxAniso, true);

  // 4. Retiro lush grass (512x512)
  const [grassC, grassCtx] = makeCanvas(512, 512);
  grassCtx.fillStyle = '#446836';
  grassCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = (i * 89) % 512;
    const y = (i * 157) % 512;
    grassCtx.fillStyle = i % 3 === 0 ? '#5b8248' : i % 5 === 0 ? '#658f4e' : '#37552c';
    grassCtx.fillRect(x, y, 2, 4);
  }
  const grass = configureTexture(grassC, 9, 9, maxAniso, true);

  // 5. Monumental / Castizo building facade (512x512 with carved window frames, shutters & curtains)
  const [facC, facCtx] = makeCanvas(512, 512);
  const [facBC, facBCtx] = makeCanvas(512, 512);
  facCtx.fillStyle = '#e8dfd1';
  facCtx.fillRect(0, 0, 512, 512);
  facBCtx.fillStyle = '#909090';
  facBCtx.fillRect(0, 0, 512, 512);

  // Subtle stucco grain + horizontal ashlar molding lines
  for (let y = 0; y < 512; y += 128) {
    facCtx.fillStyle = 'rgba(0,0,0,0.08)';
    facCtx.fillRect(0, y, 512, 8);
    facCtx.fillStyle = 'rgba(255,255,255,0.22)';
    facCtx.fillRect(0, y + 8, 512, 3);
    facBCtx.fillStyle = '#c8c8c8';
    facBCtx.fillRect(0, y, 512, 8);
  }

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 32 + col * 120;
      const wy = 26 + row * 124;
      // Stone lintel & frame
      facCtx.fillStyle = '#f5f0e6';
      facCtx.fillRect(wx - 8, wy - 10, 72, 92);
      facCtx.fillStyle = 'rgba(0,0,0,0.16)';
      facCtx.fillRect(wx - 8, wy + 78, 72, 6);
      facBCtx.fillStyle = '#d4d4d4';
      facBCtx.fillRect(wx - 8, wy - 10, 72, 92);

      // Dark interior glass + warm curtain gradient
      const glassGrad = facCtx.createLinearGradient(wx, wy, wx, wy + 76);
      glassGrad.addColorStop(0, '#1e293b');
      glassGrad.addColorStop(0.7, '#283645');
      glassGrad.addColorStop(1, '#3b332b');
      facCtx.fillStyle = glassGrad;
      facCtx.fillRect(wx, wy, 56, 76);
      facBCtx.fillStyle = '#383838';
      facBCtx.fillRect(wx, wy, 56, 76);

      // Subtle warm interior lamp glow in 30% of windows
      if ((row * 3 + col) % 3 === 0) {
        facCtx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        facCtx.fillRect(wx + 6, wy + 34, 44, 38);
      }

      // Window mullions & glass reflection
      facCtx.fillStyle = '#d6cfc2';
      facCtx.fillRect(wx + 26, wy, 4, 76);
      facCtx.fillRect(wx, wy + 34, 56, 4);
      facCtx.fillStyle = 'rgba(255,255,255,0.18)';
      facCtx.fillRect(wx + 4, wy + 4, 18, 24);
    }
  }
  const facadeWarm = configureTexture(facC, 2, 2, maxAniso, true);
  const facadeBump = configureTexture(facBC, 2, 2, maxAniso, false);

  // 6. Brick residential facade (512x512)
  const [brC, brCtx] = makeCanvas(512, 512);
  brCtx.fillStyle = '#ad563d';
  brCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 20;
    for (let x = -20; x < 512; x += 40) {
      const r = 160 + ((x * 5 + y * 3) % 28);
      brCtx.fillStyle = `rgb(${r}, ${Math.floor(r * 0.51)}, ${Math.floor(r * 0.36)})`;
      brCtx.fillRect(x + off + 2, y + 2, 36, 12);
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 34 + col * 120;
      const wy = 32 + row * 160;
      brCtx.fillStyle = '#eee6d8';
      brCtx.fillRect(wx - 6, wy - 6, 62, 92);
      brCtx.fillStyle = '#1f2933';
      brCtx.fillRect(wx, wy, 50, 80);
      // Roll-down Spanish persiana shutter top
      brCtx.fillStyle = '#c8bfb0';
      brCtx.fillRect(wx, wy, 50, 18);
      brCtx.fillStyle = '#dcd5c9';
      brCtx.fillRect(wx + 23, wy, 4, 80);
    }
  }
  const facadeBrick = configureTexture(brC, 2, 2, maxAniso, true);

  // 7. Industrial corrugated steel facade (512x512)
  const [indC, indCtx] = makeCanvas(512, 512);
  indCtx.fillStyle = '#6f767e';
  indCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 12) {
    indCtx.fillStyle = x % 24 === 0 ? '#60676f' : '#7b838c';
    indCtx.fillRect(x, 0, 6, 512);
  }
  indCtx.fillStyle = '#e59227';
  indCtx.fillRect(0, 405, 512, 32);
  indCtx.fillStyle = '#1f2937';
  for (let x = 0; x < 512; x += 32) {
    indCtx.fillRect(x, 405, 16, 32);
  }
  const facadeIndustrial = configureTexture(indC, 2, 1, maxAniso, true);

  // 8. Banco Central Neoclassical veined marble facade (512x512)
  const [bankC, bankCtx] = makeCanvas(512, 512);
  bankCtx.fillStyle = '#ece5d6';
  bankCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    bankCtx.fillStyle = 'rgba(130, 118, 96, 0.14)';
    bankCtx.fillRect(0, y, 512, 3);
    for (let x = 0; x < 512; x += 128) {
      bankCtx.fillRect(x + ((y / 64) % 2 === 0 ? 0 : 64), y, 3, 64);
    }
  }
  // Tall classical arched bank windows
  for (let col = 0; col < 4; col++) {
    const wx = 34 + col * 120;
    for (let row = 0; row < 2; row++) {
      const wy = 46 + row * 210;
      bankCtx.fillStyle = '#d9c698';
      bankCtx.fillRect(wx - 6, wy - 6, 68, 132);
      bankCtx.fillStyle = '#1e293b';
      bankCtx.fillRect(wx, wy, 56, 120);
      bankCtx.fillStyle = '#c7a45f';
      bankCtx.fillRect(wx + 26, wy, 4, 120);
      bankCtx.fillRect(wx, wy + 58, 56, 4);
      bankCtx.fillStyle = 'rgba(255, 240, 200, 0.2)';
      bankCtx.fillRect(wx + 4, wy + 4, 18, 46);
    }
  }
  const bankMarble = configureTexture(bankC, 2, 1, maxAniso, true);

  // 9. Crosswalk zebra stripe texture
  const [cwC, cwCtx] = makeCanvas(256, 256);
  cwCtx.clearRect(0, 0, 256, 256);
  cwCtx.fillStyle = '#f5f5f4';
  for (let x = 14; x < 246; x += 48) {
    cwCtx.fillRect(x, 12, 26, 232);
  }
  const crosswalk = configureTexture(cwC, 1, 1, maxAniso, true);

  // 10. Radial soft contact shadow disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    asphalt,
    asphaltBump,
    sidewalk,
    plazaGranite,
    grass,
    facadeWarm,
    facadeBrick,
    facadeIndustrial,
    facadeBump,
    bankMarble,
    crosswalk,
    contactShadow,
    dispose() {
      asphalt.dispose();
      asphaltBump.dispose();
      sidewalk.dispose();
      plazaGranite.dispose();
      grass.dispose();
      facadeWarm.dispose();
      facadeBrick.dispose();
      facadeIndustrial.dispose();
      facadeBump.dispose();
      bankMarble.dispose();
      crosswalk.dispose();
      contactShadow.dispose();
    },
  };
}

export function createSignCanvasTexture(text: string, bgColor: string, fgColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = fgColor;
  ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
