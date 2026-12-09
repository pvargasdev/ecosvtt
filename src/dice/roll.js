// Rolagem de dados compartilhada: quem rola sorteia os valores e envia a mesma rolagem
// para todas as telas; cada tela anima a própria física, forçada a parar nesses valores.

export const DIE_TYPES = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

const randomInt = (sides) => {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / sides) * sides; // sem viés de módulo
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return (buf[0] % sides) + 1;
};

// pool: lista de tipos (ex.: ['d20', 'd20', 'd6']).
export const createRoll = (pool, modifier = 0, by = null) => {
    const dice = pool.map(type => ({ type, value: randomInt(parseInt(type.slice(1), 10)) }));
    const sum = dice.reduce((a, d) => a + d.value, 0);
    return { id: crypto.randomUUID(), dice, modifier, total: sum + modifier, by, at: Date.now() };
};

// Notação com resultado forçado para a biblioteca de dados 3D: "2d20+1d6@15,7,3".
// Os dados são agrupados por tipo; os valores seguem a mesma ordem dos grupos.
export const toForcedNotation = (roll) => {
    const order = [];
    const groups = {};
    roll.dice.forEach(d => {
        if (!groups[d.type]) { groups[d.type] = []; order.push(d.type); }
        groups[d.type].push(d.value);
    });
    const notation = order.map(type => `${groups[type].length}${type}`).join('+');
    const values = order.flatMap(type => groups[type]);
    return `${notation}@${values.join(',')}`;
};

// Texto curto da rolagem para o histórico (ex.: "2d20 + 1d6 + 3").
export const describeRoll = (roll) => {
    const counts = {};
    roll.dice.forEach(d => { counts[d.type] = (counts[d.type] || 0) + 1; });
    const parts = Object.entries(counts).map(([type, n]) => `${n}${type}`);
    if (roll.modifier) parts.push(`${Math.abs(roll.modifier)}`);
    return parts.reduce((acc, p, i) => (i === 0 ? p : `${acc} ${i === parts.length - 1 && roll.modifier < 0 ? '−' : '+'} ${p}`), '');
};
