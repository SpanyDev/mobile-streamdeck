const turkish = (process.env.STREAMDECK_LANG || Intl.DateTimeFormat().resolvedOptions().locale).startsWith('tr')
export const lang = turkish ? 'tr' : 'en'
export const say = (tr, en) => turkish ? tr : en
