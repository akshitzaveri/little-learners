(function () {
  'use strict';

  var THREE = window.THREE;
  var viewWidth = 12;
  var positions = [[-2.10, 2.10], [-4.02, -1.34, 1.34, 4.02]];
  window.picnicPlatePositions = function (round) {
    return positions[round].map(function (x) { return (x / viewWidth + 0.5) * 100; });
  };

  window.createPicnicScene = function (canvas) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;

    var scene = new THREE.Scene();
    var camera = new THREE.OrthographicCamera(-6, 6, 4, -4, 0.1, 50);
    camera.position.set(0, 12, 18);
    camera.lookAt(0, 0.65, 0);
    scene.add(new THREE.HemisphereLight(0xfffaf0, 0xae8674, 0.62));
    var sun = new THREE.DirectionalLight(0xfff2db, 0.72);
    sun.position.set(-4, 9, 7);
    scene.add(sun);

    var materials = {};
    function paint(color) {
      if (!materials[color]) materials[color] = new THREE.MeshLambertMaterial({ color: color });
      return materials[color];
    }

    var boxGeo = new THREE.BoxGeometry(1, 1, 1);
    var round = new THREE.SphereGeometry(1, 14, 10);
    var rock = new THREE.IcosahedronGeometry(1, 0);
    function mesh(parent, geometry, color, x, y, z, sx, sy, sz) {
      var part = new THREE.Mesh(geometry, paint(color));
      part.position.set(x, y, z);
      part.scale.set(sx, sy, sz);
      parent.add(part);
      return part;
    }
    function box(parent, color, x, y, z, w, h, d) {
      return mesh(parent, boxGeo, color, x, y, z, w, h, d);
    }
    function oval(parent, color, x, y, z, w, h, d) {
      return mesh(parent, round, color, x, y, z, w, h, d);
    }

    // Bake the toy parts into one mesh apiece so the old iPad draws a bear in one pass.
    var colored = new THREE.MeshLambertMaterial({ vertexColors: true });
    function bake(parts) {
      parts.updateMatrixWorld(true);
      var vertices = [], normals = [], colors = [];
      var point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
      parts.children.forEach(function (part) {
        var source = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
        var pixels = source.getAttribute('position');
        var directions = source.getAttribute('normal');
        var color = part.material.color;
        normalMatrix.getNormalMatrix(part.matrixWorld);
        for (var i = 0; i < pixels.count; i++) {
          point.fromBufferAttribute(pixels, i).applyMatrix4(part.matrixWorld);
          normal.fromBufferAttribute(directions, i).applyMatrix3(normalMatrix).normalize();
          vertices.push(point.x, point.y, point.z);
          normals.push(normal.x, normal.y, normal.z);
          colors.push(color.r, color.g, color.b);
        }
      });
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      return new THREE.Mesh(geometry, colored);
    }

    function turf(w, d, radius, color, bottom, height) {
      var x = w / 2, y = d / 2;
      var outline = new THREE.Shape();
      outline.moveTo(-x + radius, -y);
      outline.lineTo(x - radius, -y);
      outline.quadraticCurveTo(x, -y, x, -y + radius);
      outline.lineTo(x, y - radius);
      outline.quadraticCurveTo(x, y, x - radius, y);
      outline.lineTo(-x + radius, y);
      outline.quadraticCurveTo(-x, y, -x, y - radius);
      outline.lineTo(-x, -y + radius);
      outline.quadraticCurveTo(-x, -y, -x + radius, -y);
      var geometry = new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false, curveSegments: 5 });
      var layer = mesh(scene, geometry, color, 0, bottom, 0.1, 1, 1, 1);
      layer.rotation.x = -Math.PI / 2;
    }
    turf(11.45, 7.0, 0.7, 0x72977d, -0.45, 0.27);
    turf(11.43, 6.97, 0.7, 0xa1c994, -0.18, 0.18);

    var squares = [], colors = [];
    var cloth = [new THREE.Color(0xfff2d5), new THREE.Color(0xf5aca4), new THREE.Color(0xe38282)];
    for (var row = 0; row < 9; row++) {
      for (var col = 0; col < 16; col++) {
        var x = (col - 8) * 0.64, z = (row - 4.5) * 0.64 + 0.25;
        var right = x + 0.64, front = z + 0.64, y = 0.015;
        squares.push(x, y, z, x, y, front, right, y, front, x, y, z, right, y, front, right, y, z);
        var swatch = cloth[(row % 2) + (col % 2)];
        for (var v = 0; v < 6; v++) colors.push(swatch.r, swatch.g, swatch.b);
      }
    }
    var blanket = new THREE.BufferGeometry();
    blanket.setAttribute('position', new THREE.Float32BufferAttribute(squares, 3));
    blanket.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    blanket.computeVertexNormals();
    scene.add(new THREE.Mesh(blanket, colored));

    var meadow = new THREE.Group();
    function bush(x, z, size) {
      mesh(meadow, rock, 0x68a478, x, size * 0.47, z, size, size * 0.75, size * 0.78);
      mesh(meadow, rock, 0x83b986, x + 0.38, size * 0.28, z + 0.1, size * 0.7, size * 0.6, size * 0.62);
    }
    bush(-4.75, -2.83, 0.63);
    bush(4.45, -2.86, 0.76);
    [[-5.25, 2.72], [-5.29, 2.35], [-5.08, 2.97], [5.24, 2.71], [5.33, 2.37], [5.06, 2.96]]
      .forEach(function (point, i) {
        box(meadow, 0x5a9b68, point[0], 0.13, point[1], 0.04, 0.26, 0.04);
        mesh(meadow, rock, i % 2 ? 0xfbd377 : 0xffeee0, point[0], 0.27, point[1], 0.13, 0.11, 0.13);
      });
    scene.add(bake(meadow));

    var designs = [
      { fur: 0xc58656, paw: 0xeeae7f, scarf: 0x3f9c86 },
      { fur: 0xb66d52, paw: 0xe8a989, scarf: 0xdb6b8d },
      { fur: 0x80533f, paw: 0xbd8768, scarf: 0xebad49 },
      { fur: 0xde9d5e, paw: 0xf6c899, scarf: 0x9975cc }
    ];

    function teddy(colors) {
      var group = new THREE.Group();
      var fur = colors.fur, paw = colors.paw, scarf = colors.scarf;
      oval(group, fur, 0, 0.84, 0, 0.73, 0.79, 0.60);
      oval(group, paw, 0, 0.72, 0.48, 0.47, 0.51, 0.16);
      [-1, 1].forEach(function (side) {
        oval(group, fur, side * 0.64, 2.63, -0.02, 0.30, 0.31, 0.22);
        oval(group, paw, side * 0.64, 2.65, 0.155, 0.17, 0.18, 0.075);
        oval(group, fur, side * 0.64, 0.88, 0.19, 0.27, 0.47, 0.26).rotation.z = side * 0.45;
        oval(group, fur, side * 0.48, 0.29, 0.50, 0.37, 0.29, 0.43);
        oval(group, paw, side * 0.48, 0.27, 0.849, 0.22, 0.18, 0.10);
      });
      oval(group, scarf, 0, 1.43, 0.06, 0.65, 0.22, 0.54);
      box(group, scarf, 0.30, 1.19, 0.60, 0.28, 0.42, 0.13).rotation.z = 0.21;
      oval(group, fur, 0, 2.00, 0.02, 0.77, 0.75, 0.65);
      oval(group, paw, 0, 1.77, 0.57, 0.40, 0.27, 0.21);
      oval(group, 0x3b2726, 0, 1.89, 0.75, 0.14, 0.10, 0.085);
      oval(group, 0x604035, 0, 1.68, 0.745, 0.114, 0.032, 0.014);
      [-1, 1].forEach(function (side) {
        oval(group, 0x36292b, side * 0.27, 2.09, 0.599, 0.079, 0.106, 0.055);
        oval(group, 0xfff7e8, side * 0.27 - 0.019, 2.127, 0.645, 0.024, 0.032, 0.018);
        oval(group, 0xeaa089, side * 0.51, 1.86, 0.51, 0.12, 0.076, 0.043);
      });
      return bake(group);
    }

    var bears = designs.map(teddy);
    var dishes = designs.map(function (design) {
      var parts = new THREE.Group();
      var edge = new THREE.CylinderGeometry(0.91, 0.82, 0.13, 24);
      var face = new THREE.CylinderGeometry(0.77, 0.77, 0.027, 24);
      mesh(parts, edge, design.scarf, 0, 0.064, 0, 1, 1, 1);
      mesh(parts, face, 0xfff8e4, 0, 0.125, 0, 1, 1, 1);
      return bake(parts);
    });
    bears.concat(dishes).forEach(function (object) { scene.add(object); });

    var basket = new THREE.Group();
    box(basket, 0x956442, 0, 0.11, 2.52, 2.4, 0.19, 1.16);
    box(basket, 0xdfab69, 0, 0.26, 2.52, 2.43, 0.08, 1.18);
    [1.99, 3.05].forEach(function (z) {
      box(basket, 0xbb824e, 0, 0.24, z, 2.39, 0.26, 0.10);
      box(basket, 0xefbe7b, 0, 0.37, z, 2.46, 0.08, 0.13);
    });
    [-1.16, 1.16].forEach(function (x) {
      box(basket, 0xbb824e, x, 0.24, 2.52, 0.10, 0.26, 1.14);
      box(basket, 0xefbe7b, x, 0.37, 2.52, 0.13, 0.08, 1.19);
    });
    for (var weave = -1.0; weave < 1.1; weave += 0.31) {
      box(basket, 0xc3925c, weave, 0.26, 3.109, 0.09, 0.22, 0.026);
    }
    scene.add(bake(basket));

    var berry = new THREE.Group();
    var profile = [[0, 0], [0.07, 0.035], [0.138, 0.126], [0.168, 0.227], [0.135, 0.29], [0, 0.31]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    mesh(berry, new THREE.LatheGeometry(profile, 10), 0xbc152a, 0, 0, 0, 1, 1, 1);
    for (var petal = 0; petal < 5; petal++) {
      var angle = petal * Math.PI * 2 / 5;
      oval(berry, 0x287645, Math.sin(angle) * 0.075, 0.296, Math.cos(angle) * 0.075, 0.060, 0.024, 0.089)
        .rotation.y = angle;
    }
    for (var seed = 0; seed < 12; seed++) {
      var a = seed * 2.4;
      var high = seed % 2 === 0;
      var radius = high ? 0.162 : 0.136;
      oval(berry, 0xffdb93, Math.sin(a) * radius, high ? 0.22 : 0.126, Math.cos(a) * radius, 0.018, 0.023, 0.018);
    }
    var berryModel = bake(berry);
    var fruits = [];
    for (var index = 0; index < 8; index++) {
      // Clones share the geometry and material.
      var fruit = berryModel.clone();
      fruit.rotation.y = (index % 4) * 0.76;
      scene.add(fruit);
      fruits.push({ object: fruit, target: new THREE.Vector3(), motion: null });
    }

    var berrySlots = [[-0.21, 0.60], [0.21, 0.60], [-0.42, 0.90], [0, 0.90], [0.42, 0.90],
      [-0.39, 0.26], [0, 1.22], [0.39, 0.26]];
    var boardWidth = 0, boardHeight = 0, frame = 0, cheer = null;

    function render(now) {
      frame = 0;
      var moving = false;
      fruits.forEach(function (fruit) {
        if (!fruit.motion) return;
        if (fruit.motion.start === null) fruit.motion.start = now;
        var t = Math.min(1, (now - fruit.motion.start) / 390);
        fruit.object.position.copy(fruit.motion.from).lerp(fruit.target, t);
        fruit.object.position.y += Math.sin(Math.PI * t) * 0.78;
        if (t >= 1) fruit.motion = null;
        else moving = true;
      });
      if (cheer) {
        if (cheer.start === null) cheer.start = now;
        var elapsed = now - cheer.start;
        bears.forEach(function (bear, i) {
          var t = Math.min(1, Math.max(0, (elapsed - 75 * i) / 490));
          bear.position.y = 0.025 + Math.sin(t * Math.PI) * 0.40;
        });
        if (elapsed >= 715) cheer = null;
        else moving = true;
      }
      renderer.render(scene, camera);
      if (moving) schedule();
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(render);
    }

    function resize() {
      var width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      if (width !== boardWidth || height !== boardHeight) {
        boardWidth = width;
        boardHeight = height;
        camera.top = (viewWidth * height / width) / 2;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      }
      schedule();
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });
    window.addEventListener('pageshow', resize);

    function place(id, x, y, z, instant) {
      var fruit = fruits[id];
      fruit.object.visible = true;
      if (!instant && fruit.target.x === x && fruit.target.y === y && fruit.target.z === z) return;
      fruit.target.set(x, y, z);
      if (instant) {
        fruit.object.position.copy(fruit.target);
        fruit.motion = null;
      } else {
        fruit.motion = { from: fruit.object.position.clone(), start: null };
      }
    }

    return function (round, tray, plates, options) {
      var xs = positions[round];
      if (options.reset) {
        cheer = null;
        bears.forEach(function (bear, i) {
          bear.visible = dishes[i].visible = i < xs.length;
          if (i >= xs.length) return;
          bear.position.set(xs[i], 0.025, -1.13);
          bear.scale.setScalar(round === 0 ? 1.09 : 0.93);
          dishes[i].position.set(xs[i], 0.046, 0.77);
        });
        fruits.forEach(function (fruit) {
          fruit.object.visible = false;
          fruit.motion = null;
        });
      }
      tray.forEach(function (id, i) {
        place(id, (i % 4 - 1.5) * 0.48, 0.29, 2.33 + Math.floor(i / 4) * 0.37, options.reset);
      });
      plates.forEach(function (plate, i) {
        plate.forEach(function (id, slot) {
          var spot = berrySlots[slot];
          place(id, xs[i] + spot[0], 0.19, spot[1], options.reset);
        });
      });
      if (options.celebrate) cheer = { start: null };
      resize();
    };
  };
}());
