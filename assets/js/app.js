/* ══════════════════════════════════════════════
   KPR 3D SIMULATOR — app.js
   ══════════════════════════════════════════════ */
import * as THREE from 'three';

// ─── Helpers ───────────────────────────────────
const fmt    = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtNum = n => Math.round(n).toLocaleString('id-ID');
const raw    = str => parseInt(String(str).replace(/\D/g, '')) || 0;

// Auto-format money input (add thousand separators on the fly)
function formatTerbilang(num) {
  if (num === 0) return '0';
  if (num >= 1e12) return (num / 1e12).toFixed(1).replace('.0', '').replace('.', ',') + ' Triliun';
  if (num >= 1e9) return (num / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + ' Miliar';
  if (num >= 1e6) return (num / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' Juta';
  if (num >= 1e3) return (num / 1e3).toFixed(1).replace('.0', '').replace('.', ',') + ' Ribu';
  return num.toString();
}

function updateTerbilang(id) {
  const el = document.getElementById(id);
  const textEl = document.getElementById(id + 'Text');
  if (el && textEl) {
    const val = raw(el.value);
    textEl.textContent = formatTerbilang(val);
  }
}

function bindMoneyInput(el) {
  el.addEventListener('input', () => {
    const digits = String(el.value).replace(/\D/g, '');
    el.value = digits ? parseInt(digits).toLocaleString('id-ID') : '';
    updateTerbilang(el.id);
  });
  el.addEventListener('focus', () => {
    // Select all on focus for easy re-entry
    setTimeout(() => el.select(), 0);
  });
}

// ─── State ─────────────────────────────────────
let scene, camera, renderer, assetGroup, animFrameId;
let isAnimating = true, wireMode = false;
let mouseDown = false, lastMouse = { x: 0, y: 0 };
let rotX = 0.3, rotY = 0.4, camDist = 7;
let currentAssetType = 'house';

// ─── ASSET DIMENSION CALCULATOR ────────────────
function calcAssetDimensions(amount, type) {
  if (type === 'house' || type === 'apartment') {
    let landArea, buildArea, floors, rooms, carports;

    const pricePerM2Land  = 5_000_000;
    const pricePerM2Build = 4_000_000;
    
    // Check for user-defined inputs
    const inBuild = document.getElementById('propBuild');
    const inLand  = document.getElementById('propLand');
    const customBuild = inBuild ? parseFloat(inBuild.value) : NaN;
    const customLand  = inLand ? parseFloat(inLand.value) : NaN;

    if (type === 'apartment') {
      buildArea = !isNaN(customBuild) && customBuild > 0 ? customBuild : Math.max(18, amount / pricePerM2Build);
      landArea  = 0;
      floors    = Math.max(1, Math.round(buildArea / 36));
      rooms     = Math.max(1, Math.floor(buildArea / 22));
      carports  = 0;
    } else {
      const landValue  = amount * 0.40;
      const buildValue = amount * 0.60;
      
      landArea  = !isNaN(customLand) && customLand > 0 ? customLand : Math.max(36, landValue  / pricePerM2Land);
      buildArea = !isNaN(customBuild) && customBuild > 0 ? customBuild : Math.max(21, buildValue / pricePerM2Build);
      
      floors    = buildArea > 120 ? 2 : 1;
      
      // Enforce physical logic: land must be at least as big as the building footprint
      const footprint = buildArea / floors;
      if (landArea < footprint) landArea = footprint * 1.2; 
      
      rooms     = Math.max(1, Math.floor(buildArea / 24));
      carports  = amount >= 400_000_000 ? 1 : 0;
    }

    // Bentuk persegi panjang (lebar : panjang ≈ 2:3)
    const ratio = 2 / 3;
    const W = Math.sqrt(landArea * ratio || buildArea * ratio);
    const L = (landArea || buildArea) / W;

    // Tinggi per lantai
    const floorH = 3.2;
    const totalH = floors * floorH;

    // Tipe rumah
    let houseType = 'Tipe 21';
    if (buildArea >= 200) houseType = 'Tipe 200+';
    else if (buildArea >= 120) houseType = 'Tipe 120';
    else if (buildArea >= 90)  houseType = 'Tipe 90';
    else if (buildArea >= 70)  houseType = 'Tipe 70';
    else if (buildArea >= 54)  houseType = 'Tipe 54';
    else if (buildArea >= 36)  houseType = 'Tipe 36';

    return {
      landArea: parseFloat(landArea.toFixed(1)),
      buildArea: parseFloat(buildArea.toFixed(1)),
      W: parseFloat(W.toFixed(1)), 
      L: parseFloat(L.toFixed(1)),
      floors, rooms, carports,
      totalH: parseFloat(totalH.toFixed(1)),
      houseType,
      label: type === 'apartment' ? 'Apartemen' : 'Rumah Tapak'
    };
  }

  // ── CAR / MOTORCYCLE ──
  const isMotor = amount < 80_000_000;
  
  const brandInput = document.getElementById('carBrand');
  const brandName = brandInput ? brandInput.value.toLowerCase() : '';

  if (isMotor) {
    let motorType = 'matic';
    if (brandName.includes('sport') || brandName.includes('ninja') || brandName.includes('cbr') || brandName.includes('r15')) motorType = 'sport';
    else if (brandName.includes('trail') || brandName.includes('crf') || brandName.includes('klx')) motorType = 'trail';
    else if (brandName.includes('pcx') || brandName.includes('nmax') || brandName.includes('aerox') || brandName.includes('lexi')) motorType = 'maxi';
    else if (brandName.includes('bebek') || brandName.includes('supra') || brandName.includes('jupiter') || brandName.includes('revo')) motorType = 'bebek';

    let baseLen  = 1.8 + (amount / 80_000_000) * 0.4;
    let baseW    = 0.7 + (amount / 80_000_000) * 0.2;
    let baseH    = 1.1 + (amount / 80_000_000) * 0.2;
    
    if (motorType === 'maxi') { baseW *= 1.3; baseLen *= 1.1; }
    if (motorType === 'sport') { baseH *= 0.9; baseLen *= 1.15; }
    if (motorType === 'trail') { baseH *= 1.2; baseW *= 0.8; }

    const cc       = Math.max(110, Math.round(amount / 200_000));
    const segment  = amount < 20_000_000 ? 'Motor Bebek / Matic Entry' :
                     amount < 40_000_000 ? 'Matic Premium / Sport 150cc' : 'Moge / Sport 250cc+';
    return {
      landArea: 0, buildArea: 0,
      W: baseW.toFixed(2), L: baseLen.toFixed(2), totalH: baseH.toFixed(2),
      cc: cc.toLocaleString('id-ID'),
      motorType,
      segment, houseType: segment, label: 'Sepeda Motor',
      floors: 0, rooms: 0, carports: 0, isMotor: true
    };
  } else {
    let carType = 'hatchback';
    if (brandName.includes('suv') || brandName.includes('pajero') || brandName.includes('fortuner') || brandName.includes('crv')) carType = 'suv';
    else if (brandName.includes('pickup') || brandName.includes('hilux') || brandName.includes('triton')) carType = 'pickup';
    else if (brandName.includes('sedan') || brandName.includes('civic') || brandName.includes('camry') || brandName.includes('corolla')) carType = 'sedan';
    else if (brandName.includes('mpv') || brandName.includes('innova') || brandName.includes('avanza') || brandName.includes('alphard')) carType = 'mpv';
    else if (brandName.includes('sport') || brandName.includes('porsche') || brandName.includes('ferrari')) carType = 'sport';

    let baseLen  = 3.5 + (amount / 800_000_000) * 1.2;
    let baseW    = 1.6 + (amount / 1_200_000_000) * 0.4;
    let baseH    = 1.4 + (amount / 2_000_000_000) * 0.3;

    if (carType === 'suv') { baseH *= 1.25; baseW *= 1.1; baseLen *= 1.1; }
    if (carType === 'pickup') { baseH *= 1.1; baseLen *= 1.3; }
    if (carType === 'sedan') { baseH *= 0.85; baseLen *= 1.2; }
    if (carType === 'mpv') { baseH *= 1.15; baseLen *= 1.15; }
    if (carType === 'sport') { baseH *= 0.7; baseW *= 1.15; baseLen *= 1.1; }

    const cc       = Math.max(1000, Math.round(amount / 400_000));
    const segment  = amount < 150_000_000 ? 'LCGC' :
                     amount < 300_000_000 ? 'Low MPV / Sedan' :
                     amount < 600_000_000 ? 'Mid SUV / Premium MPV' : 'Premium / Luxury';
    return {
      landArea: 0, buildArea: 0,
      W: baseW.toFixed(2), L: baseLen.toFixed(2), totalH: baseH.toFixed(2),
      cc: cc.toLocaleString('id-ID'),
      carType,
      segment, houseType: segment, label: 'Mobil',
      floors: 0, rooms: 0, carports: 0, isMotor: false
    };
  }
}

// ─── THREE.JS SETUP ────────────────────────────
function initThree() {
  const container = document.getElementById('canvas-container');
  const canvas    = document.getElementById('threeCanvas');

  scene    = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.Fog(0xf8fafc, 18, 40);

  camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
  camera.position.set(0, 4, camDist);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;

  // Lights
  const ambient = new THREE.AmbientLight(0xffffff, 0.7);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff5e6, 1.0);
  sun.position.set(8, 14, 10);
  sun.castShadow = true;
  scene.add(sun);

  const fillLight = new THREE.PointLight(0xbfdbfe, 0.8, 30);
  fillLight.position.set(-6, 5, -4);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight(0x60a5fa, 0.5, 20);
  rimLight.position.set(6, 2, -6);
  scene.add(rimLight);

  // Ground grid
  const grid = new THREE.GridHelper(30, 30, 0xd1d5db, 0xf3f4f6);
  scene.add(grid);

  // Ground plane
  const groundGeo = new THREE.PlaneGeometry(30, 30);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  assetGroup = new THREE.Group();
  scene.add(assetGroup);

  // Mouse controls
  canvas.addEventListener('mousedown', e => { mouseDown = true; lastMouse = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mouseup',   () => { mouseDown = false; });
  window.addEventListener('mousemove', e => {
    if (!mouseDown) return;
    rotY += (e.clientX - lastMouse.x) * 0.008;
    rotX += (e.clientY - lastMouse.y) * 0.008;
    rotX = Math.max(-1.1, Math.min(1.1, rotX));
    lastMouse = { x: e.clientX, y: e.clientY };
    hideDragHint();
  });
  canvas.addEventListener('wheel', e => {
    camDist = Math.max(3, Math.min(18, camDist + e.deltaY * 0.01));
    hideDragHint();
  });

  // Touch
  let lastTouch = null;
  canvas.addEventListener('touchstart', e => { lastTouch = e.touches[0]; });
  canvas.addEventListener('touchmove', e => {
    if (!lastTouch) return;
    const t = e.touches[0];
    rotY += (t.clientX - lastTouch.clientX) * 0.01;
    rotX += (t.clientY - lastTouch.clientY) * 0.01;
    lastTouch = t; e.preventDefault();
    hideDragHint();
  }, { passive: false });

  window.addEventListener('resize', onResize);
  animate();
}

function onResize() {
  const container = document.getElementById('canvas-container');
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
}

// ─── ANIMATION LOOP ────────────────────────────
function animate() {
  animFrameId = requestAnimationFrame(animate);
  if (isAnimating && assetGroup) {
    assetGroup.rotation.y += 0.006;
  } else if (assetGroup) {
    assetGroup.rotation.y = rotY;
    assetGroup.rotation.x = rotX * 0.3;
  }
  camera.position.x = Math.sin(rotY) * camDist;
  camera.position.z = Math.cos(rotY) * camDist;
  camera.position.y = Math.sin(rotX * 0.5) * camDist * 0.4 + 3;
  camera.lookAt(0, 1.5, 0);
  renderer.render(scene, camera);
}

// ─── BUILD HOUSE MODEL ─────────────────────────
function buildHouse(scale, dims, isApt) {
  const g = new THREE.Group();
  
  // Tie the 3D dimensions tightly to the physics dimensions (dims)
  // Let 1 meter in real life = 0.25 units in 3D
  const mToU = 0.25; 
  const W = dims.W * mToU;
  // D represents the building depth, not the land depth.
  // The building footprint = buildArea / floors. 
  // Depth of building = footprint / W_real.
  const footprint = dims.buildArea / dims.floors;
  const D = (footprint / dims.W) * mToU;
  
  const floorH = 1.4;
  const floors = Math.min(dims.floors || 1, 6);
  
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, wireframe: wireMode });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8, wireframe: wireMode });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x88ccff, emissive: 0x113355, roughness: 0.1, metalness: 0.8, wireframe: wireMode });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, wireframe: wireMode });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8, wireframe: wireMode });

  if (isApt) {
    // 🏢 APARTMENT TOWER: Tall, flat roof, wrap-around windows
    const aptW = W * 0.8;
    const aptD = D * 0.8;
    for (let f = 0; f < floors; f++) {
      const bGeo = new THREE.BoxGeometry(aptW, floorH, aptD);
      const b = new THREE.Mesh(bGeo, f===0 ? baseMat : wallMat);
      b.position.y = f * floorH + floorH / 2;
      g.add(b);
      // Windows wrap around
      const wGeo = new THREE.BoxGeometry(aptW * 0.8, floorH * 0.6, aptD * 1.05);
      const w = new THREE.Mesh(wGeo, winMat);
      w.position.y = f * floorH + floorH / 2;
      g.add(w);
    }
    // Roof
    const rGeo = new THREE.BoxGeometry(aptW, 0.2, aptD);
    const r = new THREE.Mesh(rGeo, roofMat);
    r.position.y = floors * floorH + 0.1;
    g.add(r);
    
  } else if (dims.houseType === 'Tipe 21' || dims.houseType === 'Tipe 36') {
    // 🏠 RUMAH SUBSIDI / KECIL: Small, simple pitched roof
    const bGeo = new THREE.BoxGeometry(W*0.9, floorH, D*0.9);
    const b = new THREE.Mesh(bGeo, baseMat);
    b.position.y = floorH / 2;
    g.add(b);
    
    // Roof
    const rGeo = new THREE.ConeGeometry(W*0.7, 0.8, 4);
    const r = new THREE.Mesh(rGeo, roofMat);
    r.position.y = floorH + 0.4;
    r.rotation.y = Math.PI / 4;
    g.add(r);
    
    // Door
    const dGeo = new THREE.BoxGeometry(0.3, 0.7, 0.05);
    const door = new THREE.Mesh(dGeo, doorMat);
    door.position.set(0, 0.35, D*0.45 + 0.01);
    g.add(door);
    
  } else if (dims.houseType === 'Tipe 200+' || dims.houseType === 'Tipe 120') {
    // 🏛️ MANSION / MEWAH: 2+ Floors, Garage attached, Complex Flat/Modern Roof
    const mainGeo = new THREE.BoxGeometry(W, floorH*2, D);
    const main = new THREE.Mesh(mainGeo, wallMat);
    main.position.y = floorH;
    g.add(main);
    
    // Garage extension
    const garW = W*0.5;
    const garGeo = new THREE.BoxGeometry(garW, floorH, D*0.8);
    const gar = new THREE.Mesh(garGeo, baseMat);
    gar.position.set(W/2 + garW/2, floorH/2, 0);
    g.add(gar);
    
    // Garage Door
    const gdGeo = new THREE.BoxGeometry(garW*0.8, floorH*0.8, 0.05);
    const gdMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const gd = new THREE.Mesh(gdGeo, gdMat);
    gd.position.set(W/2 + garW/2, floorH*0.4, D*0.4 + 0.01);
    g.add(gd);

    // Main Roof
    const rGeo = new THREE.BoxGeometry(W*1.1, 0.4, D*1.1);
    const r = new THREE.Mesh(rGeo, roofMat);
    r.position.y = floorH*2 + 0.2;
    g.add(r);
    
    // Garage Roof
    const grGeo = new THREE.BoxGeometry(garW*1.1, 0.2, D*0.9);
    const gr = new THREE.Mesh(grGeo, roofMat);
    gr.position.set(W/2 + garW/2, floorH + 0.1, 0);
    g.add(gr);
    
    // Windows & Door Main
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.05), doorMat);
    door.position.set(0, 0.4, D/2 + 0.01);
    g.add(door);
    
    for(let f=0; f<2; f++) {
      [-W*0.3, W*0.3].forEach(wx => {
        const wGeo = new THREE.BoxGeometry(0.4, 0.5, 0.05);
        const w = new THREE.Mesh(wGeo, winMat);
        w.position.set(wx, f*floorH + 0.6, D/2 + 0.01);
        g.add(w);
      });
    }

  } else {
    // 🏡 RUMAH MENENGAH (Tipe 54/70/90): Standard floors with nice pitched roof & porch
    for (let f = 0; f < floors; f++) {
      const bGeo = new THREE.BoxGeometry(W, floorH, D);
      const b = new THREE.Mesh(bGeo, f===0 ? baseMat : wallMat);
      b.position.y = f * floorH + floorH / 2;
      g.add(b);

      // Windows
      [-W * 0.25, W * 0.25].forEach(wx => {
        const wGeo = new THREE.BoxGeometry(0.35, 0.4, 0.05);
        const w = new THREE.Mesh(wGeo, winMat);
        w.position.set(wx, f * floorH + 0.6, D / 2 + 0.01);
        g.add(w);
      });
    }
    // Roof
    const roofGeo = new THREE.ConeGeometry(Math.sqrt(W*W + D*D) * 0.55, 1.2, 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = floors * floorH + 0.6;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);

    // Door
    const dGeo = new THREE.BoxGeometry(0.4, 0.7, 0.05);
    const door = new THREE.Mesh(dGeo, doorMat);
    door.position.set(0, 0.35, D / 2 + 0.01);
    g.add(door);
    
    // Porch
    const pGeo = new THREE.BoxGeometry(W*1.1, 0.1, 0.4);
    const porch = new THREE.Mesh(pGeo, roofMat);
    porch.position.set(0, floorH - 0.1, D/2 + 0.2);
    g.add(porch);
  }

  // --- TAMPILAN LUAS TANAH (HALAMAN & PAGAR) ---
  if (!isApt && dims.landArea > 0 && dims.W > 0) {
    const scaleFactor = W / dims.W;
    const land_W = dims.W * scaleFactor;
    const land_L = (dims.landArea / dims.W) * scaleFactor;
    
    // Rumput / Luas Tanah
    const grassGeo = new THREE.BoxGeometry(land_W, 0.05, land_L);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 1.0, wireframe: wireMode });
    const grass = new THREE.Mesh(grassGeo, grassMat);
    grass.position.set(0, 0.025, 0); 
    grass.receiveShadow = true;
    g.add(grass);

    // Pagar keliling
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8, wireframe: wireMode });
    const fThick = 0.05;
    const fHeight = 0.4;
    
    const lf = new THREE.Mesh(new THREE.BoxGeometry(fThick, fHeight, land_L), fenceMat);
    lf.position.set(-land_W/2, fHeight/2, grass.position.z);
    g.add(lf);
    
    const rf = new THREE.Mesh(new THREE.BoxGeometry(fThick, fHeight, land_L), fenceMat);
    rf.position.set(land_W/2, fHeight/2, grass.position.z);
    g.add(rf);
    
    const bf = new THREE.Mesh(new THREE.BoxGeometry(land_W, fHeight, fThick), fenceMat);
    bf.position.set(0, fHeight/2, grass.position.z - land_L/2);
    g.add(bf);
    
    // Pagar depan dengan celah (Gerbang)
    const ffL = new THREE.Mesh(new THREE.BoxGeometry(land_W*0.35, fHeight, fThick), fenceMat);
    ffL.position.set(-land_W*0.325, fHeight/2, grass.position.z + land_L/2);
    g.add(ffL);
    
    const ffR = new THREE.Mesh(new THREE.BoxGeometry(land_W*0.35, fHeight, fThick), fenceMat);
    ffR.position.set(land_W*0.325, fHeight/2, grass.position.z + land_L/2);
    g.add(ffR);
  }

  return g;
}

// ─── BUILD CAR MODEL ───────────────────────────
function buildCar(scale, dims, amount) {
  const g = new THREE.Group();
  
  const mToU = 0.4;
  const bW = (parseFloat(dims.W) || (1.2 + scale * 0.3)) * mToU;
  let bH = (parseFloat(dims.totalH) || (0.45 + scale * 0.05)) * mToU;
  const bL = (parseFloat(dims.L) || (2.2 + scale * 0.5)) * mToU;

  // Custom colors based on type
  let carColor = 0x2563eb; // default blue
  if (dims.carType === 'sport') carColor = 0xef4444; // red
  if (dims.carType === 'suv') carColor = 0x1f2937; // dark gray
  if (dims.carType === 'pickup') carColor = 0xf59e0b; // orange/yellow
  if (dims.carType === 'mpv') carColor = 0xf8fafc; // white

  // Premium colors for expensive cars
  const isPremium = amount >= 600_000_000;
  const isLuxury = amount >= 1_200_000_000;

  if (isLuxury && carColor === 0xf8fafc) carColor = 0xe2e8f0; // silver for luxury
  if (isLuxury && carColor === 0x1f2937) carColor = 0x000000; // pitch black for luxury SUV

  const isPickup = dims.carType === 'pickup';
  const isSedanOrSport = dims.carType === 'sedan' || dims.carType === 'sport';

  // Body lower
  const bodyGeo = new THREE.BoxGeometry(bW, bH * 0.6, bL);
  const bodyMat = new THREE.MeshStandardMaterial({ 
    color: carColor, 
    roughness: isPremium ? 0.1 : 0.2, // Shinier if premium
    metalness: isPremium ? 0.9 : 0.8,
    wireframe: wireMode 
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = (bH * 0.6) / 2 + 0.25;
  body.castShadow = true;
  g.add(body);

  // Cabin
  const cabinL = isPickup ? bL * 0.4 : (isSedanOrSport ? bL * 0.5 : bL * 0.75);
  const cabinZ = isPickup ? bL * 0.2 : (isSedanOrSport ? -bL * 0.05 : -bL * 0.05);
  const cabinH = bH * 0.5;

  const cabinGeo = new THREE.BoxGeometry(bW * 0.8, cabinH, cabinL);
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.1, metalness: 0.9, wireframe: wireMode });
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.y = body.position.y + (bH * 0.6)/2 + cabinH/2;
  cabin.position.z = cabinZ;
  g.add(cabin);

  // If pickup, add a cargo bed
  if (isPickup) {
    const bedGeo = new THREE.BoxGeometry(bW * 0.9, cabinH * 0.4, bL * 0.45);
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.position.y = body.position.y + (bH * 0.6)/2 + (cabinH * 0.4)/2;
    bed.position.z = -bL * 0.25;
    g.add(bed);
  }

  // Sunroof (for premium/luxury cars)
  if (isPremium && !isPickup) {
    const roofGeo = new THREE.BoxGeometry(bW * 0.6, 0.02, cabinL * 0.4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.0, metalness: 1.0 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, cabin.position.y + cabinH/2 + 0.01, cabin.position.z + cabinL*0.1);
    g.add(roof);
  }

  // Spoiler (for sport or luxury sedan)
  if ((dims.carType === 'sport' || (dims.carType === 'sedan' && isPremium)) && !isPickup) {
    const spoilerGeo = new THREE.BoxGeometry(bW * 0.85, 0.05, 0.15);
    const spoiler = new THREE.Mesh(spoilerGeo, bodyMat);
    spoiler.position.set(0, body.position.y + (bH * 0.6)/2 + 0.15, -bL/2 + 0.15);
    
    // Spoiler struts
    const strutGeo = new THREE.BoxGeometry(0.05, 0.15, 0.05);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    [-bW*0.3, bW*0.3].forEach(x => {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(x, body.position.y + (bH * 0.6)/2 + 0.075, -bL/2 + 0.15);
      g.add(strut);
    });
    g.add(spoiler);
  }

  // Windshield
  const windGeo = new THREE.BoxGeometry(bW * 0.76, cabinH * 0.8, 0.06);
  const windMat = new THREE.MeshStandardMaterial({ color: 0x88ccff, opacity: 0.5, transparent: true, roughness: 0.0, metalness: 0.1, wireframe: wireMode });
  const wind = new THREE.Mesh(windGeo, windMat);
  wind.position.set(0, cabin.position.y, cabinZ + cabinL/2 + 0.01);
  wind.rotation.x = -Math.PI / 12;
  g.add(wind);

  // Wheels
  const wheelR = Math.max(0.15, bH * 0.35);
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.18, 18);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, wireframe: wireMode });
  
  // Luxury cars get bigger, more metallic rims
  const rimGeo = new THREE.CylinderGeometry(isPremium ? wheelR*0.7 : wheelR*0.6, isPremium ? wheelR*0.7 : wheelR*0.6, 0.19, isLuxury ? 16 : 12);
  const rimMat = new THREE.MeshStandardMaterial({ 
    color: isPremium ? 0xffffff : 0xdddddd, 
    roughness: isPremium ? 0.1 : 0.2, 
    metalness: isPremium ? 1.0 : 0.9, 
    wireframe: wireMode 
  });
  
  [[bW / 2 + 0.04, bL * 0.32], [bW / 2 + 0.04, -bL * 0.3],
   [-bW / 2 - 0.04, bL * 0.32], [-bW / 2 - 0.04, -bL * 0.3]].forEach(([x, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(x, wheelR, z);
    g.add(w);
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.rotation.z = Math.PI / 2; r.position.set(x + (x > 0 ? 0.05 : -0.05), wheelR, z);
    g.add(r);
  });

  // Headlights
  const hlGeo = new THREE.BoxGeometry(0.18, 0.1, 0.04);
  const hlMat = new THREE.MeshStandardMaterial({ 
    color: isPremium ? 0xffffff : 0xffffcc, 
    emissive: isPremium ? 0x88eeff : 0xffff44, 
    emissiveIntensity: isLuxury ? 2.0 : 1.2, 
    wireframe: wireMode 
  });
  [-bW * 0.32, bW * 0.32].forEach(x => {
    const hl = new THREE.Mesh(hlGeo, hlMat);
    hl.position.set(x, body.position.y, bL / 2 + 0.01);
    g.add(hl);
  });

  // Taillights
  const tlGeo = new THREE.BoxGeometry(0.2, 0.08, 0.04);
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xaa0000, emissiveIntensity: 1.0 });
  [-bW * 0.35, bW * 0.35].forEach(x => {
    const tl = new THREE.Mesh(tlGeo, tlMat);
    tl.position.set(x, body.position.y, -bL / 2 - 0.01);
    g.add(tl);
  });

  // Front Grille for luxury/SUV
  if (isPremium || isPickup || dims.carType === 'suv') {
    const grilleGeo = new THREE.BoxGeometry(bW * 0.4, 0.15, 0.05);
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.9, roughness: 0.5 });
    const grille = new THREE.Mesh(grilleGeo, grilleMat);
    grille.position.set(0, body.position.y - 0.05, bL / 2 + 0.01);
    g.add(grille);
  }

  // Dual Exhaust for sports/luxury
  if (isPremium || dims.carType === 'sport') {
    const exGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8);
    const exMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.9 });
    [-bW * 0.3, bW * 0.3].forEach(x => {
      const ex = new THREE.Mesh(exGeo, exMat);
      ex.rotation.x = Math.PI / 2;
      ex.position.set(x, body.position.y - 0.15, -bL / 2 - 0.02);
      g.add(ex);
    });
  }

  return g;
}

// ─── BUILD MOTORCYCLE MODEL ────────────────────
function buildMotorcycle(scale, dims, amount) {
  const g = new THREE.Group();
  
  const mToU = 0.5;
  const bW = (parseFloat(dims.W) || (0.4 + scale * 0.1)) * mToU;
  const bH = (parseFloat(dims.totalH) || (0.5 + scale * 0.1)) * mToU;
  const bL = (parseFloat(dims.L) || (1.6 + scale * 0.2)) * mToU;

  const isPremium = amount >= 35_000_000;
  const isLuxury = amount >= 100_000_000;

  let color = 0x2563eb;
  if (dims.motorType === 'sport') color = isLuxury ? 0xff0000 : 0x10b981; // red ducati if luxury, else ninja green
  if (dims.motorType === 'trail') color = 0xf59e0b; // orange/yellow
  if (dims.motorType === 'maxi') color = isPremium ? 0x0f172a : 0x1e293b; // darker black if premium

  const isSport = dims.motorType === 'sport';
  const isTrail = dims.motorType === 'trail';

  // Body
  const bodyGeo = new THREE.BoxGeometry(bW, bH, bL * 0.6);
  const bodyMat = new THREE.MeshStandardMaterial({ 
    color, 
    roughness: isPremium ? 0.15 : 0.3, 
    metalness: isPremium ? 0.9 : 0.7, 
    wireframe: wireMode 
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, bH / 2 + (isTrail ? 0.4 : 0.3), -0.1);
  body.castShadow = true;
  if (isSport) body.rotation.x = Math.PI / 16;
  g.add(body);

  // Premium Fairings (Side covers)
  if (isPremium && (isSport || dims.motorType === 'maxi')) {
    const fairingGeo = new THREE.BoxGeometry(bW * 1.2, bH * 0.8, bL * 0.4);
    const fairing = new THREE.Mesh(fairingGeo, bodyMat);
    fairing.position.set(0, body.position.y - 0.05, 0);
    if (isSport) fairing.rotation.x = Math.PI / 16;
    g.add(fairing);
  }

  // Seat
  const seatGeo = new THREE.BoxGeometry(bW * 0.9, 0.1, bL * 0.4);
  const seatMat = new THREE.MeshStandardMaterial({ color: isLuxury ? 0x4a0404 : 0x111111, roughness: 0.9, wireframe: wireMode }); // Dark red leather for luxury
  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.position.set(0, body.position.y + bH/2 + 0.05, -bL * 0.2);
  g.add(seat);

  // Handlebars
  const handleGeo = new THREE.CylinderGeometry(0.02, 0.02, bW * 1.5, 8);
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8, wireframe: wireMode });
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, body.position.y + bH/2 + (isSport ? -0.1 : 0.2), bL * 0.2);
  g.add(handle);

  // Wheels
  const wheelR = isTrail ? 0.35 : 0.3;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, isPremium ? 0.12 : 0.1, 16); // Wider tires for premium
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, wireframe: wireMode });
  const rimMat   = new THREE.MeshStandardMaterial({ color: isLuxury ? 0xffd700 : 0x888888, metalness: 0.9, wireframe: wireMode }); // Gold rims for luxury
  const rimGeo   = new THREE.CylinderGeometry(wheelR*0.6, wheelR*0.6, isPremium ? 0.13 : 0.11, isPremium ? 16 : 12);
  
  // Disc Brakes (for premium)
  const discGeo = new THREE.CylinderGeometry(wheelR*0.4, wheelR*0.4, 0.14, 12);
  const discMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1.0 });

  // Front wheel
  const fw = new THREE.Mesh(wheelGeo, wheelMat);
  fw.rotation.z = Math.PI / 2; fw.position.set(0, wheelR, bL * 0.4);
  g.add(fw);
  const fr = new THREE.Mesh(rimGeo, rimMat);
  fr.rotation.z = Math.PI / 2; fr.position.set(0, wheelR, bL * 0.4);
  g.add(fr);
  if (isPremium) {
    const fdisc = new THREE.Mesh(discGeo, discMat);
    fdisc.rotation.z = Math.PI / 2; fdisc.position.set(0, wheelR, bL * 0.4);
    g.add(fdisc);
  }

  // Back wheel
  const bw = new THREE.Mesh(wheelGeo, wheelMat);
  bw.rotation.z = Math.PI / 2; bw.position.set(0, wheelR, -bL * 0.4);
  g.add(bw);
  const br = new THREE.Mesh(rimGeo, rimMat);
  br.rotation.z = Math.PI / 2; br.position.set(0, wheelR, -bL * 0.4);
  g.add(br);
  if (isPremium && isSport) { // rear disc brake
    const bdisc = new THREE.Mesh(discGeo, discMat);
    bdisc.rotation.z = Math.PI / 2; bdisc.position.set(0, wheelR, -bL * 0.4);
    g.add(bdisc);
  }

  // Headlight
  const hlGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12);
  const hlMat = new THREE.MeshStandardMaterial({ 
    color: isPremium ? 0xffffff : 0xffffcc, 
    emissive: isPremium ? 0x88eeff : 0xffff44, 
    emissiveIntensity: isLuxury ? 2.0 : 1.2, 
    wireframe: wireMode 
  });
  const hl = new THREE.Mesh(hlGeo, hlMat);
  hl.rotation.x = Math.PI / 2;
  hl.position.set(0, body.position.y + 0.1, bL * 0.3);
  g.add(hl);

  // Knalpot / Exhaust
  const exRadius = isLuxury ? 0.06 : 0.04;
  const exGeo = new THREE.CylinderGeometry(exRadius, exRadius + 0.02, bL * 0.5, 8);
  const exMat = new THREE.MeshStandardMaterial({ color: isLuxury ? 0x111111 : 0x333333, metalness: 0.8, wireframe: wireMode });
  
  const exhaust = new THREE.Mesh(exGeo, exMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(bW * 0.4, wheelR, -bL * 0.2);
  if (isSport) exhaust.rotation.x = Math.PI / 2.2;
  g.add(exhaust);

  // Dual exhaust for luxury sport/moge
  if (isLuxury && isSport) {
    const exhaust2 = new THREE.Mesh(exGeo, exMat);
    exhaust2.rotation.x = Math.PI / 2.2;
    exhaust2.position.set(-bW * 0.4, wheelR, -bL * 0.2);
    g.add(exhaust2);
  }

  // Kaca Depan / Windshield
  const wsGeo = new THREE.BoxGeometry(bW * 0.8, bH * 0.4, 0.02);
  const wsMat = new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: isPremium ? 0.7 : 0.5, wireframe: wireMode });
  const windshield = new THREE.Mesh(wsGeo, wsMat);
  windshield.rotation.x = -Math.PI / 6;
  windshield.position.set(0, handle.position.y + 0.1, bL * 0.25);
  g.add(windshield);

  // Spion / Mirrors
  const mirrorGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12);
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x111111, wireframe: wireMode });
  [-bW*0.6, bW*0.6].forEach(x => {
    const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirror.position.set(x, handle.position.y + 0.2, bL * 0.2);
    mirror.rotation.x = Math.PI / 2;
    g.add(mirror);
    
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2), exMat);
    stem.position.set(x * 0.5, handle.position.y + 0.1, bL * 0.2);
    stem.rotation.z = x > 0 ? -Math.PI/6 : Math.PI/6;
    g.add(stem);
  });

  return g;
}

// ─── REBUILD ASSET ─────────────────────────────
function rebuildAsset(amount, type) {
  while (assetGroup.children.length) assetGroup.remove(assetGroup.children[0]);

  const minAmt = 50_000_000, maxAmt = 5_000_000_000;
  const t = Math.max(0, Math.min(1, (amount - minAmt) / (maxAmt - minAmt)));
  const scale = 0.35 + t * 1.3;

  const dims = calcAssetDimensions(amount, type);
  let model;

  if (type === 'car') {
    if (dims.isMotor) {
      model = buildMotorcycle(scale, dims, amount);
    } else {
      model = buildCar(scale, dims, amount);
    }
  } else {
    model = buildHouse(scale, dims, type === 'apartment');
  }

  assetGroup.add(model);

  // Scale badge
  document.getElementById('scaleValue').textContent = scale.toFixed(2) + '×';

  // Mini stats
  if (type === 'car') {
    document.getElementById('msLabel1').textContent = 'Mesin';
    document.getElementById('m2Land').textContent  = dims.cc + ' cc';
    document.getElementById('msIcon1').textContent = '⚙️';
    
    document.getElementById('msLabel2').textContent = 'Tipe Aset';
    document.getElementById('m2Build').textContent = dims.isMotor ? 'Sepeda Motor' : 'Mobil';
    document.getElementById('msIcon2').textContent = '🏎️';
    
    document.getElementById('msIcon4').textContent = dims.isMotor ? '🏍️' : '🚘';

    document.getElementById('dimDisplay').textContent = `${dims.L}×${dims.W}m`;
    document.getElementById('houseType').textContent  = dims.segment;
  } else {
    document.getElementById('msLabel1').textContent = 'Luas Tanah';
    document.getElementById('m2Land').textContent  = dims.landArea > 0 ? dims.landArea + ' m²' : '—';
    document.getElementById('msIcon1').textContent = '📐';

    document.getElementById('msLabel2').textContent = 'Luas Bangunan';
    document.getElementById('m2Build').textContent = dims.buildArea + ' m²';
    document.getElementById('msIcon2').textContent = '🏗️';
    
    document.getElementById('msIcon4').textContent = type === 'apartment' ? '🏢' : '🏠';

    document.getElementById('dimDisplay').textContent = `${dims.L}×${dims.W}m`;
    document.getElementById('houseType').textContent  = dims.houseType;
  }

  // Asset detail box
  updateAssetDetail(dims, type, amount);
  return dims;
}

// ─── ASSET DETAIL BOX ──────────────────────────
function updateAssetDetail(dims, type, amount) {
  const box   = document.getElementById('assetDetailBox');
  const title = document.getElementById('adbTitle');
  const grid  = document.getElementById('adbGrid');
  grid.innerHTML = '';

  const item = (key, val) => `<div class="adb-item"><div class="adb-key">${key}</div><div class="adb-val">${val}</div></div>`;

  if (type === 'car') {
    title.textContent = '🚗 Spesifikasi Kendaraan';
    grid.innerHTML = [
      item('Segmen', dims.segment),
      item('Panjang', dims.L + ' m'),
      item('Lebar', dims.W + ' m'),
      item('Tinggi', dims.totalH + ' m'),
      item('Est. CC Mesin', dims.cc + ' cc'),
      item('Harga', fmt(amount)),
    ].join('');
  } else {
    const icon = type === 'apartment' ? '🏢' : '🏠';
    title.textContent = icon + ' Spesifikasi Properti';
    const items = [
      item('Tipe', dims.houseType),
      item('Luas Bangunan', dims.buildArea + ' m²'),
      ...(dims.landArea > 0 ? [item('Luas Tanah', dims.landArea + ' m²')] : []),
      item('Lebar', dims.W + ' m'),
      item('Panjang', dims.L + ' m'),
      item('Tinggi Total', dims.totalH + ' m'),
      item('Jumlah Lantai', dims.floors),
      item('Kamar Tidur', dims.rooms),
      item('Carport', dims.carports > 0 ? dims.carports + ' unit' : '—'),
    ];
    grid.innerHTML = items.join('');
  }
}

// ─── LOAN CALCULATOR ───────────────────────────
let lastCalc = {};
function calcLoan() {
  const amount   = raw(document.getElementById('loanAmount').value);
  const dpRpVal  = raw(document.getElementById('dpRp').value);
  const dpPct    = parseFloat(document.getElementById('dpPercent').value) || 0;
  const rate     = parseFloat(document.getElementById('interestRate').value) || 9;
  const tenureYr = parseInt(document.getElementById('tenure').value) || 15;
  const type     = document.getElementById('assetType').value;
  currentAssetType = type;

  // DP: use whichever was last edited — dpRp takes precedence if non-zero
  const dp = dpRpVal > 0 ? dpRpVal : amount * (dpPct / 100);
  const principal = Math.max(0, amount - dp);
  const months    = tenureYr * 12;
  const r         = rate / 100 / 12;

  const isFlat = type === 'car';
  
  // Update UI for interest type
  const badge = document.getElementById('interestTypeBadge');
  const pelunasanBox = document.getElementById('pelunasanBox');
  const tenorBox = document.getElementById('tenorComparisonBox');
  if (badge) {
    badge.textContent = isFlat ? 'Flat' : 'Efektif';
    badge.style.background = isFlat ? 'var(--accent-dim)' : 'var(--accent-dim)';
    badge.style.color = isFlat ? 'var(--gold)' : 'var(--accent)';
  }
  if (pelunasanBox) {
    if (isFlat) {
      pelunasanBox.style.display = 'none'; // Hide pelunasan for flat
    } else {
      pelunasanBox.style.display = 'block';
      pelunasanBox.style.opacity = '1';
      pelunasanBox.style.pointerEvents = 'auto';
      document.getElementById('pelunasanWarning').textContent = '';
    }
  }

  let monthly = 0;
  let totalInterest = 0;
  let totalPay = 0;

  if (isFlat) {
    totalInterest = principal * (rate / 100) * tenureYr;
    totalPay = principal + totalInterest;
    monthly = totalPay / months;
  } else {
    if (r === 0) monthly = principal / months;
    else monthly = principal * r * Math.pow(1+r,months) / (Math.pow(1+r,months)-1);
    totalPay      = monthly * months;
    totalInterest = totalPay - principal;
  }

  // Generate Tenor Comparison for both Flat (Car) and Efektif (House)
  if (tenorBox) {
    tenorBox.style.display = 'block';
    
    let compHTML = '';
    const tenors = isFlat ? [3, 4, 5] : [10, 15, 20];
    const typeLabel = isFlat ? 'Kendaraan' : 'Rumah';
    const tenorTitle = document.getElementById('tenorComparisonTitle');
    if (tenorTitle) tenorTitle.innerHTML = `🚦 Komparasi Tenor ${typeLabel}`;
    
    tenors.forEach(yr => {
      const cMonths = yr * 12;
      let cMon = 0, cInt = 0, cPay = 0;
      
      if (isFlat) {
        cInt = principal * (rate / 100) * yr;
        cPay = principal + cInt;
        cMon = cPay / cMonths;
      } else {
        if (r === 0) cMon = principal / cMonths;
        else cMon = principal * r * Math.pow(1+r,cMonths) / (Math.pow(1+r,cMonths)-1);
        cPay = cMon * cMonths;
        cInt = cPay - principal;
      }
      
      const isSelected = yr === tenureYr;
      
      let insight = '';
      if (isFlat) {
        if (yr === 3) insight = '<span style="color:var(--accent2);">Keuntungan: Total bayar paling murah.</span><br/><span style="color:var(--danger);">Risiko: Cicilan bulanan sangat tinggi.</span>';
        if (yr === 4) insight = '<span style="color:var(--accent2);">Keuntungan: Cicilan lebih seimbang.</span><br/><span style="color:var(--danger);">Risiko: Bunga menengah.</span>';
        if (yr === 5) insight = '<span style="color:var(--accent2);">Keuntungan: Beban bulanan paling ringan.</span><br/><span style="color:var(--danger);">Risiko: Total bayar membengkak panjang.</span>';
      } else {
        if (yr === 10) insight = '<span style="color:var(--accent2);">Keuntungan: Lunas cepat, bunga paling rendah.</span><br/><span style="color:var(--danger);">Risiko: Cicilan bulanan sangat berat.</span>';
        if (yr === 15) insight = '<span style="color:var(--accent2);">Keuntungan: Paling ideal, cicilan proporsional.</span><br/><span style="color:var(--danger);">Risiko: Bunga cukup terasa.</span>';
        if (yr === 20) insight = '<span style="color:var(--accent2);">Keuntungan: Cicilan bulanan paling ringan.</span><br/><span style="color:var(--danger);">Risiko: Total bunga hampir/melebihi harga aset.</span>';
      }

      compHTML += `<div style="margin-bottom:10px; padding:10px; background: ${isSelected ? '#fffbeb' : '#f8fafc'}; border-radius:8px; border: 1px solid ${isSelected ? 'var(--gold)' : 'var(--border)'};">
        <div style="font-weight:bold; color:var(--text-primary); margin-bottom:5px;">Tenor ${yr} Tahun (${cMonths} Bulan) ${isSelected ? '<span style="color:var(--gold); font-size:10px;">(Pilihanmu)</span>' : ''}</div>
        <div style="display:flex; justify-content:space-between; margin-bottom:3px;"><span style="color:var(--text-secondary)">Cicilan:</span> <strong style="color:var(--accent);">${fmt(cMon)}/bln</strong></div>
        <div style="display:flex; justify-content:space-between; margin-bottom:5px;"><span style="color:var(--text-secondary)">Total Bunga:</span> <strong style="color:var(--danger);">${fmt(cInt)}</strong></div>
        <div style="font-size:10px; line-height:1.4; margin-top:5px; border-top: 1px dashed var(--border); padding-top:5px;">${insight}</div>
      </div>`;
    });
    
    const resultDiv = document.getElementById('tenorComparisonResult');
    if (resultDiv) resultDiv.innerHTML = compHTML;
  }

  const intPct        = totalPay > 0 ? ((totalInterest/totalPay)*100).toFixed(1) : '0.0';

  lastCalc = { amount, dp, principal, rate, r, months, tenureYr, monthly, totalPay, totalInterest, isFlat };

  document.getElementById('monthlyPayment').textContent = fmt(monthly);
  document.getElementById('loanPrincipal').textContent  = fmt(principal);
  document.getElementById('totalInterest').textContent  = fmt(totalInterest);
  document.getElementById('totalPayment').textContent   = fmt(totalPay);

  drawDonut(principal, totalInterest);
  document.getElementById('donutPct').textContent = intPct + '%';
  rebuildAsset(amount, type);
  buildAmort(principal, r, monthly, months, tenureYr, isFlat);
}

// ─── DONUT CHART ───────────────────────────────
let myDonutChart = null;
function drawDonut(principal, interest) {
  const canvas = document.getElementById('donutChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const total = principal + interest;
  if (total <= 0) return;

  if (myDonutChart) {
    myDonutChart.data.datasets[0].data = [principal, interest];
    myDonutChart.update();
  } else {
    myDonutChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Pokok', 'Bunga'],
        datasets: [{
          data: [principal, interest],
          backgroundColor: ['#2563eb', '#10b981'],
          borderWidth: 2,
          borderColor: '#f9fafb',
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '75%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function(context) {
                let label = context.label || '';
                if (label) {
                  label += ': ';
                }
                if (context.parsed !== null) {
                  label += fmt(context.parsed);
                }
                return label;
              }
            }
          }
        }
      }
    });
  }
}


// ─── AMORTIZATION TABLE — grouped by year ──────
let amortData = []; // full schedule stored for filter

function buildAmort(principal, r, monthly, totalMonths, tenureYr, isFlat) {
  amortData = [];
  let balance = principal;
  
  const flatInterestPerMonth = lastCalc.totalInterest / totalMonths;
  const flatPrincipalPerMonth = principal / totalMonths;

  for (let m = 1; m <= totalMonths; m++) {
    let iP = 0;
    let pP = 0;
    if (isFlat) {
      iP = flatInterestPerMonth;
      pP = flatPrincipalPerMonth;
      balance -= pP;
    } else {
      iP = balance * r;
      pP = monthly - iP;
      balance -= pP;
    }
    amortData.push({ m, monthly: (pP + iP), pP, iP, balance: Math.max(0, balance) });
  }

  // Populate year filter
  const sel = document.getElementById('yearFilter');
  const prev = sel.value;
  sel.innerHTML = '<option value="all">Semua Tahun</option>';
  for (let y = 1; y <= tenureYr; y++) {
    sel.innerHTML += `<option value="${y}">Tahun ke-${y}</option>`;
  }
  sel.value = prev && sel.querySelector(`option[value="${prev}"]`) ? prev : 'all';

  renderAmort(sel.value);
}

function renderAmort(filter) {
  const tbody = document.getElementById('amortBody');
  tbody.innerHTML = '';
  const rows = filter === 'all' ? amortData : amortData.filter(d => Math.ceil(d.m / 12) === parseInt(filter));
  let lastYear = 0;
  rows.forEach(d => {
    const yr = Math.ceil(d.m / 12);
    if (yr !== lastYear && filter === 'all') {
      const tr = document.createElement('tr');
      tr.className = 'amort-year-header';
      tr.innerHTML = `<td colspan="5">📅 Tahun ke-${yr}</td>`;
      tbody.appendChild(tr);
      lastYear = yr;
    }
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${d.m}</td><td>${fmt(d.monthly)}</td><td>${fmt(d.pP)}</td><td>${fmt(d.iP)}</td><td>${fmt(d.balance)}</td>`;
    tbody.appendChild(tr);
  });
}

// ─── PELUNASAN DIPERCEPAT ──────────────────────
function calcPelunasan() {
  if (!lastCalc.principal) return;
  const { principal, r, monthly, months } = lastCalc;
  const extra      = raw(document.getElementById('extraPayment').value);
  const startMonth = parseInt(document.getElementById('extraStartMonth').value) || 1;

  // Simulate with extra
  let bal = principal, m = 0, totalInt = 0;
  while (bal > 0 && m < months * 3) {
    m++;
    const iP = bal * r;
    totalInt += iP;
    const pay = monthly + (m >= startMonth ? extra : 0);
    const pP  = Math.min(pay - iP, bal);
    bal -= pP;
    if (bal < 0.01) break;
  }

  const origInt    = lastCalc.totalInterest;
  const savedInt   = origInt - totalInt;
  const savedMonths = lastCalc.months - m;
  const savedYears  = Math.floor(savedMonths / 12);
  const savedMos    = savedMonths % 12;

  const box = document.getElementById('pelResult');
  box.style.display = 'block';
  box.innerHTML = `
    Dengan bayar ekstra <span>${fmt(extra)}/bln</span> mulai bulan ke-<span>${startMonth}</span>:<br/>
    • Lunas dalam <span>${m} bulan</span> (${Math.floor(m/12)} thn ${m%12} bln)<br/>
    • Hemat waktu: <span>${savedYears > 0 ? savedYears+' thn ' : ''}${savedMos} bln</span><br/>
    • Hemat bunga: <span class="saved">${fmt(Math.max(0, savedInt))}</span>`;
}

// ─── EXPORT FUNCTIONS ────────────────────────
function getExportName() {
  const n = document.getElementById('exportName').value.trim();
  return n || 'KPR3D';
}

function exportExcel() {
  if (!amortData.length) return;
  
  let userName = document.getElementById('userName').value.trim() || document.getElementById('exportName').value.trim() || 'Guest';
  const type = document.getElementById('assetType').value;
  const isCar = type === 'car';
  
  const { monthly, principal, rate, tenureYr, dp, totalPay } = lastCalc;

  const wsData = [
    [isCar ? `Simulasi Kredit Kendaraan` : `Simulasi KPR`, userName],
    [`Tanggal Cetak`, new Date().toLocaleDateString('id-ID')],
    []
  ];

  if (isCar) {
    wsData.push(['Merek & Model', document.getElementById('carBrand').value.trim() || '-']);
    wsData.push(['Tahun', document.getElementById('carYear').value.trim() || '-']);
  } else {
    wsData.push(['Lokasi / Perumahan', document.getElementById('propLocation').value.trim() || '-']);
    wsData.push(['Luas Bangunan', document.getElementById('propBuild').value.trim() || '-']);
    wsData.push(['Luas Tanah', document.getElementById('propLand').value.trim() || '-']);
  }

  wsData.push(
    [],
    [`Pokok Kredit`, principal],
    [`Uang Muka (DP)`, dp || 0],
    [`Suku Bunga`, `${rate}% / tahun`],
    [`Tenor`, `${tenureYr} tahun`],
    [`Angsuran/Bulan`, monthly],
    [`Total Bayar`, totalPay],
    [],
    ['Tahun Ke', 'Angsuran/Bln (Rp)', 'Total Bayar/Thn (Rp)', 'Pokok/Thn (Rp)', 'Bunga/Thn (Rp)', 'Sisa Pokok (Rp)']
  );

  let currentYear = 1;
  let year_pP = 0, year_iP = 0, year_total = 0;
  let last_balance = 0, monthly_angsuran = 0;

  amortData.forEach((d, index) => {
    year_pP += d.pP; year_iP += d.iP; year_total += d.monthly;
    last_balance = d.balance; monthly_angsuran = d.monthly;
    
    if (d.m % 12 === 0 || index === amortData.length - 1) {
      wsData.push([
        currentYear,
        monthly_angsuran,
        year_total,
        year_pP,
        year_iP,
        last_balance
      ]);
      currentYear++;
      year_pP = 0; year_iP = 0; year_total = 0;
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Amortisasi");
  XLSX.writeFile(wb, `KPR3D_${userName.replace(/\s+/g,'_')}_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function exportPDF() {
  if (!amortData.length) return;
  
  let userName = document.getElementById('userName').value.trim() || document.getElementById('exportName').value.trim() || 'Guest';
  const type = document.getElementById('assetType').value;
  const isCar = type === 'car';
  const reportId = `SIM-${Math.floor(1000 + Math.random() * 9000)}-${new Date().getFullYear()}`;

  const { monthly, principal, rate, tenureYr, dp, totalPay } = lastCalc;
  const date = new Date().toLocaleDateString('id-ID', { day:'2-digit', month:'long', year:'numeric' });

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  
  // 1. CORPORATE HEADER & LOGO
  doc.setFillColor(30, 30, 30);
  doc.rect(14, 10, 40, 15, 'F'); // Kotak Logo Hitam
  doc.setTextColor(255, 255, 255);
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text("EDIS", 18, 20);
  
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(10);
  doc.text("EDISUYITNO FINANCIAL SERVICES", 58, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("KPR & Asset Management Division", 58, 21);
  doc.text("Contact: 082124515302 | Internal Use Only", 58, 25);
  
  doc.setDrawColor(0);
  doc.setLineWidth(1);
  doc.line(14, 30, 196, 30); // Main Divider
  doc.setLineWidth(0.2);
  doc.line(14, 32, 196, 32); // Sub Divider

  // 2. REPORT METADATA
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  const titleText = isCar ? `SIMULASI KREDIT KENDARAAN` : `SIMULASI KREDIT PEMILIKAN RUMAH`;
  doc.text(titleText, 14, 45);
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100);
  doc.text(`ID Laporan : ${reportId}`, 150, 40);
  doc.text(`Tanggal    : ${date}`, 150, 45);
  doc.setTextColor(0, 150, 0);
  doc.text("STATUS: TERVERIFIKASI", 150, 50);

  // 3. SUMMARY DASHBOARD BOX
  doc.setTextColor(0);
  doc.setFillColor(245, 247, 250);
  doc.rect(14, 55, 182, 45, 'F');
  doc.setDrawColor(200);
  doc.rect(14, 55, 182, 45, 'S');

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("RINGKASAN DATA NASABAH & ASET", 18, 62);
  
  doc.setFont("helvetica", "normal");
  doc.text(`Nasabah`, 18, 70);
  doc.text(`: ${userName.toUpperCase()}`, 45, 70);
  
  if (isCar) {
    const brand = document.getElementById('carBrand').value.trim() || '-';
    const year = document.getElementById('carYear').value.trim() || '-';
    doc.text(`Aset`, 18, 76);
    doc.text(`: ${brand} (${year})`, 45, 76);
  } else {
    const loc = document.getElementById('propLocation').value.trim() || '-';
    const lb = document.getElementById('propBuild').value.trim() || '-';
    const lt = document.getElementById('propLand').value.trim() || '-';
    doc.text(`Aset`, 18, 76);
    doc.text(`: ${loc} (LB: ${lb}m2, LT: ${lt}m2)`, 45, 76);
  }

  doc.setFont("helvetica", "bold");
  doc.text("DETAIL PINJAMAN", 115, 62);
  doc.setFont("helvetica", "normal");
  doc.text(`Pokok`, 115, 70);
  doc.text(`: Rp ${fmtNum(principal)}`, 140, 70);
  doc.text(`DP`, 115, 76);
  doc.text(`: Rp ${fmtNum(dp || 0)}`, 140, 76);
  doc.text(`Bunga`, 115, 82);
  doc.text(`: ${rate}% / Thn`, 140, 82);
  doc.text(`Tenor`, 115, 88);
  doc.text(`: ${tenureYr} Tahun`, 140, 88);

  doc.setFont("helvetica", "bold");
  doc.text(`ANGSURAN: Rp ${fmtNum(monthly)} / bln`, 18, 92);
  doc.text(`TOTAL BAYAR: Rp ${fmtNum(totalPay)}`, 115, 92);

  // 4. AMORTIZATION TABLE
  let yearlyData = [];
  let currentYear = 1;
  let year_pP = 0, year_iP = 0, year_total = 0;
  let last_balance = 0, monthly_angsuran = 0;

  amortData.forEach((d, index) => {
    year_pP += d.pP; year_iP += d.iP; year_total += d.monthly;
    last_balance = d.balance; monthly_angsuran = d.monthly;
    
    if (d.m % 12 === 0 || index === amortData.length - 1) {
      yearlyData.push([
        currentYear,
        fmtNum(Math.round(monthly_angsuran)),
        fmtNum(Math.round(year_total)),
        fmtNum(Math.round(year_pP)),
        fmtNum(Math.round(year_iP)),
        fmtNum(Math.round(last_balance))
      ]);
      currentYear++;
      year_pP = 0; year_iP = 0; year_total = 0;
    }
  });

  doc.autoTable({
    startY: 105,
    head: [['Thn', 'Angsuran/Bln', 'Total/Thn', 'Pokok/Thn', 'Bunga/Thn', 'Sisa Pokok']],
    body: yearlyData,
    theme: 'grid',
    headStyles: { 
        fillColor: [30, 30, 30], 
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
    },
    styles: { 
        fontSize: 8, 
        halign: 'right', 
        font: 'helvetica',
        cellPadding: 3
    },
    columnStyles: { 0: { halign: 'center' } },
    alternateRowStyles: { fillColor: [248, 250, 252] }
  });

  // 5. SIGNATURE SECTION
  const finalY = doc.lastAutoTable.finalY + 20;
  if (finalY < 250) {
      doc.setFontSize(9);
      doc.setTextColor(0);
      doc.text("Disiapkan oleh,", 14, finalY);
      doc.text("Pemeriksa Keuangan", 14, finalY + 5);
      doc.line(14, finalY + 25, 60, finalY + 25);
      doc.text("( Mulyani )", 14, finalY + 30);

      doc.text("Disetujui oleh,", 140, finalY);
      doc.text("Manajer Operasional", 140, finalY + 5);
      doc.line(140, finalY + 25, 186, finalY + 25);
      doc.text("( EDISUYITNO )", 140, finalY + 30);
  }

  // 6. FOOTER
  const pageCount = doc.internal.getNumberOfPages();
  for(let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Edisuyitno Financial Services - KPR Analysis - ${reportId}`, 14, 285);
      doc.text(`Halaman ${i} dari ${pageCount}`, 170, 285);
  }

  doc.save(`${reportId}_Simulasi_KPR.pdf`);
}
function hideDragHint() {
  const hint = document.getElementById('dragHint');
  hint.classList.add('fade');
}

function syncSlider(sliderId, inputId, isFormatted) {
  const slider = document.getElementById(sliderId);
  const input  = document.getElementById(inputId);
  slider.addEventListener('input', () => {
    if (isFormatted) {
      input.value = parseInt(slider.value).toLocaleString('id-ID');
    } else {
      input.value = slider.value;
    }
    updateSliderBg(slider);
  });
  input.addEventListener('input', () => {
    const v = isFormatted ? raw(input.value) : parseFloat(input.value);
    slider.value = v;
    updateSliderBg(slider);
  });
}

function updateSliderBg(slider) {
  const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
  slider.style.setProperty('--pct', pct + '%');
}

// ─── INIT ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initThree();

  // Bind auto-format (thousand separator) to all money text inputs
  ['loanAmount', 'dpRp', 'extraPayment'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      bindMoneyInput(el);
      updateTerbilang(el.id);
    }
  });

  // Main input listeners for live calculation
  ['loanAmount', 'interestRate', 'tenure'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.addEventListener('input', calcLoan);
  });

  // Quick Add Zeros
  document.querySelectorAll('.qa-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.target);
      const zeros = parseInt(btn.dataset.zeros);
      const val = raw(target.value);
      if (val > 0) {
        target.value = (val * Math.pow(10, zeros)).toLocaleString('id-ID');
        target.dispatchEvent(new Event('input'));
      }
    });
  });

  syncSlider('loanSlider',   'loanAmount', true);
  syncSlider('tenureSlider', 'tenure',     false);

  // Init slider backgrounds
  ['loanSlider','dpSlider','tenureSlider'].forEach(id => updateSliderBg(document.getElementById(id)));

  // DP two-way sync: % ↔ Rp
  const dpPctEl  = document.getElementById('dpPercent');
  const dpRpEl   = document.getElementById('dpRp');
  const dpSlider = document.getElementById('dpSlider');

  dpPctEl.addEventListener('input', () => {
    const amt = raw(document.getElementById('loanAmount').value);
    const pct = parseFloat(dpPctEl.value) || 0;
    dpRpEl.value = Math.round(amt * pct / 100).toLocaleString('id-ID');
    dpSlider.value = pct; updateSliderBg(dpSlider);
    calcLoan();
  });
  dpRpEl.addEventListener('input', () => {
    const amt = raw(document.getElementById('loanAmount').value);
    const rp  = raw(dpRpEl.value);
    if (amt > 0) {
      const pct = Math.min(90, Math.round(rp / amt * 100));
      dpPctEl.value = pct; dpSlider.value = pct; updateSliderBg(dpSlider);
    }
    calcLoan();
  });
  dpSlider.addEventListener('input', () => {
    const amt = raw(document.getElementById('loanAmount').value);
    const pct = parseFloat(dpSlider.value) || 0;
    dpPctEl.value = pct;
    dpRpEl.value = Math.round(amt * pct / 100).toLocaleString('id-ID');
    updateSliderBg(dpSlider);
    calcLoan();
  });

  // Asset type toggle for detail inputs
  const assetTypeSel = document.getElementById('assetType');
  if (assetTypeSel) {
    assetTypeSel.addEventListener('change', () => {
      const isCar = assetTypeSel.value === 'car';
      const elCar = document.getElementById('detailCar');
      const elHouse = document.getElementById('detailHouse');
      if(elCar) elCar.style.display = isCar ? 'block' : 'none';
      if(elHouse) elHouse.style.display = isCar ? 'none' : 'block';
      calcLoan();
    });
  }

  // Calc button
  document.getElementById('calcBtn').addEventListener('click', calcLoan);

  // Year filter
  document.getElementById('yearFilter').addEventListener('change', function () {
    renderAmort(this.value);
  });

  // Pelunasan dipercepat
  document.getElementById('calcPelunasan').addEventListener('click', calcPelunasan);

  // Export buttons
  document.getElementById('exportExcel').addEventListener('click', exportExcel);
  document.getElementById('exportPdf').addEventListener('click', exportPDF);

  // Auto-calc when typing in prop details
  ['propBuild', 'propLand', 'carBrand', 'carYear', 'propLocation'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.addEventListener('input', () => {
      // Small debounce to avoid lagging
      clearTimeout(window.calcTimeout);
      window.calcTimeout = setTimeout(calcLoan, 500);
    });
  });  // Presets
  document.querySelectorAll('.preset-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = parseInt(btn.dataset.amount);
      if (a) {
        document.getElementById('loanAmount').value = a.toLocaleString('id-ID');
        document.getElementById('loanSlider').value = a;
        updateSliderBg(document.getElementById('loanSlider'));
      }
      if (btn.dataset.dp) {
        const pct = parseInt(btn.dataset.dp);
        document.getElementById('dpPercent').value = pct;
        document.getElementById('dpSlider').value  = pct;
        updateSliderBg(document.getElementById('dpSlider'));
        if (a) document.getElementById('dpRp').value = Math.round(a * pct / 100).toLocaleString('id-ID');
      }
      if (btn.dataset.rate)   document.getElementById('interestRate').value = btn.dataset.rate;
      if (btn.dataset.tenure) {
        document.getElementById('tenure').value       = btn.dataset.tenure;
        document.getElementById('tenureSlider').value = btn.dataset.tenure;
        updateSliderBg(document.getElementById('tenureSlider'));
      }
      if (btn.dataset.type) document.getElementById('assetType').value = btn.dataset.type;
      calcLoan();
    });
  });

  // Viewer controls
  document.getElementById('resetCam').addEventListener('click', () => { rotX = 0.3; rotY = 0.4; camDist = 7; });
  document.getElementById('toggleWire').addEventListener('click', function () {
    wireMode = !wireMode; this.classList.toggle('active', wireMode); calcLoan();
  });
  document.getElementById('toggleAnim').addEventListener('click', function () {
    isAnimating = !isAnimating; this.classList.toggle('active', isAnimating);
    this.textContent = isAnimating ? '▶' : '⏸';
  });

  // Amortization toggle
  document.getElementById('toggleAmort').addEventListener('click', function () {
    const tbl = document.getElementById('amortTable');
    tbl.classList.toggle('hidden');
    this.textContent = tbl.classList.contains('hidden')
      ? '📊 Lihat Tabel Angsuran per Tahun'
      : '📊 Sembunyikan Tabel Angsuran';
  });

  // Initial calc
  setTimeout(calcLoan, 100);
});

