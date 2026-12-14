// Faz os dados 3D pararem legíveis: número em pé para quem olha a tela, deitados na mesa e
// sem um dado em cima do outro.
//
// A biblioteca simula o lançamento inteiro antes de animá-lo, então já se sabe onde e como
// cada dado vai parar. Com isso dá para calcular a pose final desejada e misturá-la ao
// movimento enquanto o dado ainda rola: ele já para no lugar certo, sem correção visível
// no final. A física e o valor sorteado não mudam, só o que é desenhado.

const GAP = 10;          // espaço entre dados vizinhos (unidades da cena)
const SPREAD_STEPS = 80; // passos para afastar dados sobrepostos
const WALL = 0.93;       // posição das paredes em relação à mesa (igual à biblioteca)

// Inclinação (graus) com que a biblioteca escreve o número na textura de cada dado.
const textTilt = (shape, label) => {
    if (shape === 'd8') return label % 2 ? -127.5 : -7.5;
    return { d10: -6, d12: 5, d20: -7.5 }[shape] || 0;
};

const vertex = (die, attribute, index) => {
    const a = die.geometry.getAttribute(attribute);
    const i = index * a.itemSize;
    return Array.from(a.array.slice(i, i + a.itemSize));
};

const turned = (die, [x, y, z], pose) => die.position.clone().set(x, y, z).applyQuaternion(pose);

// Face numerada mais voltada para `side` (1 = câmera, -1 = mesa), com o dado na pose dada.
const numberedFace = (die, pose, side) => {
    let best = null;
    for (const group of die.geometry.groups) {
        if (group.materialIndex === 0) continue; // quina chanfrada, sem número
        const normal = turned(die, vertex(die, 'normal', group.start), pose);
        if (!best || normal.z * side > best.normal.z * side) best = { group, normal };
    }
    return best;
};

// Ângulo (rad) no eixo vertical que deixa o número em pé na tela.
const uprightAngle = (die, pose) => {
    const { group, normal } = numberedFace(die, pose, 1);
    // d4: nenhuma face fica para cima; vira uma das laterais para a base da tela.
    if (die.shape === 'd4') return -Math.PI / 2 - Math.atan2(normal.y, normal.x);

    // Direção "para cima" do texto, levada da textura para o espaço pelos UVs do triângulo.
    const [p0, p1, p2] = [0, 1, 2].map(k => vertex(die, 'position', group.start + k));
    const [t0, t1, t2] = [0, 1, 2].map(k => vertex(die, 'uv', group.start + k));
    const tilt = textTilt(die.shape, group.materialIndex) * Math.PI / 180;
    const [a, b] = [Math.sin(tilt), Math.cos(tilt)];
    const [u1, v1, u2, v2] = [t1[0] - t0[0], t1[1] - t0[1], t2[0] - t0[0], t2[1] - t0[1]];
    const det = u1 * v2 - u2 * v1;
    if (!det) return 0;
    const s = (a * v2 - b * u2) / det;
    const r = (b * u1 - a * v1) / det;
    const up = turned(die, p0.map((c, k) => s * (p1[k] - c) + r * (p2[k] - c)), pose);
    return Math.atan2(up.x, up.y);
};

// Afasta os dados que terminariam sobrepostos, sem sair da mesa.
const spread = (spots, halfW, halfH) => {
    for (let step = 0; step < SPREAD_STEPS; step++) {
        let moved = false;
        for (let i = 0; i < spots.length; i++) {
            for (let j = i + 1; j < spots.length; j++) {
                const a = spots[i], b = spots[j];
                let dx = b.x - a.x, dy = b.y - a.y;
                let dist = Math.hypot(dx, dy);
                const min = a.r + b.r + GAP;
                if (dist >= min) continue;
                if (dist < 0.01) { dx = 1; dy = 0; dist = 1; }
                const push = (min - dist) / 2 + 0.5;
                a.x -= dx / dist * push; a.y -= dy / dist * push;
                b.x += dx / dist * push; b.y += dy / dist * push;
                moved = true;
            }
        }
        spots.forEach((s) => {
            s.x = Math.max(s.r - halfW, Math.min(halfW - s.r, s.x));
            s.y = Math.max(s.r - halfH, Math.min(halfH - s.r, s.y));
        });
        if (!moved) return;
    }
};

// Calcula, para todos os dados, a diferença entre onde a física para e a pose legível.
const planPoses = (box) => {
    const spots = box.diceList.map((die) => {
        const { quaternion: rest, position } = die.userData.rest;
        const zAxis = die.position.clone().set(0, 0, die.shape === 'd4' ? -1 : 1);
        // Deita a face do resultado (no d4, a base) exatamente no plano da mesa.
        const flatten = rest.clone().setFromUnitVectors(numberedFace(die, rest, zAxis.z).normal.normalize(), zAxis);
        const half = uprightAngle(die, flatten.clone().multiply(rest)) / 2;
        const turn = rest.clone().set(0, 0, Math.sin(half), Math.cos(half));
        const pose = turn.clone().multiply(flatten).multiply(rest);

        let r = 0, bottom = 0;
        const count = die.geometry.getAttribute('position').count;
        for (let k = 0; k < count; k++) {
            const v = turned(die, vertex(die, 'position', k), pose);
            r = Math.max(r, Math.hypot(v.x, v.y));
            bottom = Math.min(bottom, v.z);
        }
        return { die, position, flatten, turn, r, z: -bottom, x: position.x, y: position.y };
    });
    spread(spots, box.display.containerWidth * WALL, box.display.containerHeight * WALL);
    spots.forEach(({ die, position, flatten, turn, x, y, z }) => {
        die.userData.plan = {
            flatten, turn,
            offset: position.clone().set(x - position.x, y - position.y, z - position.z),
            restStep: die.userData.rest.step
        };
        die.userData.rest = null;
    });
};

// Desenha o dado entre a física e a pose planejada; a mistura termina quando ele para.
const applyPlan = (box, die) => {
    const { flatten, turn, offset, restStep } = die.userData.plan;
    const from = restStep * 0.25;
    const t = box.animstate === 'throw' ? Math.max(0, Math.min(1, (box.steps - from) / Math.max(1, restStep - from))) : 1;
    const k = t * t * (3 - 2 * t);
    die.position.copy(die.body.position).addScaledVector(offset, k);
    die.quaternion.copy(die.body.quaternion)
        .premultiply(flatten.clone().set(0, 0, 0, 1).slerp(flatten, k))
        .premultiply(turn);
};

// Liga o alinhamento na caixa de dados. Chamar uma vez, depois de initialize().
export const keepDiceReadable = (box) => {
    const { simulateThrow, animateThrow, throwFinished } = box;

    box.simulateThrow = function (...args) {
        const lastMove = new Map(); // último passo em que cada dado ainda se mexia
        this.throwFinished = function (...a) {
            this.diceList.forEach((die) => {
                if (die.body.velocity.length() > 30 || die.body.angularVelocity.length() > 0.3) lastMove.set(die, this.iteration);
            });
            return throwFinished.apply(this, a);
        };
        try { simulateThrow.apply(this, args); } finally { this.throwFinished = throwFinished; }
        this.diceList.forEach((die) => {
            die.userData.plan = null;
            die.userData.rest = {
                quaternion: die.quaternion.clone().copy(die.body.quaternion),
                position: die.position.clone().copy(die.body.position),
                step: lastMove.get(die) || this.iteration
            };
        });
    };

    // A pose é calculada no primeiro quadro, depois que os valores sorteados foram
    // aplicados às faces (isso pode mudar a direção do texto no d8).
    box.animateThrow = function (...args) {
        if (this.diceList.some(die => die.userData.rest)) planPoses(this);
        animateThrow.apply(this, args);
    };

    const render = box.renderer.render.bind(box.renderer);
    box.renderer.render = (scene, camera) => {
        box.diceList.forEach((die) => { if (die.userData.plan && die.body) applyPlan(box, die); });
        render(scene, camera);
    };
};

// Solta os dados do alinhamento (para a animação de saída poder girá-los).
export const releaseDice = (box) => box.diceList.forEach((die) => { die.userData.plan = null; });

// Valor a mostrar sobre cada d4, com a posição em px a partir do centro da tela.
export const d4Marks = (box) => {
    const { clientWidth: w, clientHeight: h } = box.renderer.domElement;
    const toPx = (point) => { point.project(box.camera); return { x: point.x * w / 2, y: -point.y * h / 2 }; };
    return box.diceList.flatMap((die, i) => {
        if (die.shape !== 'd4') return [];
        const radius = die.geometry.boundingSphere.radius;
        const center = toPx(die.position.clone());
        const edge = toPx(die.position.clone().setX(die.position.x + radius));
        return [{ index: i, value: box.notationVectors.result[i], x: center.x, y: center.y, size: Math.round(edge.x - center.x) }];
    });
};
