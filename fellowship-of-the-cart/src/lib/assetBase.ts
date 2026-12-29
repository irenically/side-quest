export const cartAssetBase = import.meta.env.BASE_URL.includes('/fellowship-of-the-cart/')
  ? import.meta.env.BASE_URL
  : import.meta.env.BASE_URL + 'fellowship-of-the-cart/'
