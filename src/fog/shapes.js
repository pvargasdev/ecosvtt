// Geometria das áreas de névoa. Uma área tem sempre o retângulo que a contém
// (x, y, width, height); a forma livre guarda também `points`, relativos a (x, y).

// Remove pontos quase alinhados (Douglas-Peucker) para a forma livre ficar leve.
const simplify = (pts, tolerance) => {
    if (pts.length < 3) return pts;
    const [ax, ay] = pts[0];
    const [bx, by] = pts[pts.length - 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let maxDist = 0, index = 0;
    for (let i = 1; i < pts.length - 1; i++) {
        const [px, py] = pts[i];
        const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
        if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist <= tolerance) return [pts[0], pts[pts.length - 1]];
    const left = simplify(pts.slice(0, index + 1), tolerance);
    const right = simplify(pts.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
};

// Área de névoa a partir de um contorno desenhado em coordenadas do mundo.
export const fogAreaFromPoints = (points) => {
    const pts = simplify(points, 1.5);
    const xs = pts.map(p => p[0]);
    const ys = pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
    return {
        x, y, width, height,
        points: pts.map(([px, py]) => [Math.round((px - x) * 10) / 10, Math.round((py - y) * 10) / 10])
    };
};

// Ponto dentro do polígono (regra par-ímpar).
const insidePolygon = (px, py, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
};

// A área cobre totalmente o retângulo? (áreas reveladas não cobrem nada)
export const fogCoversRect = (f, rect) => {
    if (f.revealed) return false;
    const inBox = rect.x >= f.x && rect.y >= f.y && rect.x + rect.w <= f.x + f.width && rect.y + rect.h <= f.y + f.height;
    if (!inBox) return false;
    if (!(f.points?.length >= 3)) return true;
    const corners = [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h], [rect.x + rect.w / 2, rect.y + rect.h / 2]];
    return corners.every(([cx, cy]) => insidePolygon(cx - f.x, cy - f.y, f.points));
};
