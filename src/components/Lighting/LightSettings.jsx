import React from 'react';
import { useTranslation } from '../../i18n';
import { LIGHT_COLORS, getFlicker } from '../../lighting/model';
import { Slider, Toggle, Swatches, FieldLabel, Knob } from '../ui/controls';
import { MODE_ACCENTS } from '../VTT/Toolbar/theme';

const ACCENT = MODE_ACCENTS.lighting;
const FLICKER_EXTRA_COLORS = [{ hex: '#000000', key: 'off' }];

const ColorField = ({ label, value, onChange, extra = [] }) => {
    const t = useTranslation();
    const colors = [...extra, ...LIGHT_COLORS].map(c => ({ hex: c.hex, label: t(`lighting.colors.${c.key}`) }));
    return (
        <div>
            <FieldLabel>{label}</FieldLabel>
            <Swatches colors={colors} value={value} onChange={onChange} customTitle={t('lighting.customColor')} />
        </div>
    );
};

const FlickerSettings = ({ light, update }) => {
    const t = useTranslation();
    const flicker = getFlicker(light);
    const setFlicker = (changes) => update({ flicker: { ...flicker, ...changes } });

    return (
        <div className={`space-y-4 rounded-lg border p-3 transition-colors ${flicker.enabled ? 'border-white/10 bg-white/[0.03]' : 'border-white/5'}`}>
            <button
                onClick={() => setFlicker({ enabled: !flicker.enabled })}
                aria-pressed={flicker.enabled}
                className="flex w-full items-center justify-between text-xs text-text-secondary transition-colors hover:text-text-main"
            >
                {t('lighting.flicker.title')}
                <Knob checked={flicker.enabled} accent={ACCENT} />
            </button>

            {flicker.enabled && (
                <>
                    <ColorField label={t('lighting.flicker.color')} value={flicker.color} onChange={color => setFlicker({ color })} extra={FLICKER_EXTRA_COLORS} />
                    <Slider label={t('lighting.flicker.interval')} value={Math.round(flicker.interval * 100)} display={`${flicker.interval.toFixed(2)} s`} min={5} max={500} step={5} onChange={v => setFlicker({ interval: v / 100 })} />
                    <Slider label={t('lighting.flicker.duration')} value={Math.round(flicker.duration * 100)} display={`${flicker.duration.toFixed(2)} s`} min={5} max={300} step={5} onChange={v => setFlicker({ duration: v / 100 })} />
                    <Toggle label={t('lighting.flicker.irregular')} checked={flicker.irregular} onChange={v => setFlicker({ irregular: v })} accent={ACCENT} />
                </>
            )}
        </div>
    );
};

// Configurações de uma luz (usadas no painel da luz do mapa e da luz presa a um token).
// `direction` permite trocar o controle de direção (no token ela é relativa ao token).
const LightSettings = ({ light, update, direction }) => {
    const t = useTranslation();
    const isSpot = light.type === 'spot';
    const dir = direction || {
        value: ((light.direction % 360) + 360) % 360,
        onChange: v => update({ direction: v })
    };

    return (
        <div className="space-y-4">
            <ColorField label={t('lighting.color')} value={light.color} onChange={color => update({ color })} />

            <Slider label={t('lighting.intensity')} value={Math.round(light.intensity * 100)} display={`${Math.round(light.intensity * 100)}%`} min={5} max={100} onChange={v => update({ intensity: v / 100 })} />
            <Slider label={t('lighting.radius')} value={light.radius} display={`${light.radius} px`} min={40} max={4000} step={10} onChange={v => update({ radius: v })} />
            <Slider label={t('lighting.softness')} value={Math.round(light.softness * 100)} display={`${Math.round(light.softness * 100)}%`} min={0} max={100} onChange={v => update({ softness: v / 100 })} />

            {isSpot && (
                <>
                    <Slider label={t('lighting.angle')} value={light.angle} display={`${light.angle}°`} min={10} max={180} onChange={v => update({ angle: v })} />
                    <Slider label={t('lighting.direction')} value={dir.value} display={`${dir.value}°`} min={0} max={359} onChange={dir.onChange} />
                </>
            )}

            <Toggle label={t('lighting.castShadows')} checked={light.castShadows} onChange={v => update({ castShadows: v })} accent={ACCENT} />
            <FlickerSettings light={light} update={update} />
        </div>
    );
};

export default LightSettings;
