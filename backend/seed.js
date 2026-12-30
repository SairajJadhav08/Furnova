// Sample catalogue. It fills the database the first time the server starts.
// Rent, stock and condition can be changed later on the team page. For anything else here, delete the data folder
// and restart to load the new values. That also deletes every account and rental.

export const GST_RATE = 0.18

export const TERMS = [
  { months: 3, factor: 1.45 },
  { months: 6, factor: 1.2 },
  { months: 12, factor: 1 },
  { months: 18, factor: 0.92 },
  { months: 24, factor: 0.85 },
]

export const GRADES = ['New', 'Like new', 'Gently used']

export const CATEGORIES = [
  { id: 'sofas', label: 'Sofas', photo: 'sofa' },
  { id: 'beds', label: 'Beds', photo: 'bed' },
  { id: 'storage', label: 'Storage', photo: 'wardrobe' },
  { id: 'desks', label: 'Desks', photo: 'desk' },
  { id: 'chairs', label: 'Chairs', photo: 'dining-chair' },
  { id: 'dining', label: 'Dining', photo: 'six-dining' },
  { id: 'appliances', label: 'Appliances', photo: 'washer' },
]

export const ROOMS = [
  { id: 'living', label: 'Living room', photo: 'living' },
  { id: 'bedroom', label: 'Bedroom', photo: 'king-bed' },
  { id: 'study', label: 'Study', photo: 'walnut-desk' },
  { id: 'dining', label: 'Dining', photo: 'oak-dining' },
  { id: 'kitchen', label: 'Kitchen and laundry', photo: 'fridge' },
]

// rent = monthly rent on a 12-month term, before GST. Sizes in cm: width x depth x height.
const p = (id, name, category, room, rent, size, grade, photo, about) =>
  ({ id, name, category, room, rent, size, grade, photo, about })

export const PRODUCTS = [
  p('green-sofa', 'Green velvet three-seater', 'sofas', 'living', 599, '208 x 88 x 82', 'Like new', 'sofa', 'Deep seats, a firm back and slim wooden legs that are easy to sweep under.'),
  p('oak-bed', 'Low oak queen bed with mattress', 'beds', 'bedroom', 649, '160 x 205 x 75', 'Like new', 'bed', 'A low solid frame with a medium-firm mattress included.'),
  p('two-door-wardrobe', 'Two-door wardrobe', 'storage', 'bedroom', 449, '100 x 58 x 190', 'Gently used', 'wardrobe', 'Hanging space on one side and four shelves on the other.'),
  p('walnut-desk', 'Walnut desk and chair', 'desks', 'study', 399, '140 x 65 x 75', 'Like new', 'walnut-desk', 'Room for a monitor and a notebook, with a matching chair.'),
  p('leather-sofa', 'Tan leather three-seater', 'sofas', 'living', 799, '220 x 92 x 84', 'Gently used', 'leather-sofa', 'Wide leather seats that soften with use.'),
  p('fridge', 'Single-door fridge', 'appliances', 'kitchen', 549, '55 x 63 x 145', 'Like new', 'fridge', 'A compact fridge with a freezer box, sized for one to three people.'),
  p('washer', 'Front-load washing machine', 'appliances', 'kitchen', 599, '60 x 55 x 85', 'New', 'washer', 'A quiet front loader. Plumbing connection is part of the fitting.'),
  p('round-dining', 'Round table with two chairs', 'dining', 'dining', 399, '90 x 90 x 75', 'Like new', 'round-dining', 'Fits a balcony corner or a small kitchen.'),
  p('corner-sofa', 'Charcoal corner sofa', 'sofas', 'living', 899, '260 x 170 x 85', 'Like new', 'corner-sofa', 'Seats five, with a long side for lying down.'),
  p('rust-sofa', 'Rust two-seater', 'sofas', 'living', 549, '160 x 85 x 82', 'New', 'rust-sofa', 'A small sofa with a strong colour, for compact living rooms.'),
  p('grey-sofa', 'Grey tufted three-seater', 'sofas', 'living', 649, '205 x 86 x 80', 'Gently used', 'grey-sofa', 'Buttoned back and rolled arms.'),
  p('king-bed', 'Upholstered king bed with mattress', 'beds', 'bedroom', 899, '183 x 210 x 120', 'New', 'king-bed', 'A tall padded headboard for reading in bed. Mattress included.'),
  p('black-bed', 'Black queen bed with mattress', 'beds', 'bedroom', 699, '160 x 208 x 95', 'Like new', 'black-bed', 'A dark padded frame with a medium-firm mattress.'),
  p('tufted-bed', 'Cream tufted king bed with mattress', 'beds', 'bedroom', 949, '183 x 215 x 130', 'Gently used', 'tufted-bed', 'A curved, buttoned headboard with a soft-top mattress.'),
  p('bedside', 'White and oak bedside table', 'storage', 'bedroom', 149, '45 x 38 x 55', 'Like new', 'bedside', 'One drawer and one open shelf.'),
  p('bookshelf', 'Tall oak bookshelf', 'storage', 'study', 299, '90 x 30 x 200', 'Gently used', 'bookshelf', 'Six deep shelves. We fix it to the wall for you.'),
  p('console', 'Slatted oak TV unit', 'storage', 'living', 299, '160 x 40 x 50', 'Like new', 'console', 'Closed storage at both ends and space for a set-top box.'),
  p('trestle-desk', 'White trestle desk and chair', 'desks', 'study', 349, '140 x 70 x 74', 'Gently used', 'desk', 'A wide white top on trestle legs, with a wheeled chair.'),
  p('mustard-chair', 'Mustard armchair and footstool', 'chairs', 'living', 399, '78 x 80 x 100', 'New', 'mustard-chair', 'A high back for reading, with a round footstool.'),
  p('yellow-chair', 'Yellow accent chair', 'chairs', 'living', 349, '72 x 74 x 82', 'Like new', 'yellow-chair', 'A bright single chair on a wooden frame.'),
  p('shell-chair', 'Black shell chair', 'chairs', 'study', 129, '47 x 52 x 81', 'Like new', 'shell-chair', 'A light moulded seat on wooden legs.'),
  p('dining-chair', 'Grey padded dining chair', 'chairs', 'dining', 149, '50 x 58 x 90', 'New', 'dining-chair', 'A padded seat and curved back on oak legs.'),
  p('oak-dining', 'Four-seater oak dining set', 'dining', 'dining', 449, '130 x 80 x 75', 'Like new', 'oak-dining', 'A solid table with four chairs that tuck in fully.'),
  p('six-dining', 'Six-seater dining set', 'dining', 'dining', 699, '180 x 90 x 75', 'Like new', 'six-dining', 'A long wooden table with six grey chairs.'),
  p('ac', '1.5 ton split AC', 'appliances', 'bedroom', 1199, '95 x 22 x 30', 'New', 'ac', 'Cools a medium bedroom. Fitting is included.'),
  p('tv', '43-inch smart TV', 'appliances', 'living', 699, '97 x 8 x 57', 'New', 'tv', 'Wall mount or table stand, fitted on delivery.'),
]

export const BUNDLES = [
  { id: 'studio', name: 'Studio starter', who: 'For a first job or a shared flat', photo: 'studio', items: ['oak-bed', 'walnut-desk', 'fridge'] },
  { id: '1bhk', name: '1 BHK complete', who: 'For one or two people settling in', photo: 'onebhk', items: ['oak-bed', 'green-sofa', 'two-door-wardrobe', 'fridge', 'washer'] },
  { id: 'family', name: 'Family home', who: 'For a full flat from day one', photo: 'family', items: ['oak-bed', 'green-sofa', 'two-door-wardrobe', 'walnut-desk', 'round-dining', 'fridge', 'washer', 'ac'] },
]

// Units of each product that can be rented at the same time
export const DEFAULT_STOCK = 5

// Areas in the pilot
export const AREAS = [
  { pin: '560034', name: 'Koramangala' },
  { pin: '560038', name: 'Indiranagar' },
  { pin: '560102', name: 'HSR Layout' },
  { pin: '560066', name: 'Whitefield' },
  { pin: '560011', name: 'Jayanagar' },
  { pin: '560037', name: 'Marathahalli' },
  { pin: '560100', name: 'Electronic City' },
  { pin: '560024', name: 'Hebbal' },
]

// Offers apply to the first month's rent. categories: [] means every product.
export const OFFERS = [
  { code: 'FIRST15', title: '15% off your first month', detail: 'Up to ₹750 off. Works on any order.', percent: 15, max: 750, minRent: 0, categories: [] },
  { code: 'FLAT20', title: '20% off bigger orders', detail: 'Up to ₹1,000 off when monthly rent is ₹2,500 or more.', percent: 20, max: 1000, minRent: 2500, categories: [] },
  { code: 'STUDY10', title: '10% off desks and chairs', detail: 'Up to ₹300 off the desks and chairs in your cart.', percent: 10, max: 300, minRent: 0, categories: ['desks', 'chairs'] },
]

export const SLOTS = ['9 am to 12 pm', '12 pm to 3 pm', '3 pm to 6 pm']
export const CREWS_PER_SLOT = 3
export const FIRST_DELIVERY_IN_DAYS = 3
export const DELIVERY_DAYS_SHOWN = 14

// The promises on the "Our rules" page
export const REPAIR_HOURS = 48
export const LATE_DELIVERY_CREDIT = 500 // for each day
export const FREE_MOVES_A_YEAR = 1
