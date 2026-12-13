// 儲存男女路人清單
let npcs = [];
// 儲存可互動遊樂設施與升降電梯清單
let rides = [];
// 儲存 12 塊 12x12 土地資料
let landPlots = [];
// 儲存連接件（橋、溜滑梯、樓梯、電梯平台）資料
let connectors = [];
// 儲存大樹與小花群組
let natureProps = [];
// 儲存中央金黃色雙世界交換圓環
let worldSwapRingObj = null;
// 儲存西北翼夢幻大城堡入口（走進城堡進入馬力歐三關）
let castlePortalObj = null;
// 儲存目前世界模式（'warm' 多彩主世界 / 'blue' 藍色高中世界）
let activeWorldMode = 'warm';

// 儲存天空太陽、月亮與星星 3D 物件
let skyCelestialObj = {
  sunMesh: null,
  moonMesh: null,
  starsPoints: null,
  cloudsGroup: null
};

// 儲存主角小王子狀態與物理參數
let prince = {
  mesh: null,
  velY: 0,
  isGrounded: true,
  moveSpeed: 0.26,
  jumpForce: 0.32,
  gravity: 0.015,
  currentGroundY: 1.8,
  ridingRide: null,
  rideJumpOffsetY: 0,
  rideJumpVelY: 0,
  facingYaw: 0,
  upJumpLock: 0
};

function isRidingElevator() {
  if (!prince.ridingRide) return false;
  const t = prince.ridingRide.animType;
  return t === 'standaloneElevator' || t === 'elevatorLift';
}

function triggerElevatorJump() {
  if (!isRidingElevator()) return;
  if (prince.rideJumpOffsetY <= 0.001 && prince.upJumpLock <= 0) {
    prince.rideJumpVelY = 0.26;
    prince.upJumpLock = 12;
  }
}

function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffbe0b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1d1e22';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

function findWalkableSurfaceAt(x, z) {
  for (let i = 0; i < connectors.length; i++) {
    const c = connectors[i];
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
      if (c.kind === 'elevator') {
        const elevY = c.getCurrentY ? c.getCurrentY() : c.startY;
        return { walkable: true, y: elevY, kind: 'elevator' };
      }
      let t = 0;
      if (c.axis === 'x') {
        const span = c.endX - c.startX;
        t = span !== 0 ? constrain((x - c.startX) / span, 0, 1) : 0;
      } else {
        const span = c.endZ - c.startZ;
        t = span !== 0 ? constrain((z - c.startZ) / span, 0, 1) : 0;
      }
      if (c.kind === 'stairs') {
        const idx = Math.min(c.steps - 1, Math.floor(t * c.steps));
        return {
          walkable: true,
          y: c.startY + (idx + 1) * c.stepRise,
          kind: c.kind
        };
      }
      if (c.kind === 'slide') {
        const slideT = constrain((t - c.rampStartT) / Math.max(0.01, c.rampEndT - c.rampStartT), 0, 1);
        return {
          walkable: true,
          y: c.startY + slideT * (c.endY - c.startY),
          kind: c.kind
        };
      }
      return {
        walkable: true,
        y: c.startY + t * (c.endY - c.startY),
        kind: c.kind
      };
    }
  }

  for (let i = 0; i < landPlots.length; i++) {
    const p = landPlots[i];
    const half = p.size / 2;
    if (Math.abs(x - p.x) <= half && Math.abs(z - p.z) <= half) {
      return { walkable: true, y: p.topY, kind: 'land' };
    }
  }

  return { walkable: false, y: null, kind: 'enclave' };
}

function getSurfaceHeightAt(x, z) {
  const info = findWalkableSurfaceAt(x, z);
  if (info.walkable && info.y !== null) {
    return info.y;
  }
  let nearestY = 1.8;
  let minDist = Infinity;
  for (let i = 0; i < landPlots.length; i++) {
    const d = Math.hypot(x - landPlots[i].x, z - landPlots[i].z);
    if (d < minDist) {
      minDist = d;
      nearestY = landPlots[i].topY;
    }
  }
  return nearestY;
}

// 建立太陽、月亮、星星與白雲，配合一天 24 小時（15秒=1小時）動態升降與顯隱
function buildSkyCelestialObjects(scene) {
  skyCelestialObj = {
    sunMesh: null,
    moonMesh: null,
    starsPoints: null,
    cloudsGroup: null
  };

  // 太陽
  const sunGeo = new THREE.SphereGeometry(5.5, 24, 24);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(0, 45, -110);
  scene.add(sunMesh);
  skyCelestialObj.sunMesh = sunMesh;

  // 月亮
  const moonGeo = new THREE.SphereGeometry(4.4, 24, 24);
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(0, 48, -110);
  moonMesh.visible = false;
  scene.add(moonMesh);
  skyCelestialObj.moonMesh = moonMesh;

  // 夜晚閃爍星星（180 顆）
  const starCount = 180;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 140;
    starPositions[i * 3] = Math.cos(angle) * dist;
    starPositions[i * 3 + 1] = 36 + Math.random() * 68;
    starPositions[i * 3 + 2] = Math.sin(angle) * dist;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.55,
    transparent: true,
    opacity: 0.9
  });
  const starsPoints = new THREE.Points(starGeo, starMat);
  starsPoints.visible = false;
  scene.add(starsPoints);
  skyCelestialObj.starsPoints = starsPoints;

  // 正午藍天白雲群組
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    transparent: true,
    opacity: 0.92
  });
  const cloudCoords = [
    [-45, 34, -55],
    [-12, 38, -70],
    [28, 35, -60],
    [58, 37, -30],
    [-55, 36, 20],
    [15, 39, 45]
  ];
  cloudCoords.forEach(([cx, cy, cz]) => {
    const c = new THREE.Group();
    c.position.set(cx, cy, cz);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 12), cloudMat);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 12), cloudMat);
    p2.position.set(-2.8, -0.4, 0.5);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 12), cloudMat);
    p3.position.set(2.9, -0.5, -0.4);
    c.add(p1, p2, p3);
    cloudsGroup.add(c);
  });
  scene.add(cloudsGroup);
  skyCelestialObj.cloudsGroup = cloudsGroup;
}

// 依目前遊戲小時（0~24）更新太陽高度、月亮與星星顯示
function updateSkyCelestials(hourFloat, centerX = 0, centerZ = 0) {
  if (!skyCelestialObj.sunMesh) return;
  const sun = skyCelestialObj.sunMesh;
  const moon = skyCelestialObj.moonMesh;
  const stars = skyCelestialObj.starsPoints;
  const clouds = skyCelestialObj.cloudsGroup;

  // 白天 05:00 ~ 18:00 顯示太陽
  if (hourFloat >= 5 && hourFloat < 18) {
    sun.visible = true;
    // 05:00 地平線(y=4) -> 12:30 最高點(y=68) -> 18:00 地平線(y=4)
    const dayProgress = (hourFloat - 5) / 13; // 0 ~ 1
    const sunAngle = dayProgress * Math.PI;
    const sunX = centerX - Math.cos(sunAngle) * 95;
    const sunY = 4 + Math.sin(sunAngle) * 64;
    const sunZ = centerZ - 95;
    sun.position.set(sunX, sunY, sunZ);

    // 清晨與黃昏太陽偏橘粉，正午偏亮金白
    if (hourFloat < 8 || hourFloat >= 15) {
      sun.material.color.setHex(0xfb923c);
    } else {
      sun.material.color.setHex(0xfef08a);
    }
  } else {
    sun.visible = false;
  }

  // 夜晚 18:00 ~ 05:00 顯示月亮與星星
  const isNight = hourFloat >= 18 || hourFloat < 5;
  if (moon) {
    moon.visible = isNight;
    if (isNight) {
      const nightHours = hourFloat >= 18 ? (hourFloat - 18) : (hourFloat + 6); // 0 ~ 11
      const nightProgress = nightHours / 11;
      const moonAngle = nightProgress * Math.PI;
      moon.position.set(
        centerX - Math.cos(moonAngle) * 88,
        14 + Math.sin(moonAngle) * 52,
        centerZ - 90
      );
    }
  }
  if (stars) {
    stars.visible = isNight;
    if (isNight) {
      stars.position.set(centerX, 0, centerZ);
      stars.rotation.y += 0.0004;
    }
  }
  if (clouds) {
    // 08:00 ~ 15:00 藍天白雲最明顯
    clouds.visible = hourFloat >= 7.5 && hourFloat <= 16.5;
    if (clouds.visible) {
      clouds.position.x = centerX + Math.sin(performance.now() * 0.00015) * 8;
      clouds.position.z = centerZ;
    }
  }
}

function buildSceneObjects(scene, worldMode = 'warm') {
  if (!scene) return;

  activeWorldMode = worldMode;
  npcs = [];
  rides = [];
  landPlots = [];
  connectors = [];
  natureProps = [];
  worldSwapRingObj = null;
  castlePortalObj = null;

  buildSkyCelestialObjects(scene);

  const isBlueWorld = worldMode === 'blue';
  const waterHex = isBlueWorld ? 0x1d4ed8 : 0x38bdf8;
  const paletteTops = isBlueWorld
    ? [0x60a5fa, 0x3b82f6, 0x93c5fd, 0x2563eb, 0x38bdf8, 0x1e40af]
    : [0x4ade80, 0xfacc15, 0xfb7185, 0x38bdf8, 0xc084fc, 0xfb923c];

  const waterGeo = new THREE.PlaneGeometry(520, 520);
  const waterMat = new THREE.MeshStandardMaterial({
    color: waterHex,
    roughness: 0.25,
    metalness: 0.12
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  water.receiveShadow = true;
  scene.add(water);

  const hazardTex = createHazardTexture();
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const landSize = 12;
  const warmPlotConfigs = [
    { x: -24, z: -18, y: 1.8 },
    { x: -12, z: -18, y: 2.8 },
    { x: 0,   z: -24, y: 1.8 },
    { x: 18,  z: -20, y: 3.2 },
    { x: -24, z: -6,  y: 1.2 },
    { x: -12, z: -6,  y: 2.8 },
    { x: 0,   z: -6,  y: 1.8 },
    { x: 12,  z: -6,  y: 1.8 },
    { x: -12, z: 6,   y: 1.2 },
    { x: 0,   z: 18,  y: 2.8 },
    { x: 14,  z: 10,  y: 1.8 },
    { x: 26,  z: 14,  y: 1.2 }
  ];

  const bluePlotConfigs = [
    { x: -28, z: -14, y: 2.0 },
    { x: -16, z: -22, y: 3.0 },
    { x: -4,  z: -16, y: 2.0 },
    { x: 12,  z: -24, y: 2.0 },
    { x: -28, z: 2,   y: 1.4 },
    { x: -12, z: -4,  y: 3.0 },
    { x: 0,   z: -6,  y: 2.0 },
    { x: 24,  z: -10, y: 3.2 },
    { x: -16, z: 12,  y: 1.4 },
    { x: 2,   z: 10,  y: 2.0 },
    { x: 18,  z: 8,   y: 1.4 },
    { x: 10,  z: 22,  y: 2.4 }
  ];

  const plotConfigs = isBlueWorld ? bluePlotConfigs : warmPlotConfigs;

  plotConfigs.forEach((cfg, idx) => {
    const topMat = new THREE.MeshStandardMaterial({ color: paletteTops[idx % paletteTops.length], roughness: 0.7 });
    const mats = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
    const geo = new THREE.BoxGeometry(landSize, cfg.y, landSize);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set(cfg.x, cfg.y / 2, cfg.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    landPlots.push({
      id: idx,
      x: cfg.x,
      z: cfg.z,
      topY: cfg.y,
      size: landSize
    });
  });

  const warmLinks = [
    { a: 0, b: 1, type: 'auto' },
    { a: 1, b: 2, type: 'slide' },
    { a: 2, b: 3, type: 'elevator' },
    { a: 0, b: 4, type: 'auto' },
    { a: 1, b: 5, type: 'auto' },
    { a: 5, b: 6, type: 'slide' },
    { a: 6, b: 7, type: 'auto' },
    { a: 4, b: 5, type: 'stairs' },
    { a: 5, b: 8, type: 'stairs' },
    { a: 8, b: 9, type: 'stairs' },
    { a: 7, b: 10, type: 'auto' },
    { a: 10, b: 11, type: 'slide' }
  ];

  const blueLinks = [
    { a: 0, b: 1, type: 'stairs' },
    { a: 1, b: 2, type: 'slide' },
    { a: 2, b: 3, type: 'auto' },
    { a: 0, b: 4, type: 'auto' },
    { a: 2, b: 5, type: 'stairs' },
    { a: 5, b: 6, type: 'slide' },
    { a: 6, b: 7, type: 'elevator' },
    { a: 4, b: 8, type: 'auto' },
    { a: 8, b: 9, type: 'stairs' },
    { a: 6, b: 9, type: 'auto' },
    { a: 9, b: 10, type: 'slide' },
    { a: 9, b: 11, type: 'stairs' }
  ];

  const links = isBlueWorld ? blueLinks : warmLinks;
  links.forEach((lk) => {
    buildSmartConnector(scene, landPlots[lk.a], landPlots[lk.b], lk.type, isBlueWorld);
  });

  const pStart = landPlots[5] || landPlots[0];
  if (pStart) {
    createStandaloneElevatorRide(scene, pStart.x + 3.2, pStart.topY, pStart.z - 2.6, isBlueWorld);
  }

  const p0 = landPlots[0];
  if (p0) {
    createMegaCastleWithMarioEntrance(scene, p0.x - 0.8, p0.topY, p0.z - 0.8, isBlueWorld);
  }

  const pCenter = landPlots[6] || landPlots[0];
  if (pCenter) {
    createGoldenWorldSwapRing(scene, pCenter.x, pCenter.topY, pCenter.z);
  }

  const rideCreators = [
    createInteractiveFerrisWheel5Cabins,
    createInteractiveMegaRollerCoaster,
    createInteractiveCarousel,
    createInteractiveHotAirBalloon,
    createInteractiveIceCreamCart,
    createInteractiveReferencePirateShip,
    createInteractiveSpinnerTent,
    createInteractiveMiniTrain,
    createInteractiveSwingChair,
    createInteractiveSeesaw,
    createInteractiveTireSwing
  ];

  landPlots.forEach((p, idx) => {
    if (idx !== 0 && idx !== 6) {
      const fn1 = rideCreators[idx % rideCreators.length];
      fn1(scene, p.x - 2.4, p.topY, p.z - 2.2, isBlueWorld);
    }
    if (idx !== 0) {
      const fn2 = rideCreators[(idx + 3) % rideCreators.length];
      fn2(scene, p.x + 2.7, p.topY, p.z + 2.4, isBlueWorld);
    }

    createBigPolyTree(scene, p.x - 3.8, p.topY, p.z + 3.4, isBlueWorld);
    createFlowerPatch(scene, p.x + 3.6, p.topY, p.z - 3.4, isBlueWorld);
  });

  if (pStart) {
    createIllustratedPrince(scene, pStart.x, pStart.topY, pStart.z, isBlueWorld);
  }

  if (landPlots.length >= 10) {
    createPersonNPC(scene, 'boy', new THREE.Vector3(landPlots[1].x, landPlots[1].topY, landPlots[1].z), new THREE.Vector3(landPlots[2].x, landPlots[2].topY, landPlots[2].z), 0.055, 0x2563eb);
    createPersonNPC(scene, 'girl', new THREE.Vector3(landPlots[5].x, landPlots[5].topY, landPlots[5].z), new THREE.Vector3(landPlots[6].x - 2.2, landPlots[6].topY, landPlots[6].z), 0.05, 0xf43f5e);
    createPersonNPC(scene, 'boy', new THREE.Vector3(landPlots[8].x, landPlots[8].topY, landPlots[8].z), new THREE.Vector3(landPlots[9].x, landPlots[9].topY, landPlots[9].z), 0.052, 0x16a34a);
    createPersonNPC(scene, 'girl', new THREE.Vector3(landPlots[7].x, landPlots[7].topY, landPlots[7].z), new THREE.Vector3(landPlots[10].x, landPlots[10].topY, landPlots[10].z), 0.048, 0xea580c);
  }
}

function createStandaloneElevatorRide(scene, x, baseY, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  [-1.1, 1.1].forEach((xOff) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 8), frameMat);
    post.position.set(xOff, 2.1, -1.1);
    post.castShadow = true;
    group.add(post);
  });

  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.28, 2.4),
    new THREE.MeshStandardMaterial({
      color: isBlueWorld ? 0x38bdf8 : 0xfacc15,
      emissive: isBlueWorld ? 0x0284c7 : 0xca8a04,
      emissiveIntensity: 0.25,
      roughness: 0.4
    })
  );
  platform.position.set(0, 0.14, 0);
  platform.castShadow = true;
  platform.receiveShadow = true;
  group.add(platform);
  scene.add(group);

  rides.push({
    id: `ride_elev_${Math.round(x)}_${Math.round(z)}`,
    name: '觀光升降電梯',
    x,
    y: baseY,
    z,
    mountObj: platform,
    animType: 'standaloneElevator',
    baseLocalY: 0.14,
    amp: 1.8,
    speed: 0.0022,
    radius: 3.4,
    seatOffset: new THREE.Vector3(0, 0.15, 0)
  });
}

// 連接兩塊土地的電梯：平台長度直接橫跨 spanLen 並延伸銜接兩塊土地邊緣，讓玩家可以直接走過去
function buildSmartConnector(scene, pA, pB, forceType, isBlueWorld) {
  if (!scene || !pA || !pB) return;

  const dx = pB.x - pA.x;
  const dz = pB.z - pA.z;
  const yaw = Math.atan2(dx, dz);
  const centerDist = Math.hypot(dx, dz) || 1;
  const halfLand = pA.size / 2;
  const ux = dx / centerDist;
  const uz = dz / centerDist;

  if (forceType === 'auto' && centerDist <= pA.size + 1.2 && Math.abs(pB.topY - pA.topY) < 0.04) {
    return;
  }

  const startX = pA.x + ux * (halfLand - 0.15);
  const startZ = pA.z + uz * (halfLand - 0.15);
  const endX = pB.x - ux * (halfLand - 0.15);
  const endZ = pB.z - uz * (halfLand - 0.15);
  const startY = Math.max(0.2, pA.topY);
  const spanLen = Math.max(2.2, Math.hypot(endX - startX, endZ - startZ));
  const connWidth = 3.2;

  const minX = Math.min(startX, endX) - connWidth * 0.55;
  const maxX = Math.max(startX, endX) + connWidth * 0.55;
  const minZ = Math.min(startZ, endZ) - connWidth * 0.55;
  const maxZ = Math.max(startZ, endZ) + connWidth * 0.55;
  const axis = Math.abs(dx) >= Math.abs(dz) ? 'x' : 'z';

  if (forceType === 'elevator') {
    const midX = (startX + endX) / 2;
    const midZ = (startZ + endZ) / 2;
    const lowY = Math.min(startY, pB.topY);
    const highY = Math.max(startY, pB.topY);
    // 加長電梯平台長度（spanLen + 1.2），完整跨接兩塊土地的邊緣
    const elevLength = spanLen + 1.2;

    const elevGroup = new THREE.Group();
    elevGroup.position.set(midX, 0, midZ);
    elevGroup.rotation.y = yaw;

    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
    // 在兩塊土地交界處各立兩根升降導柱
    [-1.55, 1.55].forEach((xOff) => {
      [-elevLength * 0.42, elevLength * 0.42].forEach((zOff) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, highY + 1.6, 8), railMat);
        col.position.set(xOff, (highY + 1.6) / 2, zOff);
        col.castShadow = true;
        elevGroup.add(col);
      });
    });

    // 加長型電梯走道平台（含兩側安全護欄），讓玩家能直接步行通過到另一塊土地
    const platformUnit = new THREE.Group();
    platformUnit.position.y = lowY;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(connWidth, 0.28, elevLength),
      new THREE.MeshStandardMaterial({
        color: isBlueWorld ? 0x38bdf8 : 0xfacc15,
        emissive: isBlueWorld ? 0x0284c7 : 0xca8a04,
        emissiveIntensity: 0.22,
        roughness: 0.4
      })
    );
    deck.position.y = -0.14;
    deck.castShadow = true;
    deck.receiveShadow = true;
    platformUnit.add(deck);

    const guardMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.35 });
    [-connWidth / 2 + 0.12, connWidth / 2 - 0.12].forEach((xOff) => {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, elevLength), guardMat);
      sideBar.position.set(xOff, 0.62, 0);
      sideBar.castShadow = true;
      platformUnit.add(sideBar);
    });

    elevGroup.add(platformUnit);
    scene.add(elevGroup);

    // 碰撞區間覆蓋整段 startX~endX 與 startZ~endZ，使玩家能直接走上電梯走道到另一塊土地
    connectors.push({
      kind: 'elevator',
      axis,
      startX,
      endX,
      startZ,
      endZ,
      startY: lowY,
      endY: highY,
      minX,
      maxX,
      minZ,
      maxZ,
      platformMesh: platformUnit,
      getCurrentY: () => platformUnit.position.y
    });

    rides.push({
      id: `ride_bridge_elev_${Math.round(midX)}_${Math.round(midZ)}`,
      name: '跨島連接電梯',
      x: midX,
      y: lowY,
      z: midZ,
      mountObj: platformUnit,
      animType: 'elevatorLift',
      lowY,
      highY,
      radius: Math.max(3.8, elevLength * 0.5),
      seatOffset: new THREE.Vector3(0, 0.15, 0)
    });
    return;
  }

  if ((forceType === 'auto' && Math.abs(pB.topY - startY) < 0.04) || forceType === 'bridge') {
    const endY = startY;
    connectors.push({ kind: 'bridge', axis, startX, startZ, startY, endX, endZ, endY, minX, maxX, minZ, maxZ });
    const group = new THREE.Group();
    group.position.set((startX + endX) / 2, startY, (startZ + endZ) / 2);
    group.rotation.y = yaw;

    const pierMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    [-spanLen * 0.35, spanLen * 0.35].forEach((zOff) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.6, startY, 0.6), pierMat);
      pier.position.set(0, -startY / 2, zOff);
      pier.castShadow = true;
      group.add(pier);
    });

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(connWidth, 0.04, spanLen),
      new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x60a5fa : 0xd97706, roughness: 0.7 })
    );
    deck.position.y = 0.02;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const railMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.4 });
    [-connWidth / 2 + 0.14, connWidth / 2 - 0.14].forEach((xOff) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, spanLen), railMat);
      rail.position.set(xOff, 0.68, 0);
      rail.castShadow = true;
      group.add(rail);

      [-spanLen * 0.42, 0, spanLen * 0.42].forEach((zOff) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), railMat);
        post.position.set(xOff, 0.35, zOff);
        post.castShadow = true;
        group.add(post);
      });
    });
    scene.add(group);
  } else if (forceType === 'slide' || pB.topY < startY) {
    const slideDrop = 0.04;
    const endY = Math.max(0.05, startY - slideDrop);
    const slopeAngle = constrain(radians(45), radians(30), radians(80));
    const rampHorizLen = Math.min(spanLen * 0.5, slideDrop / Math.tan(slopeAngle));
    const leadLen = Math.max(0.1, (spanLen - rampHorizLen) * 0.5);
    const rampStartT = leadLen / spanLen;
    const rampEndT = (leadLen + rampHorizLen) / spanLen;

    connectors.push({
      kind: 'slide',
      axis,
      startX,
      startZ,
      startY,
      endX,
      endZ,
      endY,
      rampStartT,
      rampEndT,
      minX,
      maxX,
      minZ,
      maxZ
    });

    const group = new THREE.Group();
    group.position.set(startX, startY, startZ);
    group.rotation.y = yaw;

    const chuteMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0xf97316, roughness: 0.35 });
    const railMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x93c5fd : 0xffbe0b, roughness: 0.45 });

    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(connWidth * 0.88, 0.04, leadLen), chuteMat);
    topDeck.position.set(0, -0.02, leadLen * 0.5);
    topDeck.castShadow = true;
    topDeck.receiveShadow = true;
    group.add(topDeck);

    const inclineLen = Math.hypot(rampHorizLen, slideDrop);
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0, leadLen);
    rampPivot.rotation.x = slopeAngle;

    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(connWidth * 0.88, 0.04, inclineLen), chuteMat);
    rampMesh.position.set(0, -0.02, inclineLen * 0.5);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    rampPivot.add(rampMesh);

    [-(connWidth * 0.44), connWidth * 0.44].forEach((xOff) => {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, inclineLen), railMat);
      guard.position.set(xOff, 0.15, inclineLen * 0.5);
      guard.castShadow = true;
      rampPivot.add(guard);
    });
    group.add(rampPivot);

    const bottomDeck = new THREE.Mesh(new THREE.BoxGeometry(connWidth * 0.88, 0.04, leadLen), chuteMat);
    bottomDeck.position.set(0, -slideDrop - 0.02, leadLen + rampHorizLen + leadLen * 0.5);
    bottomDeck.castShadow = true;
    bottomDeck.receiveShadow = true;
    group.add(bottomDeck);

    [-(connWidth * 0.44), connWidth * 0.44].forEach((xOff) => {
      const topSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, leadLen), railMat);
      topSide.position.set(xOff, 0.15, leadLen * 0.5);
      group.add(topSide);

      const botSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, leadLen), railMat);
      botSide.position.set(xOff, -slideDrop + 0.15, leadLen + rampHorizLen + leadLen * 0.5);
      group.add(botSide);
    });

    scene.add(group);
  } else {
    const steps = 10;
    const stepRise = 0.03;
    const totalRise = stepRise * steps;
    const endY = startY + totalRise;

    connectors.push({
      kind: 'stairs',
      axis,
      steps,
      stepRise,
      startX,
      startZ,
      startY,
      endX,
      endZ,
      endY,
      minX,
      maxX,
      minZ,
      maxZ
    });

    const group = new THREE.Group();
    group.position.set(startX, startY, startZ);
    group.rotation.y = yaw;

    const stepDepth = spanLen / steps;
    const stepEvenMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x60a5fa : 0xfacc15, roughness: 0.5 });
    const stepOddMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xf97316, roughness: 0.55 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });

    for (let i = 0; i < steps; i++) {
      const stepHeight = (i + 1) * stepRise;
      const stepCenterZ = (i + 0.5) * stepDepth;

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(connWidth - 0.18, stepHeight + 0.18, stepDepth * 0.96),
        i % 2 === 0 ? stepEvenMat : stepOddMat
      );
      block.position.set(0, (stepHeight - 0.18) * 0.5, stepCenterZ);
      block.castShadow = true;
      block.receiveShadow = true;
      group.add(block);

      [-connWidth * 0.47, connWidth * 0.47].forEach((xOff) => {
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, stepHeight + 0.24, stepDepth),
          cheekMat
        );
        tooth.position.set(xOff, (stepHeight - 0.16) * 0.5, stepCenterZ);
        tooth.castShadow = true;
        group.add(tooth);
      });
    }

    const railMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    [-connWidth * 0.47, connWidth * 0.47].forEach((xOff) => {
      const railLen = Math.hypot(spanLen, totalRise);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, railLen), railMat);
      rail.position.set(xOff, totalRise * 0.5 + 0.55, spanLen * 0.5);
      rail.rotation.x = -Math.atan2(totalRise, spanLen);
      group.add(rail);

      [0.08, 0.5, 0.92].forEach((ratio) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), railMat);
        post.position.set(xOff, ratio * totalRise + 0.28, ratio * spanLen);
        group.add(post);
      });
    });

    scene.add(group);
  }
}

function createMegaCastleWithMarioEntrance(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const wallMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0xe0f2fe : 0xfffbeb, roughness: 0.65 });
  const mainRoof = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xe11d48, roughness: 0.45 });
  const sideRoof = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x38bdf8 : 0x2563eb, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.4, roughness: 0.3 });

  const baseHall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 4.8), wallMat);
  baseHall.position.set(0, 2.0, 0);
  baseHall.castShadow = true;
  baseHall.receiveShadow = true;
  group.add(baseHall);

  const centralTower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.8, 2.4), wallMat);
  centralTower.position.set(0, 3.4, 0);
  centralTower.castShadow = true;
  group.add(centralTower);

  const centralCone = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.0, 10), mainRoof);
  centralCone.position.set(0, 8.3, 0);
  centralCone.castShadow = true;
  group.add(centralCone);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), goldMat);
  orb.position.set(0, 9.95, 0);
  group.add(orb);

  const gateFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 2.4, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65
    })
  );
  gateFrame.position.set(0, 1.2, 2.45);
  group.add(gateFrame);

  const gateInner = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 1.9, 0.46),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95
    })
  );
  gateInner.position.set(0, 1.0, 2.48);
  group.add(gateInner);

  [-3.0, 3.0].forEach((tx, idx) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.7, 4.8, 1.7), wallMat);
    tower.position.set(tx, 2.4, 0.5);
    tower.castShadow = true;
    group.add(tower);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.2, 10), idx === 0 ? sideRoof : mainRoof);
    cone.position.set(tx, 5.9, 0.5);
    cone.castShadow = true;
    group.add(cone);
  });
  scene.add(group);

  castlePortalObj = {
    x: x,
    y: y,
    z: z + 2.7,
    gateInner: gateInner,
    radius: 2.3,
    cooldown: 0
  };
}

function createGoldenWorldSwapRing(scene, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.55, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  ped.position.y = 0.12;
  ped.receiveShadow = true;
  group.add(ped);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.16, 14, 36),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      metalness: 0.5,
      roughness: 0.2
    })
  );
  outerRing.position.y = 1.45;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.1, 12, 28),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xeab308,
      emissiveIntensity: 0.85
    })
  );
  innerRing.position.y = 1.45;
  group.add(innerRing);

  scene.add(group);
  worldSwapRingObj = {
    x,
    y,
    z,
    outerRing,
    innerRing,
    radius: 2.0,
    cooldown: 0
  };
}

// 建立設施專屬 3D 搶地旗幟（預設隱藏，有人在該設施答對最多次時插上代表顏色旗幟）
function createFacilityFlagMesh(scene, x, y, z) {
  const flagGroup = new THREE.Group();
  flagGroup.position.set(x + 1.45, y, z + 1.25);
  flagGroup.visible = false;

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.07, 3.1, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.25 })
  );
  pole.position.y = 1.55;
  pole.castShadow = true;
  flagGroup.add(pole);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.2 })
  );
  finial.position.y = 3.15;
  flagGroup.add(finial);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.28,
    roughness: 0.4,
    side: THREE.DoubleSide
  });
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.08), clothMat);
  cloth.position.set(0.58, 2.68, 0);
  cloth.castShadow = true;
  flagGroup.add(cloth);

  scene.add(flagGroup);
  return { flagGroup, clothMat };
}

function registerRide(name, x, y, z, mountObj, animType, extra = {}) {
  const idx = rides.length + 1;
  const id = `fac_${idx}_${name}`;
  const flagObj = scene ? createFacilityFlagMesh(scene, x, y, z) : null;
  rides.push({
    id,
    name,
    x,
    y,
    z,
    mountObj,
    animType,
    radius: 3.1,
    flagObj,
    ...extra
  });
}

// 根據伺服器廣播的設施佔領狀態更新所有設施上的旗幟顯示與顏色
function updateFacilityFlags(facilitiesMap) {
  if (!facilitiesMap) return;
  for (const r of rides) {
    if (!r.flagObj) continue;
    const info = facilitiesMap[r.id];
    if (info && info.ownerId && typeof info.ownerColorInt === 'number') {
      r.flagObj.flagGroup.visible = true;
      r.flagObj.clothMat.color.setHex(info.ownerColorInt);
      r.flagObj.clothMat.emissive.setHex(info.ownerColorInt);
    } else {
      r.flagObj.flagGroup.visible = false;
    }
  }
}

function createInteractiveFerrisWheel5Cabins(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const supMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const whMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0xe11d48, roughness: 0.4 });
  const cabinColors = [0x38bdf8, 0xf43f5e, 0xfacc15, 0x4ade80, 0xc084fc];

  [-0.7, 0.7].forEach((zOff) => {
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), supMat);
    lLeg.position.set(-0.9, 1.55, zOff);
    lLeg.rotation.z = -0.25;
    lLeg.castShadow = true;
    group.add(lLeg);

    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), supMat);
    rLeg.position.set(0.9, 1.55, zOff);
    rLeg.rotation.z = 0.25;
    rLeg.castShadow = true;
    group.add(rLeg);
  });

  const wheel = new THREE.Group();
  wheel.position.set(0, 3.0, 0);
  const wheelRadius = 1.85;

  [-0.45, 0.45].forEach((zOff) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.08, 8, 25), whMat);
    ring.position.z = zOff;
    ring.castShadow = true;
    wheel.add(ring);
  });

  let firstCabin = null;
  const cabinCount = 5;
  for (let i = 0; i < cabinCount; i++) {
    const ang = (i / cabinCount) * Math.PI * 2;
    const cx = Math.cos(ang) * wheelRadius;
    const cy = Math.sin(ang) * wheelRadius;

    const spoke = new THREE.Mesh(new THREE.BoxGeometry(wheelRadius, 0.05, 0.05), whMat);
    spoke.position.set(cx / 2, cy / 2, 0);
    spoke.rotation.z = ang;
    wheel.add(spoke);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.44, 0.78),
      new THREE.MeshStandardMaterial({ color: cabinColors[i % cabinColors.length], roughness: 0.4 })
    );
    cabin.position.set(cx, cy, 0);
    cabin.castShadow = true;
    wheel.add(cabin);
    if (i === 0) firstCabin = cabin;
  }

  group.add(wheel);
  scene.add(group);
  registerRide('五廂摩天輪', x, y, z, wheel, 'rotateZ', { speed: 0.015, mountChild: firstCabin, seatOffset: new THREE.Vector3(0, 0.25, 0) });
}

function createInteractiveMegaRollerCoaster(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const trackMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x93c5fd : 0x10b981, roughness: 0.4 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 });

  const segments = 24;
  const radiusX = 2.6;
  const radiusZ = 1.9;
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const tx = Math.cos(t) * radiusX;
    const tz = Math.sin(t) * radiusZ;
    const ty = Math.max(0.3, 1.15 + Math.sin(t * 2) * 0.65);

    const railNode = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.45), trackMat);
    railNode.position.set(tx, ty, tz);
    railNode.rotation.y = -t;
    railNode.castShadow = true;
    group.add(railNode);

    if (i % 4 === 0) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, ty, 6), pillarMat);
      pillar.position.set(tx, ty / 2, tz);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }

  const car = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.38, 0.72),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
  );
  car.position.set(radiusX, 1.15, 0);
  car.castShadow = true;
  group.add(car);

  scene.add(group);
  registerRide('大型雲霄飛車', x, y, z, car, 'coasterPath', {
    carMesh: car,
    radiusX,
    radiusZ,
    speed: 0.0022,
    seatOffset: new THREE.Vector3(0, 0.25, 0)
  });
}

function createInteractiveMiniTrain(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const spinner = new THREE.Group();
  const loco = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xeab308, roughness: 0.5 })
  );
  loco.position.set(1.25, 0.35, 0);
  loco.castShadow = true;
  spinner.add(loco);

  const carriage = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.45, 0.75),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x38bdf8 : 0x10b981, roughness: 0.5 })
  );
  carriage.position.set(0.9, 0.32, -1.0);
  carriage.castShadow = true;
  spinner.add(carriage);

  group.add(spinner);
  scene.add(group);
  registerRide('彩繪小火車', x, y, z, spinner, 'rotateY', { speed: 0.025, mountChild: loco, seatOffset: new THREE.Vector3(0, 0.3, 0) });
}

function createInteractiveSwingChair(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 2.5, 10),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0xf43f5e, roughness: 0.5 })
  );
  mast.position.y = 1.25;
  mast.castShadow = true;
  group.add(mast);

  const topSpin = new THREE.Group();
  topSpin.position.y = 2.35;

  const chair = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.35, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 })
  );
  chair.position.set(1.25, -0.85, 0);
  chair.castShadow = true;
  topSpin.add(chair);

  group.add(topSpin);
  scene.add(group);
  registerRide('高空飛椅', x, y, z, topSpin, 'rotateY', { speed: 0.035, mountChild: chair, seatOffset: new THREE.Vector3(0, 0.25, 0) });
}

function createInteractiveSeesaw(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const fulcrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.65, 8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 })
  );
  fulcrum.position.y = 0.325;
  group.add(fulcrum);

  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.14, 2.4),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x60a5fa : 0x84cc16, roughness: 0.5 })
  );
  plank.position.y = 0.68;
  plank.castShadow = true;
  group.add(plank);

  scene.add(group);
  registerRide('歡樂蹺蹺板', x, y, z, plank, 'swingX', { amp: 0.26, speed: 0.0035, seatOffset: new THREE.Vector3(0, 0.2, 0.8) });
}

function createInteractiveTireSwing(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const frameMat = new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xeab308, roughness: 0.5 });
  [-0.85, 0.85].forEach((xOff) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), frameMat);
    post.position.set(xOff, 1.1, 0);
    post.castShadow = true;
    group.add(post);
  });

  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.12), frameMat);
  bar.position.y = 2.2;
  group.add(bar);

  const swingPivot = new THREE.Group();
  swingPivot.position.set(0, 2.2, 0);

  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.12, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  tire.rotation.x = Math.PI / 2;
  tire.position.y = -1.25;
  tire.castShadow = true;
  swingPivot.add(tire);

  group.add(swingPivot);
  scene.add(group);
  registerRide('輪胎盪鞦韆', x, y, z, swingPivot, 'swingX', { amp: 0.45, speed: 0.004, mountChild: tire, seatOffset: new THREE.Vector3(0, 0.2, 0) });
}

function createInteractiveReferencePirateShip(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
  [-0.8, 0.8].forEach((xOff) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), frameMat);
    leg.position.set(xOff, 1.1, 0);
    leg.castShadow = true;
    group.add(leg);
  });

  const pivot = new THREE.Group();
  pivot.position.set(0, 1.9, 0);

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.52, 2.0),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0x2563eb, roughness: 0.5 })
  );
  hull.position.set(0, -1.1, 0);
  hull.castShadow = true;
  pivot.add(hull);

  group.add(pivot);
  scene.add(group);
  registerRide('星光海盜船', x, y, z, pivot, 'swingX', { amp: 0.55, speed: 0.004, mountChild: hull, seatOffset: new THREE.Vector3(0, 0.25, 0) });
}

function createInteractiveIceCreamCart(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.85, 0.95),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0x38bdf8, roughness: 0.6 })
  );
  counter.position.y = 0.425;
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.18, 1.1),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x60a5fa : 0xf43f5e, roughness: 0.5 })
  );
  awning.position.y = 1.55;
  awning.castShadow = true;
  group.add(awning);

  scene.add(group);
  registerRide('甜筒冰淇淋車', x, y, z, awning, 'bobY', { baseY: 1.55, amp: 0.1, speed: 0.004, seatOffset: new THREE.Vector3(0, 0.1, 0.8) });
}

function createInteractiveHotAirBalloon(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const balloonGroup = new THREE.Group();
  balloonGroup.position.y = 1.7;

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 14, 14),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x3b82f6 : 0xf43f5e, roughness: 0.45 })
  );
  sphere.castShadow = true;
  balloonGroup.add(sphere);

  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.34, 0.4),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
  );
  basket.position.y = -1.0;
  basket.castShadow = true;
  balloonGroup.add(basket);

  group.add(balloonGroup);
  scene.add(group);
  registerRide('夢幻熱氣球', x, y, z, balloonGroup, 'bobY', { baseY: 1.7, amp: 0.4, speed: 0.0035, mountChild: basket, seatOffset: new THREE.Vector3(0, 0.2, 0) });
}

function createInteractiveCarousel(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.9, 0.32, 18),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0xf43f5e, roughness: 0.55 })
  );
  base.position.y = 0.16;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const spinner = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 1.9, 12),
    new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.4 })
  );
  pole.position.y = 1.25;
  pole.castShadow = true;
  spinner.add(pole);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 0.95, 16),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xfacc15, roughness: 0.45 })
  );
  canopy.position.y = 2.65;
  canopy.castShadow = true;
  spinner.add(canopy);

  let mainHorse = null;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const horse = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.4, 0.58),
      new THREE.MeshStandardMaterial({ color: i === 0 ? 0xfacc15 : 0xffffff, roughness: 0.5 })
    );
    horse.position.set(Math.cos(angle) * 1.2, 0.88, Math.sin(angle) * 1.2);
    horse.rotation.y = -angle;
    horse.castShadow = true;
    spinner.add(horse);
    if (i === 0) mainHorse = horse;
  }

  group.add(spinner);
  scene.add(group);
  registerRide('皇家旋轉木馬', x, y, z, spinner, 'rotateY', { speed: 0.03, mountChild: mainHorse, seatOffset: new THREE.Vector3(0, 0.32, 0) });
}

function createInteractiveSpinnerTent(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const tentTop = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 1.05, 12),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0xf43f5e, roughness: 0.5 })
  );
  tentTop.position.y = 1.95;
  tentTop.castShadow = true;
  group.add(tentTop);

  const spinner = new THREE.Group();
  const pod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.38, 0.32, 12),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
  );
  pod.position.set(0.65, 0.22, 0);
  pod.castShadow = true;
  spinner.add(pod);

  group.add(spinner);
  scene.add(group);
  registerRide('奇幻帳篷座', x, y, z, spinner, 'rotateY', { speed: 0.032, mountChild: pod, seatOffset: new THREE.Vector3(0, 0.25, 0) });
}

function createBigPolyTree(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.32, 1.65, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, flatShading: true })
  );
  trunk.position.y = 0.825;
  trunk.castShadow = true;
  group.add(trunk);

  const crownMain = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.05, 0),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1d4ed8 : 0x16a34a, roughness: 0.7, flatShading: true })
  );
  crownMain.position.set(0, 2.05, 0);
  crownMain.castShadow = true;
  group.add(crownMain);

  scene.add(group);
  natureProps.push(group);
}

function createFlowerPatch(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const colors = isBlueWorld ? [0x93c5fd, 0x60a5fa, 0xe0f2fe] : [0xf43f5e, 0xfacc15, 0xa855f7, 0xf97316];
  for (let i = 0; i < 4; i++) {
    const ox = (i % 2 === 0 ? -1 : 1) * 0.32;
    const oz = (i < 2 ? -1 : 1) * 0.32;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x2563eb : 0x15803d, roughness: 0.8 })
    );
    stem.position.set(ox, 0.11, oz);
    group.add(stem);

    const petal = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 8),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 })
    );
    petal.position.set(ox, 0.25, oz);
    petal.castShadow = true;
    group.add(petal);
  }

  scene.add(group);
  natureProps.push(group);
}

function createIllustratedPrince(scene, x, y, z, isBlueWorld) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const blueShirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.64, 0.3),
    new THREE.MeshStandardMaterial({ color: isBlueWorld ? 0x1e3a8a : 0x2563eb, roughness: 0.55 })
  );
  blueShirt.position.y = 0.78;
  blueShirt.castShadow = true;
  group.add(blueShirt);

  const redCape = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 1.32, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })
  );
  redCape.position.set(0, 0.67, -0.18);
  redCape.castShadow = true;
  group.add(redCape);

  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.11, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  belt.position.y = 0.64;
  group.add(belt);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xffe4e6, roughness: 0.6 })
  );
  head.position.y = 1.34;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.265, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 })
  );
  hair.position.set(0, 1.42, -0.04);
  hair.castShadow = true;
  group.add(hair);

  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.21, 0.16, 7),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.45, roughness: 0.3 })
  );
  crown.position.y = 1.66;
  crown.castShadow = true;
  group.add(crown);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.48, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
  );
  stem.position.set(0.36, 0.94, 0.15);
  stem.rotation.z = -0.25;
  group.add(stem);

  const rose = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
  );
  rose.position.set(0.42, 1.18, 0.15);
  rose.castShadow = true;
  group.add(rose);

  const legGeo = new THREE.BoxGeometry(0.12, 0.42, 0.14);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.11, 0.21, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.11, 0.21, 0);
  group.add(rightLeg);

  scene.add(group);
  prince.mesh = group;
  prince.leftLeg = leftLeg;
  prince.rightLeg = rightLeg;
  prince.currentGroundY = y;
  prince.ridingRide = null;
  prince.rideJumpOffsetY = 0;
  prince.rideJumpVelY = 0;
  prince.velY = 0;
  prince.isGrounded = true;
  prince.upJumpLock = 0;
}

function createPersonNPC(scene, gender, startPos, endPos, speed, shirtColor) {
  const group = new THREE.Group();
  group.position.copy(startPos);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.54, 0.28),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 })
  );
  body.position.y = 0.68;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.6 })
  );
  head.position.y = 1.12;
  head.castShadow = true;
  group.add(head);

  if (gender === 'girl') {
    const skirt = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65 })
    );
    skirt.position.y = 0.38;
    skirt.castShadow = true;
    group.add(skirt);
  } else {
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.14, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 })
    );
    hair.position.y = 1.3;
    hair.castShadow = true;
    group.add(hair);
  }

  scene.add(group);
  npcs.push({
    mesh: group,
    start: startPos.clone(),
    end: endPos.clone(),
    progress: Math.random(),
    direction: 1,
    speed
  });
}

function toggleRideInteraction() {
  if (!prince.mesh) return null;

  if (prince.ridingRide) {
    const r = prince.ridingRide;
    const dropX = r.x;
    const dropZ = r.z + 1.5;
    const check = findWalkableSurfaceAt(dropX, dropZ);
    prince.mesh.position.set(dropX, check.walkable ? check.y : r.y, dropZ);
    prince.ridingRide = null;
    prince.rideJumpOffsetY = 0;
    prince.rideJumpVelY = 0;
    prince.isGrounded = true;
    prince.velY = 0;
    return null;
  }

  const px = prince.mesh.position.x;
  const pz = prince.mesh.position.z;

  for (let i = 0; i < rides.length; i++) {
    const r = rides[i];
    const distToBase = Math.hypot(px - r.x, pz - r.z);
    let distToMount = Infinity;
    if (r.mountObj) {
      const wp = new THREE.Vector3();
      r.mountObj.getWorldPosition(wp);
      distToMount = Math.hypot(px - wp.x, pz - wp.z);
    }
    const effectiveRadius = (r.radius || 3.1) + 0.6;
    if (distToBase <= effectiveRadius || distToMount <= effectiveRadius) {
      prince.ridingRide = r;
      prince.rideJumpOffsetY = 0;
      prince.rideJumpVelY = 0;
      prince.isGrounded = false;
      prince.velY = 0;
      return r;
    }
  }
  return null;
}

function updateSceneObjects(time, onWorldSwapCallback, onBlockedEnclaveCallback, onEnterCastleMarioCallback) {
  rides.forEach((item) => {
    if (!item.mountObj) return;
    if (item.animType === 'rotateZ') {
      item.mountObj.rotation.z += item.speed;
    } else if (item.animType === 'rotateY') {
      item.mountObj.rotation.y += item.speed;
    } else if (item.animType === 'bobY') {
      item.mountObj.position.y = item.baseY + Math.sin(time * item.speed) * item.amp;
    } else if (item.animType === 'swingX') {
      item.mountObj.rotation.x = Math.sin(time * item.speed) * item.amp;
    } else if (item.animType === 'standaloneElevator') {
      const t = (Math.sin(time * item.speed) + 1) * 0.5;
      item.mountObj.position.y = item.baseLocalY + t * item.amp;
    } else if (item.animType === 'elevatorLift') {
      const t = (Math.sin(time * 0.0018) + 1) * 0.5;
      item.mountObj.position.y = lerp(item.lowY, item.highY, t);
    } else if (item.animType === 'coasterPath' && item.carMesh) {
      const ang = time * item.speed;
      item.carMesh.position.set(
        Math.cos(ang) * item.radiusX,
        1.15 + Math.sin(ang * 2) * 0.65,
        Math.sin(ang) * item.radiusZ
      );
      item.carMesh.rotation.y = -ang;
    }

    // 旗幟微風飄動動畫
    if (item.flagObj && item.flagObj.flagGroup.visible) {
      item.flagObj.flagGroup.rotation.y = Math.sin(time * 0.004 + item.x) * 0.18;
    }
  });

  if (worldSwapRingObj && worldSwapRingObj.outerRing && worldSwapRingObj.innerRing) {
    worldSwapRingObj.outerRing.rotation.y += 0.03;
    worldSwapRingObj.innerRing.rotation.x += 0.04;
    if (worldSwapRingObj.cooldown > 0) worldSwapRingObj.cooldown -= 1;

    if (prince.mesh && !prince.ridingRide && worldSwapRingObj.cooldown <= 0) {
      const dRing = Math.hypot(prince.mesh.position.x - worldSwapRingObj.x, prince.mesh.position.z - worldSwapRingObj.z);
      if (dRing <= worldSwapRingObj.radius) {
        worldSwapRingObj.cooldown = 95;
        if (typeof onWorldSwapCallback === 'function') {
          onWorldSwapCallback();
        }
      }
    }
  }

  if (castlePortalObj) {
    if (castlePortalObj.cooldown > 0) castlePortalObj.cooldown -= 1;

    if (prince.mesh && !prince.ridingRide && castlePortalObj.cooldown <= 0) {
      const dCastle = Math.hypot(prince.mesh.position.x - castlePortalObj.x, prince.mesh.position.z - castlePortalObj.z);
      if (dCastle <= castlePortalObj.radius) {
        castlePortalObj.cooldown = 95;
        if (typeof onEnterCastleMarioCallback === 'function') {
          onEnterCastleMarioCallback();
        }
      }
    }
  }

  if (prince.mesh) {
    if (prince.upJumpLock > 0) prince.upJumpLock -= 1;

    if (prince.ridingRide) {
      const r = prince.ridingRide;
      const worldPos = new THREE.Vector3();
      if (r.mountChild) {
        r.mountChild.getWorldPosition(worldPos);
      } else if (r.mountObj) {
        r.mountObj.getWorldPosition(worldPos);
      }
      const off = r.seatOffset || new THREE.Vector3(0, 0.3, 0);

      if (isRidingElevator()) {
        if (keyIsDown(UP_ARROW) && prince.rideJumpOffsetY <= 0.001 && prince.upJumpLock <= 0) {
          prince.rideJumpVelY = 0.26;
          prince.upJumpLock = 12;
        }
        if (prince.rideJumpOffsetY > 0 || prince.rideJumpVelY !== 0) {
          prince.rideJumpOffsetY += prince.rideJumpVelY;
          prince.rideJumpVelY -= prince.gravity;
          if (prince.rideJumpOffsetY <= 0) {
            prince.rideJumpOffsetY = 0;
            prince.rideJumpVelY = 0;
          }
        }
      } else {
        prince.rideJumpOffsetY = 0;
        prince.rideJumpVelY = 0;
      }

      prince.mesh.position.set(
        worldPos.x + off.x,
        worldPos.y + off.y + prince.rideJumpOffsetY,
        worldPos.z + off.z
      );

      if (prince.leftLeg && prince.rightLeg) {
        if (prince.rideJumpOffsetY > 0.01) {
          prince.leftLeg.rotation.x = 0.55;
          prince.rightLeg.rotation.x = -0.35;
        } else {
          prince.leftLeg.rotation.x = 0;
          prince.rightLeg.rotation.x = 0;
        }
      }
    } else {
      let isWalking = false;
      let moveX = 0;
      let moveZ = 0;

      if (keyIsDown(UP_ARROW) || keyIsDown(87)) {
        moveZ -= 1;
        isWalking = true;
      }
      if (keyIsDown(DOWN_ARROW) || keyIsDown(83)) {
        moveZ += 1;
        isWalking = true;
      }
      if (keyIsDown(LEFT_ARROW) || keyIsDown(65)) {
        moveX -= 1;
        isWalking = true;
      }
      if (keyIsDown(RIGHT_ARROW) || keyIsDown(68)) {
        moveX += 1;
        isWalking = true;
      }

      if (moveX !== 0 || moveZ !== 0) {
        const len = Math.hypot(moveX, moveZ);
        const stepX = (moveX / len) * prince.moveSpeed;
        const stepZ = (moveZ / len) * prince.moveSpeed;
        const nextX = prince.mesh.position.x + stepX;
        const nextZ = prince.mesh.position.z + stepZ;

        const nextSurface = findWalkableSurfaceAt(nextX, nextZ);
        if (nextSurface.walkable) {
          prince.mesh.position.x = nextX;
          prince.mesh.position.z = nextZ;
          prince.facingYaw = Math.atan2(moveX, moveZ);
          prince.mesh.rotation.y = prince.facingYaw;
          if (typeof onBlockedEnclaveCallback === 'function') {
            onBlockedEnclaveCallback(false);
          }
        } else {
          prince.facingYaw = Math.atan2(moveX, moveZ);
          prince.mesh.rotation.y = prince.facingYaw;
          if (typeof onBlockedEnclaveCallback === 'function') {
            onBlockedEnclaveCallback(true);
          }
        }
      }

      const curSurface = findWalkableSurfaceAt(prince.mesh.position.x, prince.mesh.position.z);
      if (curSurface.walkable && curSurface.y !== null) {
        prince.currentGroundY = curSurface.y;
      }

      prince.velY = 0;
      prince.isGrounded = true;
      prince.mesh.position.y = lerp(prince.mesh.position.y, prince.currentGroundY, 0.35);

      if (prince.leftLeg && prince.rightLeg) {
        if (isWalking) {
          const swing = Math.sin(time * 0.022) * 0.5;
          prince.leftLeg.rotation.x = swing;
          prince.rightLeg.rotation.x = -swing;
        } else {
          prince.leftLeg.rotation.x = 0;
          prince.rightLeg.rotation.x = 0;
        }
      }
    }
  }

  npcs.forEach((npc) => {
    const dist = Math.hypot(npc.end.x - npc.start.x, npc.end.z - npc.start.z);
    const step = dist > 0 ? (npc.speed / dist) : 0;
    npc.progress += step * npc.direction;

    if (npc.progress >= 1) {
      npc.progress = 1;
      npc.direction = -1;
    } else if (npc.progress <= 0) {
      npc.progress = 0;
      npc.direction = 1;
    }

    const curX = lerp(npc.start.x, npc.end.x, npc.progress);
    const curZ = lerp(npc.start.z, npc.end.z, npc.progress);
    const curY = getSurfaceHeightAt(curX, curZ);

    const lookTarget = npc.direction === 1 ? npc.end : npc.start;
    npc.mesh.position.set(curX, curY, curZ);
    npc.mesh.lookAt(lookTarget.x, curY, lookTarget.z);
  });
}