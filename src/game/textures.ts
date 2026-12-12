import * as THREE from 'three';

export interface MadridTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  plazaGranite: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  facadeWarm: THREE.CanvasTexture;
  facadeBrick: THREE.CanvasTexture;
  facadeIndustrial: THREE.CanvasTexture;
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
  // 1. Asphalt grain
  const [asphC, asphCtx] = makeCanvas(256, 256);
  asphCtx.fillStyle = '#2d3136';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 35 + (i % 24);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  const asphalt = configureTexture(asphC, 24, 24, maxAniso, true);

  // 2. Madrid granite sidewalk tiles
  const [sideC, sideCtx] = makeCanvas(256, 256);
  sideCtx.fillStyle = '#b9b2a6';
  sideCtx.fillRect(0, 0, 256, 256);
  sideCtx.strokeStyle = '#8b8378';
  sideCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = 172 + ((x * 7 + y * 13) % 18);
      sideCtx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 12})`;
      sideCtx.fillRect(x + 1, y + 1, 30, 30);
      sideCtx.strokeRect(x, y, 32, 32);
    }
  }
  const sidewalk = configureTexture(sideC, 16, 16, maxAniso, true);

  // 3. Puerta del Sol / Plaza Mayor radial cobbles
  const [plazaC, plazaCtx] = makeCanvas(256, 256);
  plazaCtx.fillStyle = '#8b8378';
  plazaCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const offset = (y / 16) % 2 === 0 ? 0 : 12;
    for (let x = -12; x < 256; x += 24) {
      const v = 148 + ((x * 11 + y * 5) % 20);
      plazaCtx.fillStyle = `rgb(${v}, ${v - 7}, ${v - 16})`;
      plazaCtx.fillRect(x + offset + 1, y + 1, 22, 14);
    }
  }
  const plazaGranite = configureTexture(plazaC, 8, 8, maxAniso, true);

  // 4. Retiro grass
  const [grassC, grassCtx] = makeCanvas(256, 256);
  grassCtx.fillStyle = '#486b3a';
  grassCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    grassCtx.fillStyle = i % 3 === 0 ? '#5b8248' : '#3a592e';
    grassCtx.fillRect(x, y, 2, 3);
  }
  const grass = configureTexture(grassC, 8, 8, maxAniso, true);

  // 5. Monumental / Castizo building facade (stucco + classical windows)
  const [facC, facCtx] = makeCanvas(256, 256);
  facCtx.fillStyle = '#e8dfd1';
  facCtx.fillRect(0, 0, 256, 256);
  // Subtle horizontal stone bands
  facCtx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < 256; y += 64) {
    facCtx.fillRect(0, y, 256, 4);
  }
  // Windows grid (4 cols x 4 rows)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 16 + col * 60;
      const wy = 14 + row * 62;
      // Stone frame
      facCtx.fillStyle = '#f5f0e6';
      facCtx.fillRect(wx - 3, wy - 3, 34, 44);
      // Dark interior glass
      facCtx.fillStyle = '#25313d';
      facCtx.fillRect(wx, wy, 28, 38);
      // Mullion + reflection
      facCtx.fillStyle = '#c8bfae';
      facCtx.fillRect(wx + 13, wy, 2, 38);
      facCtx.fillRect(wx, wy + 16, 28, 2);
      facCtx.fillStyle = 'rgba(255,255,255,0.14)';
      facCtx.fillRect(wx + 2, wy + 2, 9, 12);
    }
  }
  const facadeWarm = configureTexture(facC, 2, 2, maxAniso, true);

  // 6. Brick residential facade
  const [brC, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#b45d43';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    const off = (y / 12) % 2 === 0 ? 0 : 12;
    for (let x = -12; x < 256; x += 24) {
      const r = 166 + ((x * 5 + y * 3) % 24);
      brCtx.fillStyle = `rgb(${r}, ${Math.floor(r * 0.52)}, ${Math.floor(r * 0.37)})`;
      brCtx.fillRect(x + off + 1, y + 1, 22, 10);
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 60;
      const wy = 18 + row * 80;
      brCtx.fillStyle = '#eee6d8';
      brCtx.fillRect(wx - 3, wy - 3, 30, 44);
      brCtx.fillStyle = '#1f2933';
      brCtx.fillRect(wx, wy, 24, 38);
      brCtx.fillStyle = '#dcd5c9';
      brCtx.fillRect(wx + 11, wy, 2, 38);
    }
  }
  const facadeBrick = configureTexture(brC, 2, 2, maxAniso, true);

  // 7. Industrial corrugated steel facade
  const [indC, indCtx] = makeCanvas(256, 256);
  indCtx.fillStyle = '#70777f';
  indCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    indCtx.fillStyle = x % 16 === 0 ? '#646b73' : '#7b838b';
    indCtx.fillRect(x, 0, 4, 256);
  }
  indCtx.fillStyle = '#e59227';
  indCtx.fillRect(0, 200, 256, 18);
  const facadeIndustrial = configureTexture(indC, 2, 1, maxAniso, true);

  // 8. Radial soft contact shadow disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    asphalt,
    sidewalk,
    plazaGranite,
    grass,
    facadeWarm,
    facadeBrick,
    facadeIndustrial,
    contactShadow,
    dispose() {
      asphalt.dispose();
      sidewalk.dispose();
      plazaGranite.dispose();
      grass.dispose();
      facadeWarm.dispose();
      facadeBrick.dispose();
      facadeIndustrial.dispose();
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
