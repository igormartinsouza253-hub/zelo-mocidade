# Etapa 2 — decisões de frequência (registro)

Respondido por Igor em 09/12/2026, antes de codar. Vale para Dashboard e as duas Estatísticas.

1. **Visitas no numerador:** não. Visita não é membro do grupo.
2. **Recitativos no numerador:** não. Recitativo é participação, não pessoa.
3. **Denominador:** sempre membros ativos (`membros.ativo = true`).
4. **Período:** um seletor só, `1 mês` / `3 meses` / `todo período`, cortado por data, padrão `3 meses`. O período aparece escrito ao lado de cada número.
5. **Média de membros:** só membros presentes ÷ reuniões do período. Visitas e recitativos aparecem em bloco separado e nunca somam na % nem na média.
6. **Número congelado:** a reunião guarda `membros_presentes` e `membros_ativos_no_registro`. A % de uma reunião salva nunca muda quando alguém é cadastrado, inativado ou excluído depois.
7. **O que congelar:** os dois lados (presentes e ativos), para a tela mostrar "4 de 9".
8. **Reuniões antigas:** backfill com os dados de hoje.
9. **% do período:** soma dos presentes congelados ÷ soma dos ativos congelados das reuniões do período.
10. **Edição de reunião:** reescreve os números congelados ao salvar.
11. **Denominador ao salvar reunião de outro mês:** membros ativos no dia do salvamento.
12. **Ativos = 0:** a tela mostra "—", não 0%.
13. **Todo número da tela segue o mesmo período** (gráfico, top 5, faixas e %).
14. **Rótulos:** "Últimos 1 mês / 3 meses / todo período"; "Média de membros — últimos 3 meses".
15. **Cartão do membro:** dois blocos com rótulo e período ("Presenças: 12 de 15 reuniões", "Taxa — últimos 30 dias: 80%").
16. **Por reunião:** mostrar "6 de 9 (67%)" na lista e no detalhe.
17. **Banco:** migration nova, backfill e deploy de produção fazem parte da Etapa 2.
