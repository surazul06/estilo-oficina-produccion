/** Minúsculas y sin tildes, para buscar "banca" y encontrar "Bánca". */
export const normalizarTexto = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
