/** Shop settings and their starting values. The admin panel edits every one of them. */
export const DEFAULT_SETTINGS = {
  contact: { phone: '', whatsapp: '', email: '' },
  offer: { enabled: true, percent: 20 },
  // To the entrance of the building. null means "we confirm the charge by phone".
  delivery: { dhaka: 0, outside: 0 },
  // Percent of the price paid before work starts. A product can have its own.
  advance: { standard: 10, custom: 50 },
  // The SAKAN film shows unless a YouTube link takes its place.
  tutorial: { video: '', hide: false },
  payment: { cod: true, bkash: '', nagad: '' },
  productPage: {
    imageNote: 'Image is illustrative; please confirm the design and finish before ordering.',
    points: [
      { title: '100% Solid Hardwood', text: 'Kiln-seasoned wood with zero veneer core' },
      { title: 'Mortise & Tenon', text: 'Precision architectural wood joinery' },
      { title: 'Satin Lacquer Seal', text: 'Hand-rubbed finish highlighting natural grain' }
    ],
    joinery: 'Crafted from 100% kiln-seasoned solid hardwood treated against borers and seasonal humidity shifts. All structural joints use mortise-and-tenon carpentry finished in multi-coat architectural satin lacquer.',
    delivery: 'Delivery to the entrance of your building is free. Carrying furniture upstairs and setting it up cost extra, and we agree the price with you first. Wipe gently along the natural wood grain with a soft dry microfiber cloth and use coasters beneath hot or chilled serveware.'
  },
  // Pin positions are percentages of the room photo.
  rooms: [
    {
      id: 'living', label: 'Living Room', image: '/assets/images/scenes/hotspot-living.webp', alt: 'Living room overlooking a woodland garden',
      pieces: [
        { id: 9, name: 'Sofa set', x: 28, y: 77 }, { id: 10, name: 'Tea table', x: 81, y: 83 }, { id: 7, name: 'Dining set', x: 12, y: 62 },
        { id: 13, name: 'Side table', x: 53, y: 71 }, { id: 39, name: 'Wood door', x: 41, y: 40 }
      ]
    },
    {
      id: 'bedroom', label: 'Bedroom', image: '/assets/images/scenes/hero-bedroom.webp', alt: 'Sunlit bedroom with a wooden bed and bedside table',
      pieces: [{ id: 1, name: 'King bed', x: 77, y: 66 }, { id: 13, name: 'Nightstand', x: 53, y: 62 }]
    },
    {
      id: 'dining', label: 'Dining Room', image: '/assets/images/scenes/hero-dining.webp', alt: 'Dining room with a long wooden table and serving furniture',
      pieces: [{ id: 7, name: 'Dining set', x: 52, y: 68 }, { id: 24, name: 'Serving trolley', x: 10, y: 65 }]
    }
  ],
  suites: [
    { title: 'Master Bedroom Suite', image: '/assets/images/scenes/hero-bedroom.webp', products: [1, 4, 6, 13] },
    { title: 'Grand Dining Ensemble', image: '/assets/images/scenes/hero-dining.webp', products: [7, 30, 24] },
    { title: 'Executive Director Suite', image: '/assets/images/products/prod-33-conference-table.webp', products: [17, 31, 32, 34] }
  ],
  seo: {
    home: { title: 'Solid Wood Furniture in Bangladesh | SAKAN Industries', description: 'Solid Mahogany and Segun furniture made in Bangladesh: beds, sofas, dining sets, almirahs, office desks and doors. See {{count}} designs with prices for both woods.' },
    categories: { title: 'Wooden Furniture Categories: Bedroom to Doors | SAKAN', description: 'Browse SAKAN solid wood furniture by room: bedroom, living, dining and kitchen, office and study, kids and utility, plus solid wood doors and frames.' },
    collection: { title: 'Wooden Furniture Prices in Bangladesh: {{count}} Designs | SAKAN', description: 'Prices and sizes for all {{count}} SAKAN designs in solid Mahogany and Segun: beds, almirahs, sofa sets, dining tables, desks, doors and more.', heading: 'All {{count}} Solid Wood Designs', intro: 'Beds, sofas, dining sets, almirahs, desks and doors in solid Mahogany or Segun. Every design lists its size and both prices.' },
    'room-view': { title: 'Shop the Room: Living, Bedroom & Dining Sets | SAKAN', description: 'See SAKAN solid wood furniture in finished living, bedroom and dining rooms. Select a piece in the photo to check its size, wood and price.' },
    'wood-guide': { title: 'Mahogany vs Segun (Teak) Wood: Furniture Guide | SAKAN', description: 'Compare Mahogany and Segun colour and grain, learn to tell solid wood from veneer on plywood, and see how to care for wooden furniture.' },
    contact: { title: 'Contact SAKAN: Furniture Showroom & Custom Orders, Dhaka', description: 'Contact SAKAN Industries Limited in Dhaka about solid wood furniture, custom sizes, full-home packages, office projects and wooden doors.' }
  }
};

export const ORDER_STATUSES = ['new', 'confirmed', 'making', 'shipped', 'delivered', 'cancelled'];
