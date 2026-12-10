// Etapa 3.2: fórmula única de total de recitativos.
// Total = participantes (membros + visitas) + recitativos individuais informados.
// Quando os individuais forem 0, o total é só os participantes (sem "1 por participante" implícito extra).
export function calcularTotalRecitativos(participantes: number, individuais: number): number {
  return Math.max(0, participantes) + Math.max(0, individuais);
}