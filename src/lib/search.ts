// Caracteres reservados na gramática de filtros do PostgREST (`, . : ( ) " \`)
// e curingas do ILIKE (`%`, `_`, `*`). Sem remover esses caracteres, um termo
// digitado pelo usuário quebrava o filtro ou virava wildcard sem intenção.
const RESERVED_SEARCH_CHARS = /[,.:()"\\%_*]/g;

export const sanitizeSearchTerm = (term: string): string =>
  term
    .replace(RESERVED_SEARCH_CHARS, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Converte o texto digitado em um padrão ILIKE seguro (`%termo%`).
 * Retorna null quando o termo não tem conteúdo aproveitável.
 */
export const buildIlikePattern = (term: string): string | null => {
  const cleaned = sanitizeSearchTerm(term);
  if (!cleaned) return null;
  return `%${cleaned}%`;
};
