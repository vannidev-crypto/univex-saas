// ═══════════════════════════════════════════
// UniVex — Three.js Background Animation
// ═══════════════════════════════════════════
(function () {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas || typeof THREE === 'undefined') return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.z = 50;

  // Detect dark mode
  const isDark = document.documentElement.classList.contains('dark');

  // ── Particle system ──
  const particleCount = 200;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const sizes = new Float32Array(particleCount);

  const colorPalette = isDark
    ? [new THREE.Color('#3b82f6'), new THREE.Color('#8b5cf6'), new THREE.Color('#f59e0b')]
    : [new THREE.Color('#1e40af'), new THREE.Color('#7c3aed'), new THREE.Color('#1d4ed8')];

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 120;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 120;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    const c = colorPalette[Math.floor(Math.random() * colorPalette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    sizes[i] = Math.random() * 2 + 0.5;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  particleGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  const particleMat = new THREE.PointsMaterial({
    size: 1.5,
    vertexColors: true,
    transparent: true,
    opacity: isDark ? 0.7 : 0.5,
    sizeAttenuation: true,
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // ── Geometric wireframes ──
  const geoShapes = [];
  const wireframeMat = new THREE.MeshBasicMaterial({
    color: isDark ? 0x3b82f6 : 0x1e40af,
    wireframe: true,
    transparent: true,
    opacity: isDark ? 0.06 : 0.04,
  });

  const shapes = [
    new THREE.IcosahedronGeometry(18, 1),
    new THREE.OctahedronGeometry(12, 0),
    new THREE.TetrahedronGeometry(8, 0),
  ];

  shapes.forEach((geo, i) => {
    const mesh = new THREE.Mesh(geo, wireframeMat.clone());
    mesh.position.set(
      (i - 1) * 30 + (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 20,
      -20 - i * 5
    );
    mesh.userData.rotSpeed = {
      x: (Math.random() - 0.5) * 0.003,
      y: (Math.random() - 0.5) * 0.003,
    };
    scene.add(mesh);
    geoShapes.push(mesh);
  });

  // ── Mouse interaction ──
  const mouse = { x: 0, y: 0 };
  document.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.y = -(e.clientY / window.innerHeight - 0.5) * 2;
  });

  // ── Animation ──
  let frame = 0;
  function animate() {
    requestAnimationFrame(animate);
    frame += 0.005;

    // Rotate particles
    particles.rotation.y += 0.0005;
    particles.rotation.x += 0.0002;

    // Rotate geometric shapes
    geoShapes.forEach((mesh) => {
      mesh.rotation.x += mesh.userData.rotSpeed.x;
      mesh.rotation.y += mesh.userData.rotSpeed.y;
    });

    // Camera subtle follow mouse
    camera.position.x += (mouse.x * 3 - camera.position.x) * 0.02;
    camera.position.y += (mouse.y * 2 - camera.position.y) * 0.02;
    camera.lookAt(scene.position);

    renderer.render(scene, camera);
  }

  animate();

  // ── Resize ──
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ── Theme change ──
  const observer = new MutationObserver(() => {
    const dark = document.documentElement.classList.contains('dark');
    wireframeMat.color.setHex(dark ? 0x3b82f6 : 0x1e40af);
    particleMat.opacity = dark ? 0.7 : 0.5;
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
})();
