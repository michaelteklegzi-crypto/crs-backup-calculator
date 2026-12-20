// Ready-made load profiles for the "Property type" dropdown on the Loads step.
// Each is a typical starting point; customers adjust quantities, hours or items afterwards.
// Appliance names matter: fridges, freezers, air conditioners and pumps get the compressor
// start-up surge, other motors (washing machines, grinders, blenders, fans) the motor surge.

const L = (name, watts, quantity, hours, dutyCycle = 1) => ({ name, watts, quantity, hours, dutyCycle });

export const PRESETS = {
    residential: [
        { label: 'Studio apartment', loads: [
            L('LED Bulbs (Pack)', 30, 1, 5), L('WiFi Router', 10, 1, 24), L('Refrigerator (Small)', 100, 1, 24, 0.3),
            L('LCD TV', 80, 1, 3), L('Phone & Laptop Charging', 60, 1, 3)
        ] },
        // Same loads as the earlier "Small Apartment" profile
        { label: '1-bedroom apartment', loads: [
            L('LED Bulbs (Pack)', 40, 1, 5), L('WiFi Router', 10, 1, 24), L('Refrigerator', 150, 1, 24, 0.3), L('LCD TV', 100, 1, 4)
        ] },
        { label: '2-bedroom apartment', loads: [
            L('LED Bulbs (Pack)', 70, 1, 6), L('WiFi Router', 12, 1, 24), L('Refrigerator', 180, 1, 24, 0.3),
            L('LCD TV', 120, 1, 4), L('Laptop', 65, 1, 4), L('Washing Machine', 500, 1, 1)
        ] },
        { label: '3-bedroom villa', loads: [
            L('LED Bulbs (Pack)', 100, 1, 6), L('WiFi Router', 15, 1, 24), L('Refrigerator', 200, 1, 24, 0.3),
            L('LCD TV', 150, 2, 4), L('Water Pump', 750, 1, 1), L('Electric Kettle', 2000, 1, 0.5)
        ] },
        { label: '4-bedroom villa', loads: [
            L('LED Bulbs (Pack)', 150, 1, 7), L('WiFi Router', 15, 1, 24), L('Refrigerator', 200, 1, 24, 0.3),
            L('Chest Freezer', 150, 1, 24, 0.35), L('LCD TV', 150, 2, 5), L('Water Pump', 1100, 1, 1),
            L('Washing Machine', 600, 1, 1), L('Electric Kettle', 2000, 1, 0.5), L('Security Camera System', 40, 1, 24)
        ] },
        { label: 'Big villa (5+ bedrooms)', loads: [
            L('LED Bulbs (Pack)', 200, 1, 8), L('WiFi Router', 20, 2, 24), L('Refrigerator (Large)', 250, 2, 24, 0.3),
            L('LCD TV', 150, 3, 5), L('Water Pump', 1500, 1, 1), L('Electric Water Heater', 2000, 2, 2),
            L('Electric Oven', 3000, 1, 1), L('Washing Machine', 800, 1, 1), L('Electric Kettle', 2000, 1, 0.5)
        ] }
    ],
    sme: [
        { label: 'Small office', loads: [
            L('Office Lighting', 200, 1, 9), L('WiFi / Network', 30, 1, 24), L('Laptop', 65, 4, 8), L('Printer / Copier', 300, 1, 1)
        ] },
        { label: 'Retail shop', loads: [
            L('Office Lighting', 300, 1, 10), L('POS Terminal', 50, 1, 10), L('Security Camera System', 40, 1, 24)
        ] },
        { label: 'Coffee shop', loads: [
            L('Espresso Machine', 3000, 1, 4), L('Coffee Grinder', 400, 2, 2), L('Commercial Fridge', 400, 2, 24, 0.3),
            L('Shop Lighting', 400, 1, 10), L('POS Terminal', 50, 2, 10), L('Blender', 1000, 1, 1), L('Sound System', 100, 1, 10)
        ] },
        { label: 'Restaurant', loads: [
            L('Shop Lighting', 500, 1, 11), L('Commercial Fridge', 400, 2, 24, 0.3), L('Chest Freezer', 300, 1, 24, 0.35),
            L('Microwave', 1200, 1, 1), L('Blender', 1000, 1, 1), L('Exhaust Fan', 150, 1, 8),
            L('POS Terminal', 50, 1, 11), L('WiFi / Network', 30, 1, 24), L('Sound System', 100, 1, 10)
        ] },
        { label: 'Barbershop / beauty salon', loads: [
            L('Shop Lighting', 200, 1, 10), L('Hair Clipper', 15, 3, 6, 0.6), L('Hair Dryer', 1500, 2, 2, 0.5),
            L('Hair Straightener', 300, 1, 2), L('Ceiling Fan', 70, 2, 8), L('LCD TV', 100, 1, 10), L('Sound System', 50, 1, 10)
        ] },
        { label: 'Clinic', loads: [
            L('Office Lighting', 300, 1, 10), L('Vaccine Refrigerator', 150, 1, 24, 0.4), L('Laptop', 65, 2, 9),
            L('Sterilizer / Autoclave', 2000, 1, 1, 0.5), L('Examination Light', 100, 2, 6), L('Nebulizer', 150, 1, 1),
            L('Ceiling Fan', 70, 2, 8), L('WiFi / Network', 30, 1, 24), L('Printer / Copier', 300, 1, 0.5)
        ] },
        { label: 'Pharmacy', loads: [
            L('Shop Lighting', 250, 1, 12), L('Pharmacy Refrigerator', 200, 1, 24, 0.4), L('Air Conditioner (Split)', 1200, 1, 6, 0.6),
            L('POS Terminal', 50, 1, 12), L('Laptop', 65, 1, 12), L('Security Camera System', 40, 1, 24), L('WiFi / Network', 30, 1, 24)
        ] },
        { label: 'Mini-market / supermarket', loads: [
            L('Shop Lighting', 600, 1, 12), L('Display Fridge', 400, 3, 24, 0.35), L('Chest Freezer', 300, 2, 24, 0.35),
            L('POS Terminal', 50, 2, 12), L('Security Camera System', 40, 1, 24), L('WiFi / Network', 30, 1, 24)
        ] },
        { label: 'Printing & internet café', loads: [
            L('Desktop Computer', 200, 6, 10), L('Printer / Copier', 300, 2, 3), L('Office Lighting', 300, 1, 10),
            L('WiFi / Network', 30, 1, 12), L('Ceiling Fan', 70, 2, 8)
        ] }
    ]
};
