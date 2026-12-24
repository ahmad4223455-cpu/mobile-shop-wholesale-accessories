export const APP_BRAND = {
  NAME: 'SHAHZAD WEB DEVELOPER',
  SHORT_NAME: 'Shahzad POS',
  DEVELOPER_NAME: 'SHAHZAD WEB DEVELOPER',
  DEVELOPER_CONTACT: '03170670155',
  DEVELOPER_FOOTER_LINE: 'Software Developed By Shahzad Web Developer',
  SUPER_ADMIN_EMAILS: ['ahmad4223455@gmail.com', 'ahmad4223455@mail.com'],
  PRIMARY_ADMIN_EMAIL: 'ahmad4223455@mail.com',
  CURRENCY_CODE: 'PKR',
  CURRENCY_SYMBOL: 'Rs.',
} as const;

export const PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'JazzCash',
  'Easypaisa',
  'Other',
] as const;

export const SUBSCRIPTION_PLANS = [
  { id: 'six_months', label: 'Six Months', months: 6, description: '180 days full shop access' },
  { id: 'one_year', label: 'One Year', months: 12, description: '365 days full shop access' },
  { id: 'lifetime', label: 'Lifetime', months: null, description: 'Never expires automatically' },
] as const;

export const PRODUCT_CATEGORIES = [
  'Chargers & Adapters',
  'Data Cables',
  'Handsfree & Earbuds',
  'Power Banks',
  'Tempered Glass',
  'Back Covers & Cases',
  'Batteries',
  'Car Chargers & Holders',
  'Smart Watches',
  'Speakers & Audio',
  'Memory Cards & USB',
  'Other Accessories',
] as const;

export const LIMITS = {
  NAME_MAX: 120,
  PRODUCT_NAME_MAX: 160,
  CODE_MAX: 64,
  CATEGORY_MAX: 80,
  PHONE_MIN: 7,
  PHONE_MAX: 24,
  EMAIL_MAX: 200,
  ADDRESS_MAX: 300,
  NOTE_MAX: 300,
  DESCRIPTION_MAX: 500,
  LOGO_MAX: 220000,
} as const;

export const LOGIN_HERO_IMAGE = '/src/assets/images/wholesale_mobile_showcase_1798031332685.jpg';
