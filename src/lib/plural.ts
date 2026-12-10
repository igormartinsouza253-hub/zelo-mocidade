// Etapa 3.3: pluralização única (0 / 1 / 2+).
// Use a forma correta da palavra inteira, não sufixo colado.
export function pluralizar(contagem: number, singular: string, plural: string): string {
  return contagem === 1 ? singular : plural;
}

// Para palavras regulares que formam o plural com "s".
export function pluralS(contagem: number, singular: string): string {
  return contagem === 1 ? singular : `${singular}s`;
}