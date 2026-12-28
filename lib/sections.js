// Closet sections, in the order they show. Each belongs to a broad category the outfit maker uses.
export const SECTIONS = [
  { id: 'tshirts', label: 'T-shirts', category: 'top' },
  { id: 'shirts', label: 'Shirts & blouses', category: 'top' },
  { id: 'polos', label: 'Polos', category: 'top' },
  { id: 'tanks', label: 'Tanks & camis', category: 'top' },
  { id: 'sweatshirts', label: 'Sweatshirts & hoodies', category: 'top' },
  { id: 'sweaters', label: 'Sweaters & cardigans', category: 'top' },
  { id: 'jeans', label: 'Jeans', category: 'bottom' },
  { id: 'pants', label: 'Pants & joggers', category: 'bottom' },
  { id: 'shorts', label: 'Shorts', category: 'bottom' },
  { id: 'skirts', label: 'Skirts', category: 'bottom' },
  { id: 'dresses', label: 'Dresses & jumpsuits', category: 'dress' },
  { id: 'jackets', label: 'Jackets & coats', category: 'outerwear' },
  { id: 'activewear', label: 'Activewear', category: 'top' },
  { id: 'shoes', label: 'Shoes', category: 'shoes' },
  { id: 'socks', label: 'Socks', category: 'accessory' },
  { id: 'hats', label: 'Hats', category: 'accessory' },
  { id: 'accessories', label: 'Bags & accessories', category: 'accessory' },
];
export const SECTION_IDS = SECTIONS.map((s) => s.id);
export const SECTION_BY_ID = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));

// Best guess for older items that were sorted before sections existed.
export function sectionFor(item) {
  if (item.section && SECTION_BY_ID[item.section]) return item.section;
  const t = `${item.type || ''} ${item.name || ''}`.toLowerCase();
  const has = (...w) => w.some((x) => t.includes(x));
  switch (item.category) {
    case 'top':
      if (has('hoodie', 'sweatshirt', 'crewneck', 'pullover', 'quarter zip', '1/4 zip')) return 'sweatshirts';
      if (has('sweater', 'cardigan', 'knit')) return 'sweaters';
      if (has('polo')) return 'polos';
      if (has('tank', 'cami')) return 'tanks';
      if (has('button', 'blouse', 'oxford', 'flannel', 'dress shirt')) return 'shirts';
      return 'tshirts';
    case 'bottom':
      if (has('jean', 'denim')) return 'jeans';
      if (has('short')) return 'shorts';
      if (has('skirt')) return 'skirts';
      return 'pants';
    case 'dress':
      return 'dresses';
    case 'outerwear':
      return 'jackets';
    case 'shoes':
      return 'shoes';
    case 'accessory':
      if (has('sock')) return 'socks';
      if (has('hat', 'cap', 'beanie', 'beret', 'visor')) return 'hats';
      return 'accessories';
    default:
      return null;
  }
}
