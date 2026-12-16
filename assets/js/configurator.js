// 3D sign configurator.
// The object bar stays the single source of truth for what gets ordered: the
// controls here click its options, and the preview follows its `sufo:selection`
// event. What it adds to checkout is the customer's artwork, where it goes, and
// a picture of how it looked.

// SIGN 01 in centimetres. Change these if the product changes.
const SIGN = {
    boardWidth: 55,
    boardHeight: 78,
    boardThickness: 1.9,
    footprint: 48,       // front to back when open
    artworkWidth: 51,    // largest artwork area per side: 2 cm in from every edge
    artworkHeight: 74,
    hingeInset: 2,       // the piano hinge stops this far short of each side
    footDiameter: 1.4,   // two feet under each board
    footHeight: 0.4,
    footInset: 6,        // from the side of a board to the middle of a foot
};

const MIN_DPI = 100;     // a logo printed with fewer pixels per inch than this looks soft
const WHITE = 235;       // a pixel with red, green and blue all this high counts as white
const SOFT_EDGE = 180;   // from here up to white, pixels beside a removed background fade
const GRAIN_SIZE = 40;   // centimetres of board covered by one swatch photo
const KNUCKLE = 3.2;     // centimetres, one section of the piano hinge
const BARREL = 0.35;     // radius of the piano hinge's barrel
// the big preview draws the sign larger than just fitting, and raised so it grows upwards
const BIG_VIEW = { zoom: 1.15, lift: 0.02 }; // lift is a share of the frame's height
const SPECS_ANGLE = -0.65; // shows the width, the height and the depth at once
const FRONT_ANGLE = -0.35;
const BACK_ANGLE = Math.PI - 0.35;
const START_ANGLE = -0.6;
const PICTURE = { width: 800, height: 900, background: '#f7f6f4' }; // sent with the order
const KEEP_FOR = 24 * 60 * 60 * 1000; // how long a design is kept for someone who left to pay
const SCROLL_PER_TURN = 4800; // pixels of scrolling that turn the Buy bar's sign once around
const MINI_VIEW = { zoom: 1.25 }; // less air around the Buy bar's sign, which is tiny
// the header's model: no air or shadow around it, so it can be exactly as tall as the capitals
const HEADER_VIEW = { tight: true };

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not load ' + src));
        image.src = src;
    });
}

// The swatch photos are lit from one side. Flatten that gradient (keeping the
// fibre grain) so the texture can repeat across a board without visible patches.
function evenOutSwatch(image) {
    const size = 1024;
    const cells = 8;
    const cellSize = size / cells;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, size, size);
    const pixels = context.getImageData(0, 0, size, size);
    const data = pixels.data;

    const averages = new Float64Array(cells * cells * 3);
    for (let y = 0; y < size; y++) {
        const row = Math.floor(y / cellSize) * cells;
        for (let x = 0; x < size; x++) {
            const i = (y * size + x) * 4;
            const c = (row + Math.floor(x / cellSize)) * 3;
            for (let k = 0; k < 3; k++) averages[c + k] += data[i + k] / (cellSize * cellSize);
        }
    }

    const mean = [0, 0, 0];
    averages.forEach((value, i) => { mean[i % 3] += value / (cells * cells); });

    // position of a pixel between cell centres, as [lower cell, upper cell, blend]
    const between = Array.from({ length: size }, (_, v) => {
        const at = Math.min(cells - 1, Math.max(0, v / cellSize - 0.5));
        const low = Math.floor(at);
        return [low, Math.min(cells - 1, low + 1), at - low];
    });

    for (let y = 0; y < size; y++) {
        const [y0, y1, fy] = between[y];
        for (let x = 0; x < size; x++) {
            const [x0, x1, fx] = between[x];
            const i = (y * size + x) * 4;
            for (let k = 0; k < 3; k++) {
                const top = averages[(y0 * cells + x0) * 3 + k] * (1 - fx) + averages[(y0 * cells + x1) * 3 + k] * fx;
                const bottom = averages[(y1 * cells + x0) * 3 + k] * (1 - fx) + averages[(y1 * cells + x1) * 3 + k] * fx;
                data[i + k] += mean[k] - (top * (1 - fy) + bottom * fy);
            }
        }
    }

    context.putImageData(pixels, 0, 0);
    return { canvas, luminance: 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2] };
}

// evening out a swatch takes a moment, so the big and the small sign share it
const swatches = new Map();

function loadSwatch(url) {
    if (!swatches.has(url)) {
        const swatch = loadImage(url).then(evenOutSwatch);
        swatch.catch(() => swatches.delete(url)); // try again next time
        swatches.set(url, swatch);
    }
    return swatches.get(url);
}

// map textures by real size, so the grain matches on faces and edges
function useRealSizeUVs(geometry, offset) {
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
        let u = position.getX(i);
        let v = position.getY(i);
        if (Math.abs(normal.getX(i)) > 0.5) u = position.getZ(i);
        else if (Math.abs(normal.getY(i)) > 0.5) v = position.getZ(i);
        uv.setXY(i, u / GRAIN_SIZE + offset, v / GRAIN_SIZE + offset);
    }
}

function shadowCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    const away = 1000; // draw the shapes off-canvas so only their blurred shadow lands on it

    function soft(x, y, width, height, blur, opacity) {
        context.shadowColor = 'rgba(0, 0, 0, ' + opacity + ')';
        context.shadowBlur = blur;
        context.shadowOffsetX = away;
        context.fillRect(x - away, y, width, height);
    }

    soft(55, 55, 146, 146, 44, 0.16);
    soft(55, 55, 146, 5, 12, 0.35);   // where the two boards meet the floor
    soft(55, 196, 146, 5, 12, 0.35);
    return canvas;
}

// shown on the board while an artwork finish is selected but nothing is uploaded
function placeholderCanvas(label, onLightBoard) {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 600;
    const context = canvas.getContext('2d');
    context.strokeStyle = context.fillStyle = onLightBoard ? 'rgba(52, 52, 52, 0.6)' : 'rgba(247, 246, 244, 0.7)';
    context.lineWidth = 5;
    context.setLineDash([24, 18]);
    context.strokeRect(3, 3, 894, 594);
    context.font = '500 92px Denim, Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, 450, 300, 780);
    return canvas;
}

// width and height in cm of a logo at a given slider position; 1 fills the artwork area
function artworkSize(image, scale) {
    const aspect = image.width / image.height;
    const width = Math.min(SIGN.artworkWidth, SIGN.artworkHeight * aspect) * scale;
    return [width, width / aspect];
}

function createSignView(THREE, canvas, placeholderLabel, onMoveLogo, view = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    // the header's model is tiny: drawn twice as fine, so its edges stay clean
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * (view.tight ? 2 : 1));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(22, 1, 10, 2000);

    // intensities are set so a board facing the camera shows its swatch colour
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8d8a85, 2.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-50, 80, 80);
    scene.add(sun);

    const sign = new THREE.Group();
    scene.add(sign);

    const { boardWidth: width, boardHeight: length, boardThickness: thickness, footprint } = SIGN;
    const { hingeInset, footDiameter, footHeight, footInset } = SIGN;
    // the lean that puts the outer bottom edges exactly one footprint apart
    const lean = Math.asin((footprint / 2) / Math.hypot(length, thickness)) - Math.atan(thickness / length);
    // high enough that the sign stands on the inner rims of its feet
    const hingeY = (length + footHeight) * Math.cos(lean) - (thickness - footDiameter) / 2 * Math.sin(lean);
    const standingHeight = hingeY + thickness * Math.sin(lean);
    const hingeLength = width - 2 * hingeInset;

    const faceMaterial = new THREE.MeshLambertMaterial({ color: 0x777777 });
    const edgeMaterial = new THREE.MeshLambertMaterial({ color: 0x666666 });
    const steel = new THREE.MeshPhongMaterial({ color: 0xaeb2b6, specular: 0xffffff, shininess: 45 });
    const gunmetal = new THREE.MeshPhongMaterial({ color: 0x6c7177, specular: 0xc2c8cf, shininess: 45 });
    const rubber = new THREE.MeshLambertMaterial({ color: 0x232323 });
    const sole = new THREE.MeshLambertMaterial({ color: 0x4a4641 }); // the worn face of a foot

    const foot = new THREE.CylinderGeometry(footDiameter / 2, footDiameter / 2, footHeight, 24);
    const hingeLeaf = new THREE.BoxGeometry(hingeLength, 1.6, 0.1);

    const artMeshes = {};
    const boards = {};

    [['front', 1], ['back', -1]].forEach(([name, direction]) => {
        const board = new THREE.Group(); // pivots on the hinge
        board.position.y = hingeY;
        board.rotation.x = -direction * lean;

        const geometry = new THREE.BoxGeometry(width, length, thickness);
        useRealSizeUVs(geometry, direction > 0 ? 0 : 0.37);
        const panel = new THREE.Mesh(geometry, [edgeMaterial, edgeMaterial, edgeMaterial, edgeMaterial, faceMaterial, faceMaterial]);
        panel.position.set(0, -length / 2, direction * thickness / 2);
        panel.userData.outlined = true;
        board.add(panel);

        const art = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false })
        );
        art.position.set(0, -length / 2, direction * (thickness + 0.08));
        if (direction < 0) art.rotation.y = Math.PI;
        art.visible = false;
        board.add(art);
        artMeshes[name] = art;

        // this board's half of the hinge, screwed to its inner face
        const leaf = new THREE.Mesh(hingeLeaf, gunmetal);
        leaf.position.set(0, -0.8, -direction * 0.05);
        board.add(leaf);

        [-1, 1].forEach(side => {
            const mesh = new THREE.Mesh(foot, [rubber, rubber, sole]); // sides, top, underside
            mesh.position.set(side * (width / 2 - footInset), -length - footHeight / 2, direction * thickness / 2);
            mesh.userData.outlined = true;
            board.add(mesh);
        });

        sign.add(board);
        boards[name] = board;
    });

    // the piano hinge's barrel: short knuckles on one pin, lying where the boards meet
    const knuckles = Math.round(hingeLength / KNUCKLE);
    const section = hingeLength / knuckles;
    const knuckle = new THREE.CylinderGeometry(BARREL, BARREL, section - 0.15, 16).rotateZ(Math.PI / 2);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(BARREL * 0.6, BARREL * 0.6, hingeLength, 12), gunmetal);
    const barrelY = hingeY + BARREL / Math.cos(lean); // resting on both top edges
    pin.rotation.z = Math.PI / 2;
    pin.position.y = barrelY;
    sign.add(pin);
    for (let i = 0; i < knuckles; i++) {
        const mesh = new THREE.Mesh(knuckle, gunmetal);
        mesh.userData.barrel = true;
        mesh.position.set(section * (i + 0.5) - hingeLength / 2, barrelY, 0);
        sign.add(mesh);
    }

    // a chain near each side stops the boards opening further than the footprint
    const chainY = 30;
    const reach = (hingeY - chainY) * Math.tan(lean);
    const link = new THREE.TorusGeometry(0.45, 0.11, 6, 14);
    link.scale(1.4, 1, 1);
    link.rotateY(Math.PI / 2);
    [-(width / 2 - 6), width / 2 - 6].forEach(x => {
        const count = Math.round(reach * 2 / 0.85);
        for (let i = 0; i <= count; i++) {
            const along = i / count;
            const mesh = new THREE.Mesh(link, steel);
            mesh.position.set(x, chainY - Math.sin(along * Math.PI) * 2, reach * (2 * along - 1));
            mesh.rotation.z = i % 2 ? Math.PI / 2 : 0;
            sign.add(mesh);
        }
    });

    const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 1.75, footprint * 1.75),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas()), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    sign.add(shadow);

    // ---- the specs view shows the sign as a line drawing ----
    const outline = new THREE.LineBasicMaterial({ color: 0x343434 });
    const filled = new THREE.MeshBasicMaterial({ color: 0x6f6e6b }); // hinge and chain, too fine to outline
    // paints nothing, but still hides the lines behind it
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const parts = [];
    sign.traverse(part => {
        if (!part.isMesh || part === shadow || Object.values(artMeshes).includes(part)) return;
        parts.push({ part, solid: part.material, edges: null });
    });
    parts.filter(({ part }) => part.userData.outlined).forEach(item => {
        item.edges = new THREE.LineSegments(new THREE.EdgesGeometry(item.part.geometry, 30), outline);
        item.edges.raycast = () => {};
        item.edges.visible = false;
        item.part.add(item.edges);
    });

    function drawAsLines(on) {
        parts.forEach(({ part, solid, edges }) => {
            part.material = !on ? solid : edges ? unseen : filled;
            part.renderOrder = on && edges ? -1 : 0; // has to be there before the lines it hides
            if (edges) edges.visible = on;
        });
        shadow.visible = !on;
        Object.values(artMeshes).forEach(art => { art.material.visible = !on; });
    }

    // ---- measurement lines for the specs view ----
    // lighter than the sign's own lines, so the two don't compete
    const ink = new THREE.LineBasicMaterial({ color: 0x8c8b87, transparent: true, depthTest: false });
    const measures = [];
    const dimensions = new THREE.Group(); // flipped as the sign turns, to stay on the near side
    sign.add(dimensions);
    let specs = false;

    // a line with a tick across each end; its label sits halfway
    function measure(start, end, across, centimetres) {
        const points = [start, end];
        [start, end].forEach(point => points.push(point.clone().sub(across), point.clone().add(across)));
        const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), ink);
        line.raycast = () => {}; // never in the way of dragging a logo
        line.visible = false;
        dimensions.add(line);
        measures.push({ line, middle: start.clone().lerp(end, 0.5), text: centimetres + ' cm', label: null });
    }

    const gap = 4; // between the sign and a line, small enough that they fit in the frame
    const side = width / 2 + gap;
    const front = footprint / 2 + gap;
    const point = (x, y, z) => new THREE.Vector3(x, y, z);
    boards.front.updateMatrix();
    const onFace = y => point(-side, y, thickness).applyMatrix4(boards.front.matrix); // leans with the board
    measure(point(-width / 2, 0, front), point(width / 2, 0, front), point(0, 0, 1.2), width);
    measure(point(side, 0, -footprint / 2), point(side, 0, footprint / 2), point(1.2, 0, 0), footprint);
    measure(onFace(0), onFace(-length), point(1.2, 0, 0), length);

    function placeLabels() {
        if (!specs) return;
        measures.forEach(({ middle, label }) => {
            const at = dimensions.localToWorld(middle.clone()).project(camera);
            const x = (at.x + 1) / 2 * canvas.clientWidth;
            const y = (1 - at.y) / 2 * canvas.clientHeight;
            label.style.transform = 'translate(' + x + 'px, ' + y + 'px) translate(-50%, -50%)';
        });
    }

    function setSpecs(on) {
        specs = on;
        measures.forEach(item => {
            if (!item.label) {
                item.label = document.createElement('span');
                item.label.className = 'configurator__measure tag';
                item.label.textContent = item.text;
                canvas.parentElement.append(item.label);
            }
            item.label.hidden = !on;
            item.line.visible = on;
        });
        drawAsLines(on);
        render();
    }

    let queued = false;
    function render() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            const turned = sign.rotation.y;
            dimensions.scale.set(Math.sin(turned) > 0 ? -1 : 1, 1, Math.cos(turned) < 0 ? -1 : 1);
            if (view.tight) cutToSign();
            renderer.render(scene, camera);
            placeLabels();
        });
    }

    // sizes the drawing and points the camera for a frame of this many pixels
    function frame(frameWidth, frameHeight, { zoom = 1, lift = 0 } = {}) {
        renderer.setSize(frameWidth, frameHeight, false);
        camera.aspect = frameWidth / frameHeight;

        // far enough back that the sign fits at every angle of its turn
        const radius = Math.hypot(width / 2, footprint / 2);
        const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const fit = Math.max(standingHeight * 0.6 / slope, radius * 1.08 / (slope * camera.aspect)) + radius * 0.6;
        const distance = fit * 1.13 / zoom; // some air around it, and room for the note below
        camera.position.set(0, standingHeight / 2 + distance * 0.22, distance);
        camera.lookAt(0, standingHeight / 2, 0);
        camera.setViewOffset(frameWidth, frameHeight, 0, frameHeight * lift, frameWidth, frameHeight);
    }

    function resize() {
        const { clientWidth, clientHeight } = canvas;
        if (!clientWidth || !clientHeight) return;
        if (view.tight) {
            // the camera stays put, render() cuts its picture to the sign. Unrounded: a pixel matters here
            const box = canvas.getBoundingClientRect();
            renderer.setSize(box.width, box.height, false);
        } else {
            frame(clientWidth, clientHeight, view);
        }
        render();
    }

    // ---- a frame cut to the sign itself, for the model in the header ----
    const SHEET = 1000; // the whole picture it is cut from, in units of its own
    const upright = new THREE.Vector3(0, 1, 0);
    const spot = new THREE.Vector3();
    const corners = []; // of the boards, feet and barrel: what its outline is made of
    let shape = 0;      // the frame's width for its height, wide enough at every angle

    // where the sign falls in the whole picture when turned this far, -1 to 1 each way
    function extent(turn) {
        const box = new THREE.Box2();
        corners.forEach(corner => box.expandByPoint(spot.copy(corner).applyAxisAngle(upright, turn).project(camera)));
        return box;
    }

    // the top of the barrel and the lowest foot touch the frame's edges, however it is turned
    function cutToSign() {
        camera.clearViewOffset();
        const { min, max } = extent(sign.rotation.y);
        const tall = (max.y - min.y) / 2 * SHEET;
        camera.setViewOffset(SHEET, SHEET, (SHEET - tall * shape) / 2, (1 - max.y) / 2 * SHEET, tall * shape, tall);
    }

    if (view.tight) {
        shadow.visible = false;
        sign.updateMatrixWorld(true);
        sign.traverse(part => {
            if (!part.isMesh || !(part.userData.outlined || part.userData.barrel)) return;
            const { position } = part.geometry.attributes;
            for (let i = 0; i < position.count; i++) {
                corners.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld));
            }
        });
        frame(1, 1); // only to point the camera, resize() sizes the drawing
        camera.clearViewOffset();
        camera.updateMatrixWorld();
        for (let turn = 0; turn < Math.PI * 2; turn += Math.PI / 36) {
            const { min, max } = extent(turn);
            shape = Math.max(shape, 2 * Math.max(-min.x, max.x) / (max.y - min.y));
        }
        canvas.style.aspectRatio = shape;
    }

    // a still of the sign turned to this angle, as a JPEG data URL
    function picture(viewAngle) {
        const pixelRatio = renderer.getPixelRatio();
        renderer.setPixelRatio(1);
        frame(PICTURE.width, PICTURE.height);
        sign.rotation.y = viewAngle;
        scene.background = new THREE.Color(PICTURE.background);
        measures.forEach(({ line }) => { line.visible = false; }); // the order shows the sign only,
        drawAsLines(false);                                        // solid, whichever view is open
        renderer.render(scene, camera);
        const url = canvas.toDataURL('image/jpeg', 0.85); // read before the browser clears it

        // and back to what was on screen
        scene.background = null;
        measures.forEach(({ line }) => { line.visible = specs; });
        drawAsLines(specs);
        sign.rotation.y = angle;
        renderer.setPixelRatio(pixelRatio);
        resize();
        return url;
    }

    // ---- turning: around the vertical axis only, no tilt or zoom ----
    let angle = START_ANGLE;
    let tween = 0;

    function setAngle(value) {
        angle = value;
        sign.rotation.y = angle;
        render();
    }

    // turned this much further than where it was left, without forgetting that; 0 puts it back
    function spin(extra) {
        sign.rotation.y = angle + extra;
        render();
    }

    function turnTo(target) {
        cancelAnimationFrame(tween);
        const from = angle;
        const delta = Math.atan2(Math.sin(target - from), Math.cos(target - from)); // shortest way round
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setAngle(from + delta);
            return;
        }
        const start = performance.now();
        (function step(now) {
            const progress = Math.min(1, Math.max(0, (now - start) / 600));
            setAngle(from + delta * (1 - Math.pow(1 - progress, 3)));
            if (progress < 1) tween = requestAnimationFrame(step);
        })(start);
    }

    // ---- moving a logo: drag it around its board, anywhere else turns the sign ----
    const raycaster = new THREE.Raycaster();
    const movable = side => !specs && !artwork.blank && !!artwork[side]; // no logo in the line drawing

    function aim({ clientX, clientY }) {
        const box = canvas.getBoundingClientRect();
        raycaster.setFromCamera(new THREE.Vector2(
            (clientX - box.left) / box.width * 2 - 1,
            1 - (clientY - box.top) / box.height * 2
        ), camera);
    }

    // the side whose uploaded logo is under the pointer, if any
    function logoAt(pointer) {
        aim(pointer);
        const hit = raycaster.intersectObject(sign, true).find(found => found.object.visible);
        return Object.keys(artMeshes).find(side => hit?.object === artMeshes[side] && movable(side)) || null;
    }

    // where on its board the pointer is, in cm to the right and up as seen from that side
    function pointOnBoard(side, pointer) {
        const mesh = artMeshes[side];
        const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
        const face = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, mesh.getWorldPosition(new THREE.Vector3()));
        aim(pointer);
        const point = raycaster.ray.intersectPlane(face, new THREE.Vector3());
        if (!point) return null;
        const { x, y } = mesh.parent.worldToLocal(point);
        return { x: side === 'front' ? x : -x, y }; // the back is seen from the other way
    }

    let drag = null;
    canvas.addEventListener('pointerdown', event => {
        cancelAnimationFrame(tween);
        const side = logoAt(event);
        drag = side
            ? { side, from: pointOnBoard(side, event), offset: artwork.offset[side] }
            : { x: event.clientX };
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add('is-dragging');
        canvas.style.cursor = side ? 'move' : '';
    });
    canvas.addEventListener('pointermove', event => {
        if (!drag) {
            canvas.style.cursor = logoAt(event) ? 'move' : '';
        } else if (drag.side) {
            const point = pointOnBoard(drag.side, event);
            if (!point) return;
            const snap = value => Math.abs(value) < 1.5 ? 0 : value; // to the centre lines
            onMoveLogo(drag.side, {
                x: snap(drag.offset.x + point.x - drag.from.x),
                y: snap(drag.offset.y + point.y - drag.from.y),
            });
        } else {
            setAngle(angle + (event.clientX - drag.x) / canvas.clientWidth * Math.PI * 1.5);
            drag.x = event.clientX;
        }
    });
    ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, () => {
        drag = null;
        canvas.classList.remove('is-dragging');
    }));
    // a finger on the logo moves it; anywhere else, swiping up or down still scrolls the page
    canvas.addEventListener('touchstart', event => {
        if (logoAt(event.touches[0])) event.preventDefault();
    }, { passive: false });
    canvas.addEventListener('keydown', event => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[event.key];
        if (!step) return;
        const [x, y] = step;
        const facing = Math.cos(angle) >= 0 ? 'front' : 'back';
        // left and right turn the sign, unless Shift is held to move the logo
        if (x && !event.shiftKey) turnTo(angle + x * Math.PI / 8);
        else if (movable(facing)) onMoveLogo(facing, { x: artwork.offset[facing].x + x, y: artwork.offset[facing].y + y });
        else return;
        event.preventDefault();
    });
    setAngle(angle);

    // ---- material ----
    const textures = new Map();
    let colorRequest = 0;
    let lightBoard = false;
    let artwork = { blank: true, front: null, back: null, scale: {}, offset: {} };

    function loadMaterial(url) {
        if (!textures.has(url)) {
            textures.set(url, loadSwatch(url).then(swatch => {
                const texture = new THREE.CanvasTexture(swatch.canvas);
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
                texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
                return { texture, luminance: swatch.luminance };
            }));
        }
        return textures.get(url);
    }

    async function setColor({ texture: url, color }) {
        const request = ++colorRequest;
        let material = null;
        if (url) {
            try {
                material = await loadMaterial(url);
            } catch (error) {
                textures.delete(url);
                console.warn('sufo configurator:', error);
            }
        }
        if (request !== colorRequest) return; // a newer choice won

        const base = new THREE.Color(material ? '#ffffff' : color || '#888888');
        [faceMaterial, edgeMaterial].forEach(m => {
            m.map = material ? material.texture : null;
            m.color.copy(base);
            m.needsUpdate = true;
        });
        edgeMaterial.color.multiplyScalar(0.78);
        lightBoard = material ? material.luminance > 150 : base.getHSL({}).l > 0.6;
        drawArtwork();
    }

    // ---- artwork ----
    const placeholders = {};

    function drawArtwork() {
        const tone = lightBoard ? 'light' : 'dark';
        placeholders[tone] = placeholders[tone] || placeholderCanvas(placeholderLabel, lightBoard);

        Object.entries(artMeshes).forEach(([side, mesh]) => {
            const source = artwork.blank ? null : artwork[side] || placeholders[tone];
            mesh.visible = !!source;
            if (!source) return;

            if (mesh.userData.source !== source) {
                if (mesh.material.map) mesh.material.map.dispose();
                const texture = new THREE.CanvasTexture(source);
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
                mesh.material.map = texture;
                mesh.material.needsUpdate = true;
                mesh.userData.source = source;
            }

            const scale = artwork[side] ? artwork.scale[side] : 0.7;
            mesh.scale.set(...artworkSize(source, scale), 1);
            const offset = artwork[side] ? artwork.offset[side] : { x: 0, y: 0 };
            mesh.position.x = side === 'front' ? offset.x : -offset.x;
            mesh.position.y = -length / 2 + offset.y;
        });
        render();
    }

    return {
        resize,
        turnTo,
        spin,
        picture,
        setColor,
        setSpecs,
        setArtwork(next) {
            artwork = next;
            drawArtwork();
        },
    };
}

// cuts away the see-through space around a logo, so its size in cm is the logo itself
function trimTransparent(canvas) {
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let left = width, top = height, right = -1, bottom = -1;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] <= 8) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = y;
        }
    }
    if (right < 0) return canvas; // nothing visible, leave it as it is

    const trimmed = document.createElement('canvas');
    trimmed.width = right - left + 1;
    trimmed.height = bottom - top + 1;
    trimmed.getContext('2d').drawImage(canvas, -left, -top);
    return trimmed;
}

// true if everything that isn't white is shades of one colour
function isOneColour(data) {
    // calls back with how far from white each clearly coloured pixel is, and which way
    function eachInk(use) {
        for (let i = 0; i < data.length; i += 4) {
            const r = 255 - data[i], g = 255 - data[i + 1], b = 255 - data[i + 2];
            const strength = Math.sqrt(r * r + g * g + b * b);
            if (data[i + 3] > 128 && strength > 80) use(r, g, b, strength);
        }
    }

    const sum = [0, 0, 0];
    eachInk((r, g, b) => { sum[0] += r; sum[1] += g; sum[2] += b; });
    const length = Math.hypot(...sum) || 1;

    let inks = 0;
    let others = 0;
    eachInk((r, g, b, strength) => {
        inks++;
        if ((r * sum[0] + g * sum[1] + b * sum[2]) / (strength * length) < 0.97) others++;
    });
    return others < inks * 0.03;
}

// A logo saved without see-through parts (any JPG) comes on a white box, which cut
// vinyl wouldn't have. Returns the logo without it, or null if there is no such box.
// In a one-colour logo the white inside letters goes too; with more colours, white
// inside the design is probably meant to be there, so only the outside goes.
function removeWhiteBackground(source) {
    const { width, height } = source;
    const count = width * height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    const data = pixels.data;

    const lightness = i => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    const isWhite = i => data[i * 4 + 3] > 250 && lightness(i) >= WHITE;

    // there is a white box if nearly all of the outside edge is white
    const edge = [];
    for (let x = 0; x < width; x++) edge.push(x, count - width + x);
    for (let y = 1; y < height - 1; y++) edge.push(y * width, y * width + width - 1);
    if (edge.filter(isWhite).length < edge.length * 0.8) return null;

    const gone = new Uint8Array(count);
    if (isOneColour(data)) {
        for (let i = 0; i < count; i++) gone[i] = isWhite(i) ? 1 : 0;
    } else {
        // spread inwards from the edge, stopping at the design
        const queue = [];
        const take = i => {
            if (gone[i] || !isWhite(i)) return;
            gone[i] = 1;
            queue.push(i);
        };
        edge.forEach(take);
        while (queue.length) {
            const i = queue.pop();
            if (i % width > 0) take(i - 1);
            if (i % width < width - 1) take(i + 1);
            if (i >= width) take(i - width);
            if (i < count - width) take(i + width);
        }
    }

    let left = 0;
    for (let i = 0; i < count; i++) {
        if (gone[i]) {
            data[i * 4 + 3] = 0;
            continue;
        }
        left++;
        // pale pixels next to what was removed would leave a white rim
        const light = lightness(i);
        if (light > SOFT_EDGE && (gone[i - 1] || gone[i + 1] || gone[i - width] || gone[i + width])) {
            data[i * 4 + 3] *= Math.max(0, WHITE - light) / (WHITE - SOFT_EDGE);
        }
    }
    if (left < count / 1000) return null; // the logo itself is white: leave it be

    context.putImageData(pixels, 0, 0);
    return canvas;
}

// draws an uploaded PNG, JPG or SVG onto a canvas the preview can use
async function readArtwork(file) {
    let blob = file;

    if (/\.svg$/i.test(file.name)) {
        const document_ = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
        const svg = document_.documentElement;
        if (svg.nodeName !== 'svg') throw new Error('Not an SVG file');

        // an SVG with only a viewBox has no pixel size of its own, so give it one
        const box = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
        const [width, height] = box.length === 4 && box[2] > 0 && box[3] > 0
            ? [box[2], box[3]]
            : [parseFloat(svg.getAttribute('width')) || 300, parseFloat(svg.getAttribute('height')) || 150];
        if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
        const scale = 2048 / Math.max(width, height);
        svg.setAttribute('width', width * scale);
        svg.setAttribute('height', height * scale);
        blob = new Blob([new XMLSerializer().serializeToString(document_)], { type: 'image/svg+xml' });
    }

    const url = URL.createObjectURL(blob);
    try {
        const image = await loadImage(url);
        const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const artwork = trimTransparent(canvas);
        // the logo's width in pixels in the file itself; an SVG is sharp at any size
        const sourceWidth = part => /\.svg$/i.test(file.name) ? Infinity : part.width / scale;
        artwork.sourceWidth = sourceWidth(artwork);

        const cutOut = removeWhiteBackground(artwork);
        if (cutOut) {
            artwork.cutOut = trimTransparent(cutOut);
            artwork.cutOut.sourceWidth = sourceWidth(artwork.cutOut);
        }
        return artwork;
    } finally {
        URL.revokeObjectURL(url);
    }
}

// Designs are kept in the customer's own browser while they are at checkout, so
// cancelling the payment doesn't lose them. IndexedDB, because it can hold the
// logo files themselves.
function openDesigns() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('sufo-configurator', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('designs');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// does one thing to the kept designs, and resolves with what it returned
async function withDesigns(database, mode, action) {
    const transaction = (await database).transaction('designs', mode);
    return new Promise((resolve, reject) => {
        const request = action(transaction.objectStore('designs'));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
}

function initConfigurator(root) {
    const bar = document.querySelector('.object-bar');
    if (!bar) return;

    const config = JSON.parse(root.dataset.config);
    const canvas = root.querySelector('.configurator__canvas');
    const errorMessage = root.querySelector('.configurator__error');
    const sidesGroup = root.querySelector('[data-config-group="sides"]');
    const logoGroup = root.querySelector('.configurator__group--logo');
    const uploads = {
        front: root.querySelector('[data-upload="front"]'),
        back: root.querySelector('[data-upload="back"]'),
    };
    const images = { front: null, back: null };   // what goes on the sign
    const uploaded = { front: null, back: null }; // the logo as its file has it
    // cm each logo sits right of and above the middle of its board
    const offsets = { front: { x: 0, y: 0 }, back: { x: 0, y: 0 } };
    const moveHint = root.querySelector('[data-move-hint]');
    const viewButtons = root.querySelectorAll('[data-view]');
    const showingSpecs = () => root.querySelector('[data-view="specs"]').getAttribute('aria-pressed') === 'true';
    let view = null;
    const small = []; // the little signs in the Buy bar and the header, kept looking the same

    const barGroup = field => bar.querySelector('.object-bar__customise-group[data-field-key="' + field + '"]');
    const chosen = field => barGroup(field)?.querySelector('.choice-list__option[aria-pressed="true"]');
    const chosenIndex = field => Number(chosen(field)?.dataset.index || 0);
    const isBlank = () => !!chosen('finishes')?.hasAttribute('data-hide-sides');
    const slider = side => uploads[side].querySelector('input[type="range"]');
    const whiteSwitch = side => uploads[side].querySelector('[data-white] input');
    // the Buy bar shows the Buy button from the first choice on, and Edit steps back
    function markConfigured() {
        bar.classList.add('is-configured');
        bar.querySelector('.object-bar__edit').classList.remove('btn--highlight');
    }

    // without its white box, unless it has none or they want it kept
    function pickImage(side) {
        const image = uploaded[side];
        images[side] = image?.cutOut && whiteSwitch(side).checked ? image.cutOut : image;
    }

    // the switch only shows for a logo that came on a white box
    function showBackground(side, blank) {
        const hasWhite = !!uploaded[side]?.cutOut;
        const choice = whiteSwitch(side).checked ? 'removed' : 'kept';
        uploads[side].querySelector('[data-white]').hidden = !hasWhite;
        whiteSwitch(side).disabled = blank;
        uploads[side].querySelector('[data-background-value]').value = hasWhite && !blank ? choice : '';
    }

    function sync() {
        const blank = isBlank();
        const separate = !blank && chosenIndex('sides') > 0;

        root.querySelectorAll('[data-config-field]').forEach(button => {
            const active = Number(button.dataset.configIndex) === chosenIndex(button.dataset.configField);
            button.setAttribute('aria-pressed', String(active));
        });
        // sides and a logo are only asked about with a finish that takes artwork
        if (sidesGroup) sidesGroup.hidden = blank;
        logoGroup.hidden = blank;
        uploads.back.hidden = !separate;
        const frontName = uploads.front.querySelector('.configurator__drop-side');
        frontName.textContent = separate ? frontName.dataset.separate : frontName.dataset.shared;
        Object.keys(uploads).forEach(side => {
            showSize(side, blank ? null : images[side]);
            showBackground(side, blank);
        });
        moveHint.hidden = blank || !(images.front || (separate && images.back));

        const color = config.colors[chosenIndex('colors')] || {};
        view?.setColor(color);
        small.forEach(copy => copy.setColor(color));
        placeArtwork();
    }

    // a logo can sit anywhere inside the artwork area
    function withinArea(side, offset) {
        const [width, height] = artworkSize(images[side], slider(side).value / 100);
        const clamp = (value, room) => Math.min(Math.max(0, room), Math.max(-Math.max(0, room), value));
        return {
            x: clamp(offset.x, (SIGN.artworkWidth - width) / 2),
            y: clamp(offset.y, (SIGN.artworkHeight - height) / 2),
        };
    }

    function moveLogo(side, offset) {
        const from = uploads.back.hidden ? 'front' : side; // one artwork covers both sides
        offsets[from] = withinArea(from, offset);
        placeArtwork();
    }

    // where and how big each logo is: for the preview, and sent along with the order
    function placeArtwork() {
        const blank = isBlank();
        // with one artwork for both sides, the back copies the front
        const backFrom = uploads.back.hidden ? 'front' : 'back';
        const scale = {};
        const offset = {};
        [['front', 'front'], ['back', backFrom]].forEach(([side, from]) => {
            scale[side] = slider(from).value / 100;
            offset[side] = images[from] ? withinArea(from, offsets[from]) : { x: 0, y: 0 };
        });

        // for the order: cm from the top and left edges of the board to the logo
        Object.keys(uploads).forEach(side => {
            let top = '';
            let left = '';
            if (!blank && images[side]) {
                const [width, height] = artworkSize(images[side], slider(side).value / 100);
                const at = withinArea(side, offsets[side]);
                top = Math.round((SIGN.boardHeight - height) / 2 - at.y);
                left = Math.round((SIGN.boardWidth - width) / 2 + at.x);
            }
            uploads[side].querySelector('[data-top-value]').value = top;
            uploads[side].querySelector('[data-left-value]').value = left;
        });

        const art = { blank, front: images.front, back: images[backFrom], scale, offset };
        view?.setArtwork(art);
        small.forEach(copy => copy.setArtwork(art));
    }

    function turnTo(angle) {
        view?.turnTo(angle);
        small.forEach(copy => copy.turnTo(angle));
    }

    // the printed size, next to the slider and sent along with the order
    function showSize(side, image) {
        const input = slider(side);
        const label = uploads[side].querySelector('[data-size-label]');
        const cm = image && artworkSize(image, input.value / 100).map(value => Math.max(1, Math.round(value)));
        const text = cm ? cm[0] + ' × ' + cm[1] + ' cm' : label.dataset.empty;

        input.disabled = !cm;
        input.setAttribute('aria-valuetext', text);
        label.textContent = text;
        uploads[side].querySelector('[data-size-value]').value = cm ? cm.join('x') : '';
        showSharpness(side, cm ? image : null, cm ? cm[0] : 0);
    }

    // swaps the file type hint for a warning when the logo would print blurry
    function showSharpness(side, image, width) {
        const hint = uploads[side].querySelector('.configurator__drop-hint');
        // the widest this file can print and still look sharp, in cm
        const sharpUpTo = image ? Math.floor(image.sourceWidth / MIN_DPI * 2.54) : Infinity;
        const blurry = width > sharpUpTo;
        let text = hint.dataset.default;
        if (blurry) {
            // only suggest shrinking it if the slider can go low enough to help
            const smallest = Math.round(artworkSize(image, slider(side).min / 100)[0]);
            text = smallest <= sharpUpTo ? config.text.blurry : config.text.tooSmall;
        }

        uploads[side].classList.toggle('is-blurry', blurry);
        if (hint.textContent !== text) hint.textContent = text; // announced only when it changes
    }

    function showFile(side, name) {
        const label = uploads[side].querySelector('[data-file-name]');
        label.textContent = name || label.dataset.empty;
        label.title = name; // long names are cut off in the card
        uploads[side].querySelector('[data-remove]').hidden = !name;
    }

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.hidden = !message;
    }

    async function useFile(side, input) {
        const file = input.files[0];
        let image = null;
        let problem = '';

        if (file && !/\.(png|jpe?g|svg)$/i.test(file.name)) {
            problem = config.text.errorType;
        } else if (file && file.size > config.maxBytes) {
            problem = config.text.errorSize;
        } else if (file) {
            try {
                image = await readArtwork(file);
            } catch (error) {
                problem = config.text.errorRead;
            }
        }

        if (problem) input.value = ''; // never send a file the preview rejected
        uploaded[side] = image;
        whiteSwitch(side).checked = true; // each new file starts without its white box
        pickImage(side);
        if (!image) offsets[side] = { x: 0, y: 0 };
        showFile(side, image ? file.name : '');
        showError(problem);

        if (image) markConfigured();
        // a logo needs a finish that carries artwork
        if (image && isBlank()) {
            barGroup('finishes')?.querySelector('.choice-list__option:not([data-hide-sides])')?.click();
        }
        sync();
        if (image) turnTo(side === 'back' && !uploads.back.hidden ? BACK_ANGLE : FRONT_ANGLE);
    }

    // a picture of each side as the customer left it, taken as they head to checkout
    function takePictures() {
        Object.entries(uploads).forEach(([side, upload]) => {
            const field = upload.querySelector('[data-preview-value]');
            field.value = '';
            if (!view || isBlank() || upload.hidden || !images[side]) return;
            try {
                field.value = view.picture(side === 'back' ? BACK_ANGLE : FRONT_ANGLE);
            } catch (error) {
                console.warn('sufo configurator:', error); // never stands in the way of an order
            }
        });
    }

    const form = document.getElementById('sufo-checkout-form');
    const product = form?.elements.post_id.value;
    // some private windows refuse storage; the order must work all the same
    const database = openDesigns();
    database.catch(() => {});

    // everything they chose, kept as they head to checkout
    function keepDesign() {
        const design = { savedAt: Date.now(), options: {}, logos: {} };
        bar.querySelectorAll('.object-bar__customise-group').forEach(group => {
            design.options[group.dataset.fieldKey] = chosenIndex(group.dataset.fieldKey);
        });
        Object.entries(uploads).forEach(([side, upload]) => {
            const file = upload.querySelector('input[type="file"]').files[0];
            if (!images[side] || !file) return;
            design.logos[side] = { file, size: slider(side).value, offset: offsets[side], keepWhite: !whiteSwitch(side).checked };
        });
        withDesigns(database, 'readwrite', store => store.put(design, product))
            .catch(error => console.warn('sufo configurator:', error));
    }

    // puts it all back for someone who returns without having paid
    async function restoreDesign() {
        const design = await withDesigns(database, 'readonly', store => store.get(product));
        if (!design || Date.now() - design.savedAt > KEEP_FOR) return;

        for (const [side, logo] of Object.entries(design.logos)) {
            const input = uploads[side].querySelector('input[type="file"]');
            const transfer = new DataTransfer();
            transfer.items.add(logo.file);
            input.files = transfer.files;
            slider(side).value = logo.size;
            offsets[side] = logo.offset;
            await useFile(side, input);
            whiteSwitch(side).checked = !logo.keepWhite;
            pickImage(side);
        }
        // after the logos, because adding one changes a blank finish by itself
        Object.entries(design.options).forEach(([field, index]) => {
            barGroup(field)?.querySelector('.choice-list__option[data-index="' + index + '"]')?.click();
        });
        markConfigured();
        // they can buy again without scrolling here, and the order still needs its picture
        if (Object.keys(design.logos).length) loadView();
    }

    form?.addEventListener('submit', () => {
        takePictures();
        keepDesign();
    });

    root.addEventListener('click', event => {
        const option = event.target.closest('[data-config-field]');
        if (!option) return;
        markConfigured();
        barGroup(option.dataset.configField)
            ?.querySelector('.choice-list__option[data-index="' + option.dataset.configIndex + '"]')
            ?.click();
    });

    Object.entries(uploads).forEach(([side, upload]) => {
        const input = upload.querySelector('input[type="file"]');
        const drop = upload.querySelector('.configurator__drop');
        const field = drop.parentElement; // takes in the × too, so a file dropped on it still lands

        input.addEventListener('change', () => useFile(side, input));
        slider(side).addEventListener('input', sync);
        whiteSwitch(side).addEventListener('change', () => {
            pickImage(side);
            sync();
        });
        // bring the side being resized into view
        ['pointerdown', 'focus'].forEach(type => slider(side).addEventListener(type, () => {
            if (!uploads.back.hidden) turnTo(side === 'back' ? BACK_ANGLE : FRONT_ANGLE);
        }));
        upload.querySelector('[data-remove]').addEventListener('click', () => {
            input.value = '';
            useFile(side, input);
        });

        ['dragenter', 'dragover'].forEach(type => field.addEventListener(type, event => {
            event.preventDefault();
            drop.classList.add('is-over');
        }));
        field.addEventListener('dragleave', () => drop.classList.remove('is-over'));
        field.addEventListener('drop', event => {
            event.preventDefault();
            drop.classList.remove('is-over');
            if (!event.dataTransfer.files.length) return;
            const transfer = new DataTransfer();
            transfer.items.add(event.dataTransfer.files[0]);
            input.files = transfer.files;
            useFile(side, input);
        });
    });

    // the controls and the specs share a spot: one fades out, then the other fades in
    let fadingOut = null;
    function swapPanel(specs) {
        fadingOut?.cancel(); // switched again before it had gone
        if (specs === root.classList.contains('is-specs')) return;
        const controls = root.querySelector('.configurator__controls');
        const list = root.querySelector('.configurator__specs');
        const fade = (specs ? controls : list).animate({ opacity: 0 }, { duration: 150, fill: 'forwards' });
        fade.onfinish = () => {
            root.classList.toggle('is-specs', specs);
            fade.cancel(); // it is hidden now, so it can have its opacity back
            (specs ? list : controls).animate({ opacity: [0, 1] }, 250);
        };
        fadingOut = fade;
    }

    viewButtons.forEach(button => button.addEventListener('click', () => {
        const specs = button.dataset.view === 'specs';
        viewButtons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
        swapPanel(specs);
        view?.setSpecs(specs);
        if (specs) turnTo(SPECS_ANGLE);
    }));

    document.addEventListener('sufo:selection', sync);
    sync();

    // three.js is fetched once the page itself has loaded, so it never holds that up,
    // or sooner for someone who gets near this section first
    const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) loadView();
    }, { rootMargin: '600px' });
    observer.observe(root);

    let viewRequested = false;
    async function loadView() {
        if (viewRequested) return;
        viewRequested = true;
        observer.disconnect();
        let three;
        try {
            three = await import('./vendor/three.module.min.js');
            view = createSignView(three, canvas, config.text.placeholder, moveLogo, BIG_VIEW);
            new ResizeObserver(view.resize).observe(canvas);
            root.classList.add('is-ready');
            sync();
            if (showingSpecs()) view.setSpecs(true); // picked while the 3D was still loading
        } catch (error) {
            console.error('sufo configurator:', error);
            root.classList.add('is-unsupported');
            return;
        }
        try {
            followAlong(three);
        } catch (error) {
            console.warn('sufo configurator:', error); // the big preview works without it
        }
    }
    if (document.readyState === 'complete') loadView();
    else window.addEventListener('load', loadView);

    // Small copies of the sign, in the Buy bar and before its name in the header, which turn as the page moves.
    function followAlong(THREE) {
        const stage = canvas.parentElement;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)');
        const thumbnail = document.createElement('canvas');
        bar.querySelector('.object-bar__sign').append(thumbnail);

        [[thumbnail, MINI_VIEW], [document.querySelector('.header-logo__sign'), HEADER_VIEW]].forEach(([target, options]) => {
            if (!target) return;
            const copy = createSignView(THREE, target, config.text.placeholder, moveLogo, options);
            new ResizeObserver(copy.resize).observe(target);
            target.hidden = false; // the header's waits for its drawing
            small.push(copy);
        });
        bar.classList.add('has-sign');
        sync(); // dress them like the big one

        function follow() {
            if (still.matches) return;
            // faces front while the big sign is at the top of the screen
            const turn = -stage.getBoundingClientRect().top / SCROLL_PER_TURN * Math.PI * 2;
            small.forEach(copy => copy.spin(turn));
        }

        window.addEventListener('scroll', follow, { passive: true });
        window.addEventListener('resize', follow);
        follow();
    }

    // after paying the design is done with; coming back any other way from
    // checkout (its back link, or the browser's) brings it back
    const checkout = new URLSearchParams(location.search).get('checkout');
    if (checkout === 'success') {
        withDesigns(database, 'readwrite', store => store.delete(product)).catch(() => {});
    } else if (checkout === 'cancelled' || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
        restoreDesign().catch(error => console.warn('sufo configurator:', error));
    }
}

const configurator = document.querySelector('[data-configurator]');
if (configurator) initConfigurator(configurator);
