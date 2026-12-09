import {
    MapPin, Star, TriangleAlert, MessageCircle, Coins, Key, Skull, House, Castle, Beer,
    Swords, Shield, Gem, Scroll, BookOpen, DoorOpen, Tent, TreePine, Mountain, Waves,
    Flame, Crown, Eye, Flag
} from 'lucide-react';

// Ícones disponíveis para pins (o nome é o que fica salvo na cena).
export const PIN_ICONS = [
    { name: 'MapPin', Icon: MapPin, labelKey: 'pins.icons.place' },
    { name: 'Star', Icon: Star, labelKey: 'pins.icons.star' },
    { name: 'Flag', Icon: Flag, labelKey: 'pins.icons.flag' },
    { name: 'TriangleAlert', Icon: TriangleAlert, labelKey: 'pins.icons.danger' },
    { name: 'Skull', Icon: Skull, labelKey: 'pins.icons.skull' },
    { name: 'Swords', Icon: Swords, labelKey: 'pins.icons.combat' },
    { name: 'Shield', Icon: Shield, labelKey: 'pins.icons.shield' },
    { name: 'Eye', Icon: Eye, labelKey: 'pins.icons.secret' },
    { name: 'MessageCircle', Icon: MessageCircle, labelKey: 'pins.icons.talk' },
    { name: 'Scroll', Icon: Scroll, labelKey: 'pins.icons.quest' },
    { name: 'BookOpen', Icon: BookOpen, labelKey: 'pins.icons.lore' },
    { name: 'Key', Icon: Key, labelKey: 'pins.icons.key' },
    { name: 'Coins', Icon: Coins, labelKey: 'pins.icons.treasure' },
    { name: 'Gem', Icon: Gem, labelKey: 'pins.icons.gem' },
    { name: 'Crown', Icon: Crown, labelKey: 'pins.icons.crown' },
    { name: 'DoorOpen', Icon: DoorOpen, labelKey: 'pins.icons.door' },
    { name: 'House', Icon: House, labelKey: 'pins.icons.house' },
    { name: 'Castle', Icon: Castle, labelKey: 'pins.icons.castle' },
    { name: 'Beer', Icon: Beer, labelKey: 'pins.icons.tavern' },
    { name: 'Tent', Icon: Tent, labelKey: 'pins.icons.camp' },
    { name: 'TreePine', Icon: TreePine, labelKey: 'pins.icons.forest' },
    { name: 'Mountain', Icon: Mountain, labelKey: 'pins.icons.mountain' },
    { name: 'Waves', Icon: Waves, labelKey: 'pins.icons.water' },
    { name: 'Flame', Icon: Flame, labelKey: 'pins.icons.fire' },
];

// Pins antigos podem ter ícones que saíram da lista (ex.: DollarSign, Warehouse).
const LEGACY = { DollarSign: Coins, Warehouse: House };

export const getPinIcon = (name) => PIN_ICONS.find(i => i.name === name)?.Icon || LEGACY[name] || MapPin;

export const PIN_COLORS = [
    { hex: '#ffffff', labelKey: 'colors.white' },
    { hex: '#ef4444', labelKey: 'colors.red' },
    { hex: '#f97316', labelKey: 'colors.orange' },
    { hex: '#eab308', labelKey: 'colors.yellow' },
    { hex: '#22c55e', labelKey: 'colors.green' },
    { hex: '#38bdf8', labelKey: 'colors.blue' },
    { hex: '#a855f7', labelKey: 'colors.purple' },
];
