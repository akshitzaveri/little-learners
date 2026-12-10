(function () {
  'use strict';

  var THREE = window.THREE;

  window.createShadowPlayground = function (canvas) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;

    var scene = new THREE.Scene();
    var camera = new THREE.OrthographicCamera(-7, 7, 4, -4, 0.1, 60);
    camera.position.set(0, 8, 14);
    camera.lookAt(0, 1.15, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc3acd8, 0.56));
    var light = new THREE.DirectionalLight(0xffecc8, 0.62);
    scene.add(light);

    var materials = {};
    function paint(color) {
      if (!materials[color]) materials[color] = new THREE.MeshLambertMaterial({ color: color });
      return materials[color];
    }

    function add(parent, geometry, material, x, y, z) {
      var mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }

    var cube = new THREE.BoxGeometry(1, 1, 1);
    function box(parent, color, x, y, z, width, height, depth) {
      var mesh = add(parent, cube, paint(color), x, y, z);
      mesh.scale.set(width, height, depth);
      return mesh;
    }

    function roundedTile(width, depth, radius, thickness, top, color) {
      var shape = new THREE.Shape();
      var x = width / 2, y = depth / 2;
      shape.moveTo(-x + radius, -y);
      shape.lineTo(x - radius, -y);
      shape.quadraticCurveTo(x, -y, x, -y + radius);
      shape.lineTo(x, y - radius);
      shape.quadraticCurveTo(x, y, x - radius, y);
      shape.lineTo(-x + radius, y);
      shape.quadraticCurveTo(-x, y, -x, y - radius);
      shape.lineTo(-x, -y + radius);
      shape.quadraticCurveTo(-x, -y, -x + radius, -y);
      var geometry = new THREE.ExtrudeGeometry(shape, {
        depth: thickness, bevelEnabled: false, curveSegments: 5
      });
      add(scene, geometry, paint(color), 0, top - thickness, 0).rotation.x = -Math.PI / 2;
    }

    roundedTile(10.95, 6.4, 0.57, 0.20, -0.28, 0x6b5a9b);
    roundedTile(10.8, 6.25, 0.55, 0.26, -0.02, 0x8b6bb2);
    roundedTile(10.7, 6.15, 0.51, 0.045, 0, 0x90c0a4);

    var grid = [];
    for (var x = -4; x <= 4; x++) grid.push(x, 0.006, -2.46, x, 0.006, 2.46);
    for (var z = -2; z <= 2; z++) grid.push(-4.9, 0.006, z, 4.9, 0.006, z);
    var gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    scene.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({
      color: 0xf2faf1, opacity: 0.32, transparent: true, depthWrite: false
    })));

    var round = new THREE.IcosahedronGeometry(1, 1);
    var trunkGeo = new THREE.CylinderGeometry(0.10, 0.14, 0.63, 7);
    function tree(x, z, size) {
      var treeGroup = new THREE.Group();
      treeGroup.position.set(x, 0, z);
      treeGroup.scale.setScalar(size);
      scene.add(treeGroup);
      add(treeGroup, trunkGeo, paint(0x7f5552), 0, 0.32, 0);
      add(treeGroup, round, paint(0x578f83), 0, 0.95, 0).scale.set(0.59, 0.83, 0.59);
      add(treeGroup, round, paint(0x86b78b), 0.30, 0.78, 0.10).scale.set(0.38, 0.49, 0.37);
    }

    tree(-4.5, -2.13, 1.12);
    tree(-3.65, -2.38, 0.77);
    tree(4.42, -2.22, 1.04);

    box(scene, 0x7e508d, 3.13, 0.14, -2.23, 0.11, 0.28, 0.41);
    box(scene, 0x7e508d, 3.91, 0.14, -2.23, 0.11, 0.28, 0.41);
    box(scene, 0xf4ac73, 3.52, 0.31, -2.20, 1.13, 0.11, 0.49);
    box(scene, 0xffc184, 3.52, 0.52, -2.42, 1.13, 0.27, 0.10);

    var petals = new THREE.IcosahedronGeometry(0.12, 0);
    [[-4.52, 1.68], [-4.80, 1.40], [-4.86, 1.95], [4.33, 1.92], [4.54, 1.57], [4.75, 2.05]]
      .forEach(function (point, index) {
        box(scene, 0x548f70, point[0], 0.11, point[1], 0.04, 0.22, 0.04);
        add(scene, petals, paint(index % 2 ? 0xffda79 : 0xffa4a3), point[0], 0.24, point[1]);
      });

    var cloudMaterial = new THREE.MeshBasicMaterial({
      color: 0xfff9f2, opacity: 0.60, transparent: true, depthWrite: false
    });
    function cloud(x, y, z, scale) {
      var pieces = [[-0.37, 0, 0.53, 0.20], [0.02, 0.11, 0.51, 0.34], [0.47, 0, 0.49, 0.19]];
      pieces.forEach(function (piece) {
        add(scene, round, cloudMaterial, x + piece[0] * scale, y + piece[1] * scale, z)
          .scale.set(piece[2] * scale, piece[3] * scale, 0.26);
      });
    }
    cloud(-4.55, 3.35, -3.15, 0.95);
    cloud(4.65, 3.10, -3.36, 0.76);

    var rocket = new THREE.Group();
    rocket.position.z = 0.5;
    scene.add(rocket);
    add(rocket, new THREE.CylinderGeometry(0.33, 0.40, 0.96, 18), paint(0xfff1d7), 0, 0.76, 0);
    add(rocket, new THREE.ConeGeometry(0.34, 0.62, 18), paint(0xf27c70), 0, 1.54, 0);
    add(rocket, new THREE.CylinderGeometry(0.40, 0.37, 0.17, 18), paint(0x6e4f91), 0, 0.23, 0);
    add(rocket, new THREE.CylinderGeometry(0.25, 0.31, 0.17, 14), paint(0x514477), 0, 0.095, 0);
    var finShape = new THREE.Shape();
    finShape.moveTo(0.25, 0.13);
    finShape.lineTo(0.66, 0.04);
    finShape.lineTo(0.51, 0.40);
    finShape.lineTo(0.29, 0.73);
    finShape.closePath();
    var finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.075, bevelEnabled: false });
    for (var i = 0; i < 3; i++) {
      add(rocket, finGeo, paint(0xf27c70), 0, 0, 0).rotation.y = i * Math.PI * 2 / 3;
    }
    add(rocket, new THREE.SphereGeometry(1, 12, 8), paint(0x634278), 0, 0.89, 0.327)
      .scale.set(0.226, 0.226, 0.091);
    add(rocket, new THREE.SphereGeometry(1, 12, 8), paint(0x69d6dd), 0, 0.89, 0.389)
      .scale.set(0.163, 0.163, 0.057);
    add(rocket, round, paint(0xddf9f4), -0.049, 0.938, 0.438).scale.set(0.040, 0.048, 0.016);

    function shadow(color) {
      var model = rocket.clone();
      var projected = new THREE.Group();
      var material = new THREE.MeshBasicMaterial({ color: color });
      model.children.forEach(function (mesh) { mesh.material = material; });
      projected.add(model);
      projected.matrixAutoUpdate = false;
      scene.add(projected);
      return projected;
    }

    var castShadow = shadow(0x514d72);
    var clueShadow = shadow(0xe7a842);
    var latitude = 23 * Math.PI / 180;

    // An equinox Sun at roughly Gujarat's latitude. The game spans morning to
    // afternoon, so the projected shadows stay on the board.
    function sunAt(time) {
      var angle = (time / 50 - 1) * 60 * Math.PI / 180;
      return new THREE.Vector3(-Math.sin(angle), Math.cos(latitude) * Math.cos(angle), Math.sin(latitude) * Math.cos(angle));
    }

    // Project the same rocket geometry onto the ground along the sunlight.
    function project(model, sun, height) {
      model.matrix.set(
        1, -sun.x / sun.y, 0, 0,
        0, 0.002, 0, height,
        0, -sun.z / sun.y, 1, 0,
        0, 0, 0, 1
      );
      model.matrixWorldNeedsUpdate = true;
    }
    project(clueShadow, sunAt(100), 0.013);

    var sunMarker = new THREE.Group();
    scene.add(sunMarker);
    add(sunMarker, new THREE.SphereGeometry(0.50, 22, 14),
      new THREE.MeshBasicMaterial({ color: 0xffc140 }), 0, 0, 0);
    var rays = new THREE.Group();
    sunMarker.add(rays);
    rays.quaternion.copy(camera.quaternion);
    var rayMaterial = new THREE.MeshBasicMaterial({ color: 0xf99e42 });
    var ray = new THREE.BoxGeometry(0.079, 0.19, 0.04);
    for (var r = 0; r < 10; r++) {
      var a = r * Math.PI / 5;
      add(rays, ray, rayMaterial, Math.sin(a) * 0.67, Math.cos(a) * 0.67, 0).rotation.z = -a;
    }

    var time = 0, from = 0, goal = 0, start = null, moving = false, frame = 0;
    function draw(now) {
      frame = 0;
      if (moving) {
        if (start === null) start = now;
        var t = Math.min((now - start) / 420, 1);
        time = from + (goal - from) * (1 - Math.pow(1 - t, 3));
        moving = t < 1;
      }
      var sun = sunAt(time);
      light.position.copy(sun).multiplyScalar(7);
      project(castShadow, sun, 0.023);
      sunMarker.position.copy(sun).multiplyScalar(4.45);
      sunMarker.position.y += 0.85;
      sunMarker.position.z -= 0.65;
      renderer.render(scene, camera);
      if (moving) schedule();
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(draw);
    }

    var lastWidth = 0, lastHeight = 0;
    function resize() {
      var width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      if (width === lastWidth && height === lastHeight) {
        schedule();
        return;
      }
      lastWidth = width;
      lastHeight = height;
      var aspect = width / height;
      var viewHeight = Math.max(7.5, 11.85 / aspect);
      camera.left = -viewHeight * aspect / 2;
      camera.right = -camera.left;
      camera.top = viewHeight / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      schedule();
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });
    window.addEventListener('pageshow', resize);
    resize();

    return function (options) {
      sunMarker.visible = options.sun;
      castShadow.visible = options.shadow;
      clueShadow.visible = options.clue;
      goal = options.time;
      from = time;
      start = null;
      moving = options.animate && Math.abs(time - goal) > 0.01;
      if (!moving) time = goal;
      resize();
    };
  };
}());
