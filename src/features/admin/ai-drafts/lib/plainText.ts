/** Lower case without Vietnamese marks, so "tu vung" finds "Từ vựng". */
export const plainText = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase()
