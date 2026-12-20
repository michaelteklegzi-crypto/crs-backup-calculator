// "Other – type your business": match what the customer types to a ready-made appliance profile.
// Plain keyword matching: instant, works offline, and the same answer every time.
// To support a new kind of business, add keywords to an existing profile or add a new profile below.

import { PRESETS } from './presets';

const L = (name, watts, quantity, hours, dutyCycle = 1) => ({ name, watts, quantity, hours, dutyCycle });

// Profiles that aren't in the dropdown but can be matched from typed text.
export const EXTRA_BUSINESS_PRESETS = [
    { label: 'Hotel / guest house', loads: [
        L('LED Lighting', 600, 1, 10), L('Refrigerator', 200, 2, 24, 0.3), L('Chest Freezer', 300, 1, 24, 0.35),
        L('LCD TV', 100, 6, 5), L('Electric Water Heater', 2000, 2, 2), L('Water Pump', 1100, 1, 2),
        L('WiFi / Network', 30, 2, 24), L('Security Camera System', 40, 1, 24), L('Washing Machine', 800, 1, 2)
    ] },
    { label: 'Bakery', loads: [
        L('Electric Oven', 6000, 1, 4, 0.6), L('Dough Mixer', 1500, 1, 2), L('Shop Lighting', 300, 1, 12),
        L('Display Fridge', 400, 1, 24, 0.35), L('POS Terminal', 50, 1, 12)
    ] },
    { label: 'Gym / fitness centre', loads: [
        L('Treadmill', 2000, 3, 6, 0.6), L('Shop Lighting', 400, 1, 14), L('Sound System', 200, 1, 12),
        L('Ceiling Fan', 70, 4, 10), L('Water Dispenser (Cooler)', 100, 1, 14, 0.5), L('Electric Water Heater', 2000, 1, 3)
    ] },
    { label: 'School', loads: [
        L('Classroom Lighting', 600, 1, 8), L('Desktop Computer', 200, 10, 6), L('Projector', 250, 2, 4),
        L('Printer / Copier', 300, 1, 2), L('WiFi / Network', 30, 1, 10), L('Ceiling Fan', 70, 6, 6), L('Water Pump', 750, 1, 1)
    ] },
    { label: 'Church / mosque', loads: [
        L('Hall Lighting', 800, 1, 5), L('Sound System', 500, 1, 4), L('Ceiling Fan', 70, 6, 4), L('Projector', 250, 1, 3)
    ] },
    { label: 'Garage / auto workshop', loads: [
        L('Air Compressor', 2200, 1, 3, 0.5), L('Angle Grinder', 900, 2, 2), L('Electric Drill', 700, 1, 2),
        L('Workshop Lighting', 400, 1, 10), L('Battery Charger', 300, 1, 4)
    ] },
    { label: 'Tailor / garment workshop', loads: [
        L('Industrial Sewing Machine (Motor)', 400, 4, 8, 0.6), L('Electric Iron', 1200, 2, 3, 0.5),
        L('Shop Lighting', 300, 1, 10), L('Ceiling Fan', 70, 2, 8)
    ] },
    { label: 'Butcher shop', loads: [
        L('Display Fridge', 500, 2, 24, 0.4), L('Chest Freezer', 300, 2, 24, 0.35), L('Meat Grinder', 1100, 1, 1),
        L('Bone Saw', 1500, 1, 1), L('Shop Lighting', 200, 1, 12)
    ] },
    { label: 'Laundry / dry cleaning', loads: [
        L('Washing Machine', 2000, 3, 6, 0.7), L('Tumble Dryer', 3000, 2, 5, 0.7), L('Electric Iron', 1200, 2, 6, 0.5),
        L('Shop Lighting', 200, 1, 10), L('Water Pump', 750, 1, 2)
    ] },
    { label: 'Bar / lounge', loads: [
        L('Beverage Cooler', 400, 3, 24, 0.4), L('Ice Maker', 400, 1, 12, 0.5), L('Sound System', 500, 1, 8),
        L('LCD TV', 150, 2, 8), L('Decor Lighting', 500, 1, 8), L('POS Terminal', 50, 1, 10)
    ] },
    { label: 'Juice bar', loads: [
        L('Blender', 1000, 3, 4), L('Juicer', 800, 1, 3), L('Commercial Fridge', 400, 2, 24, 0.35),
        L('Shop Lighting', 300, 1, 12), L('POS Terminal', 50, 1, 12)
    ] },
    { label: 'Dental clinic', loads: [
        L('Dental Unit (Chair & Lamp)', 600, 2, 8, 0.5), L('Dental Air Compressor', 1100, 1, 8, 0.4),
        L('Sterilizer / Autoclave', 2000, 1, 2, 0.5), L('X-ray Unit', 1500, 1, 0.5), L('Office Lighting', 300, 1, 10),
        L('Laptop', 65, 1, 9), L('Air Conditioner (Split)', 1200, 1, 6, 0.6)
    ] },
    { label: 'Medical laboratory', loads: [
        L('Lab Refrigerator', 250, 2, 24, 0.4), L('Centrifuge (Motor)', 600, 1, 3), L('Microscope', 30, 2, 8),
        L('Incubator', 400, 1, 24, 0.5), L('Chemistry Analyzer', 500, 1, 6), L('Office Lighting', 300, 1, 10), L('Laptop', 65, 2, 9)
    ] },
    { label: 'Veterinary clinic', loads: [
        L('Vaccine Refrigerator', 150, 1, 24, 0.4), L('Sterilizer / Autoclave', 2000, 1, 1, 0.5), L('Examination Light', 100, 1, 6),
        L('Office Lighting', 250, 1, 10), L('Laptop', 65, 1, 9), L('Clipper', 20, 1, 2)
    ] },
    { label: 'Electronics / phone repair', loads: [
        L('Soldering Station', 80, 3, 8, 0.5), L('Hot Air Rework Station', 700, 1, 2, 0.5), L('Phone Charging Station', 100, 1, 10),
        L('Shop Lighting', 200, 1, 12), L('Laptop', 65, 1, 10), L('POS Terminal', 50, 1, 10)
    ] },
    { label: 'Cold storage / dairy collection', loads: [
        L('Cold Room Compressor', 3000, 1, 24, 0.5), L('Milk Cooler', 1500, 1, 24, 0.4), L('Water Pump', 750, 1, 2),
        L('Workshop Lighting', 200, 1, 12)
    ] },
    { label: 'Poultry farm', loads: [
        L('Egg Incubator', 600, 2, 24, 0.5), L('Brooder Heat Lamp', 250, 6, 12), L('Exhaust Fan', 150, 4, 12),
        L('Water Pump', 750, 1, 2), L('Farm Lighting', 300, 1, 14)
    ] },
    { label: 'Grain mill', loads: [
        L('Grain Mill Motor', 7500, 1, 6, 0.8), L('Workshop Lighting', 200, 1, 10), L('Weighing Scale', 20, 1, 10)
    ] },
    { label: 'Welding / metal workshop', loads: [
        L('Welding Machine', 5000, 1, 3, 0.4), L('Angle Grinder', 900, 2, 3), L('Electric Drill', 700, 1, 2),
        L('Cut-off Saw', 2000, 1, 1), L('Workshop Lighting', 300, 1, 10)
    ] },
    { label: 'Carpentry / furniture workshop', loads: [
        L('Table Saw', 2200, 1, 3, 0.6), L('Planer (Motor)', 1500, 1, 2, 0.6), L('Electric Drill', 700, 2, 3),
        L('Sander', 400, 2, 3), L('Workshop Lighting', 300, 1, 10)
    ] }
];

// Generic starting point when nothing matches.
export const GENERAL_BUSINESS = { label: 'General small business', loads: [
    L('Shop Lighting', 300, 1, 10), L('Refrigerator', 200, 1, 24, 0.3), L('POS Terminal', 50, 1, 10),
    L('Laptop', 65, 1, 8), L('WiFi / Network', 30, 1, 24), L('Ceiling Fan', 70, 2, 8)
] };

// Keywords per profile label, English plus common Amharic words.
const KEYWORDS = {
    'Small office': ['office', 'consult', 'agency', 'ngo', 'accounting', 'law firm', 'lawyer', 'insurance', 'travel agent', 'real estate', 'architect', 'bank branch', 'microfinance', 'call centre', 'call center', 'ቢሮ'],
    'Retail shop': ['retail', 'shop', 'store', 'boutique', 'clothes', 'clothing', 'shoe', 'cosmetic', 'perfume', 'jewel', 'gift', 'book shop', 'bookshop', 'stationery', 'hardware', 'furniture shop', 'mobile shop', 'phone shop', 'ሱቅ', 'መደብር', 'ልብስ ቤት'],
    'Coffee shop': ['coffee', 'cafe', 'café', 'cafeteria', 'espresso', 'tea house', 'buna', 'ቡና', 'ካፌ'],
    'Restaurant': ['restaurant', 'eatery', 'food', 'pizza', 'burger', 'kitchen', 'catering', 'fast food', 'canteen', 'ምግብ ቤት', 'ሬስቶራንት'],
    'Barbershop / beauty salon': ['barber', 'salon', 'beauty', 'hair', 'hairdress', 'nail', 'spa', 'massage', 'ፀጉር', 'ጸጉር', 'ውበት'],
    'Clinic': ['clinic', 'health cent', 'medical cent', 'doctor', 'hospital', 'maternity', 'physiotherap', 'ክሊኒክ', 'ጤና', 'ሆስፒታል'],
    'Pharmacy': ['pharmacy', 'drug', 'drugstore', 'drug store', 'chemist', 'medicine shop', 'ፋርማሲ', 'መድኃኒት', 'መድሃኒት'],
    'Mini-market / supermarket': ['supermarket', 'mini market', 'minimarket', 'mini-market', 'grocery', 'groceries', 'kiosk', 'convenience', 'market', 'ሱፐርማርኬት', 'ገበያ'],
    'Printing & internet café': ['print', 'internet', 'cyber', 'photocop', 'copy centre', 'copy center', 'ኢንተርኔት', 'ህትመት'],
    'Hotel / guest house': ['hotel', 'guest house', 'guesthouse', 'pension', 'lodge', 'motel', 'hostel', 'resort', 'b&b', 'ሆቴል', 'ፔንሲዮን', 'ማረፊያ'],
    'Bakery': ['bakery', 'bake', 'baker', 'bread', 'pastry', 'cake', 'ዳቦ', 'ኬክ'],
    'Gym / fitness centre': ['gym', 'fitness', 'workout', 'sport', 'aerobic', 'ጂም', 'ስፖርት'],
    'School': ['school', 'kindergarten', 'college', 'academy', 'training cent', 'tutorial', 'university', 'ትምህርት ቤት', 'ኮሌጅ'],
    'Church / mosque': ['church', 'mosque', 'worship', 'chapel', 'ቤተ ክርስቲያን', 'ቤተክርስቲያን', 'መስጊድ'],
    'Garage / auto workshop': ['garage', 'auto', 'automotive', 'spare part', 'car repair', 'mechanic', 'car wash', 'tyre', 'tire', 'vulcan', 'ጋራዥ', 'ጋራጅ'],
    'Tailor / garment workshop': ['tailor', 'sewing', 'garment', 'textile', 'embroider', 'fashion design', 'ልብስ ስፌት', 'ስፌት'],
    'Butcher shop': ['butcher', 'meat', 'ስጋ ቤት', 'ልኳንዳ'],
    'Laundry / dry cleaning': ['laundry', 'dry clean', 'launderette', 'ላውንደሪ', 'ልብስ ማጠቢያ'],
    'Bar / lounge': ['bar', 'lounge', 'pub', 'night club', 'nightclub', 'club', 'tej', 'ጠጅ', 'ባር', 'መጠጥ ቤት'],
    'Juice bar': ['juice', 'smoothie', 'ጁስ', 'ጭማቂ'],
    'Dental clinic': ['dental clinic', 'dental', 'dentist', 'ጥርስ'],
    'Medical laboratory': ['medical laboratory', 'laboratory', 'lab', 'diagnostic', 'ላብራቶሪ'],
    'Veterinary clinic': ['veterinary clinic', 'vet clinic', 'pet clinic', 'veterinar', 'vet', 'animal clinic', 'animal health', 'የእንስሳት'],
    'Electronics / phone repair': ['electronic', 'phone repair', 'mobile repair', 'computer repair', 'tv repair', 'repair shop', 'ጥገና'],
    'Cold storage / dairy collection': ['cold storage', 'cold room', 'dairy', 'milk', 'ወተት'],
    'Poultry farm': ['poultry', 'chicken', 'egg', 'hatchery', 'broiler', 'layer farm', 'ዶሮ'],
    'Grain mill': ['mill', 'flour', 'grinding', 'ወፍጮ'],
    'Welding / metal workshop': ['welding', 'welder', 'weld', 'metal', 'steel', 'iron work', 'fabricat', 'ብረታ ብረት', 'ብየዳ'],
    'Carpentry / furniture workshop': ['carpent', 'woodwork', 'wood', 'joinery', 'furniture workshop', 'furniture making', 'እንጨት', 'አናጢ']
};

const ALL = [...PRESETS.sme, ...EXTRA_BUSINESS_PRESETS];

const clean = (t) => ` ${String(t || '').toLowerCase().replace(/[^\p{L}\p{N}&\s-]/gu, ' ').replace(/\s+/g, ' ').trim()} `;

/**
 * Find the profile that best fits a typed business description.
 * Returns { preset, matched: true } or { preset: GENERAL_BUSINESS, matched: false }.
 * The longest matching keyword wins, so "pet clinic" beats "clinic" when both are listed.
 */
export function matchBusiness(text) {
    const t = clean(text);
    if (t.trim().length < 2) return { preset: GENERAL_BUSINESS, matched: false };
    let best = null, bestLen = 0;
    for (const p of ALL) {
        for (const k of KEYWORDS[p.label] || []) {
            const key = k.toLowerCase();
            // Short English keywords must be a whole word (plural allowed): "bar" shouldn't match
            // "barbershop", "spa" shouldn't match "spare parts", "shop" shouldn't match "workshop".
            const hit = key.length <= 4 && /^[a-z]/.test(key)
                ? new RegExp(`[\\s-]${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(?=[\\s-])`).test(t)
                : t.includes(key);
            if (hit && key.length > bestLen) { best = p; bestLen = key.length; }
        }
    }
    return best ? { preset: best, matched: true } : { preset: GENERAL_BUSINESS, matched: false };
}
