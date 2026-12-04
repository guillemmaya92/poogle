// Poogle Shop catalogue, shared by the search results (index.html) and the product page (product.html).
// Each product has either a photo (photo.base → optimised files in /products) or an inline SVG image.
window.POOGLE_PRODUCTS = [
  {
    id: 'poogle-tshirt',
    icon: '👕',
    site: 'Poogle Shop',
    path: ['merch', 't-shirt'],
    title: 'Official Poogle T-Shirt – "I Give a Shit"',
    price: 19,
    rating: 4.8,
    reviews: '1.2K',
    sizes: ['S', 'M', 'L', 'XL'],
    desc: 'Organic cotton tee with the Poogle toilet logo. Available in brown, more brown and toilet white.',
    details: [
      '100% organic cotton, 180 g/m²',
      'Poogle toilet logo printed on the chest',
      'Regular unisex fit',
      'Machine wash at 30 °C (it can handle the shit)',
    ],
    // Product photo: <base>-900.webp / .jpg (product page) and <base>-160.webp (cart)
    photo: {
      base: 'products/poogle-tshirt',
      alt: 'White Poogle T-shirt with a pixel-art dinosaur running towards a toilet',
    },  },
  {
    id: 'poogle-keychain',
    icon: '🔑',
    site: 'Poogle Shop',
    path: ['merch', 'keychain'],
    title: 'Poogle Toilet Keychain – Mini Throne for Your Keys',
    price: 5,
    rating: 4.7,
    reviews: '860',
    sizes: null,
    desc: 'A tiny toilet that keeps your keys out of the shit. Durable enamel keychain with the Poogle logo.',
    details: [
      'Enamel toilet charm, 4.5 cm',
      'Stainless steel split ring',
      'Poogle logo engraved on the back',
      'Fits every key, even the shitty ones',
    ],
    image: `
      <svg viewBox="0 0 240 240" role="img" aria-label="Keychain with a small toilet charm">
        <circle cx="120" cy="44" r="26" fill="none" stroke="#9aa0a6" stroke-width="9"/>
        <circle cx="120" cy="44" r="26" fill="none" stroke="#141414" stroke-width="2.5"/>
        <path d="M120 70v20" stroke="#141414" stroke-width="5" stroke-linecap="round"/>
        <rect x="112" y="84" width="16" height="16" rx="5" fill="#c9ccd1" stroke="#141414" stroke-width="4"/>
        <image href="toilet.webp" x="52" y="96" width="136" height="127"/>
      </svg>`,
  },
];

window.formatPrice = (n) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(n);
