// Estrutura comum das janelas e painéis flutuantes: mesma superfície, borda, canto,
// sombra neutra e entrada (fade + 4px) em todo o app.
export const WINDOW_CLASS = 'bg-surface/95 border border-glass-border backdrop-blur-sm rounded-xl shadow-2xl pointer-events-auto cursor-default animate-in fade-in slide-in-from-top-1 duration-150';

// Distâncias verticais: barras de 42px (32 de controle + 4 de respiro + borda) em
// top 16, 8px entre elas, e 16px de folga até as janelas e painéis.
export const WINDOW_TOP = 'top-[74px]';
export const PANEL_TOP = 'top-[124px]';
