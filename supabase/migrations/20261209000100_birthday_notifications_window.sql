-- Entrega notificações de aniversário numa janela de +/- 7 dias, com
-- mensagem adequada ao deslocamento (Hoje, Amanhã, Ontem, Em N dias, Há N dias).
-- A chave de deduplicação é estável por ocorrência do aniversário (ano), evitando
-- spam diário e garantindo uma única notificação por aniversário.

CREATE OR REPLACE FUNCTION public.generate_today_birthday_notifications(_group_id uuid, _recipient_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today_date date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  birthday record;
  birthday_date date;
  offset_days integer;
  total_count integer := 0;
  title_text text;
  message_text text;
  dedupe text;
  year_key text;
BEGIN
  IF _group_id IS NULL OR _recipient_user_id IS NULL OR NOT public.is_group_member(_recipient_user_id, _group_id) THEN RETURN 0; END IF;

  FOR birthday IN
    SELECT m.id, m.nome, m.foto_url, m.data_aniversario, m.data_nascimento
    FROM public.membros m
    WHERE m.group_id = _group_id AND m.ativo IS TRUE
  LOOP
    -- Determina a data do aniversário neste ano.
    IF birthday.data_aniversario IS NOT NULL AND birthday.data_aniversario ~ '^[0-9]{2}-[0-9]{2}$' THEN
      birthday_date := to_date(to_char(today_date, 'YYYY') || '-' || birthday.data_aniversario, 'YYYY-MM-DD');
    ELSIF birthday.data_nascimento IS NOT NULL THEN
      birthday_date := (date_trunc('year', today_date)::date + (birthday.data_nascimento - date_trunc('year', birthday.data_nascimento)::date));
    ELSE
      CONTINUE;
    END IF;

    -- Ajusta para o ano corrente se a data já passou mais de 6 meses (próximo ano).
    IF birthday_date < today_date - interval '180 days' THEN
      birthday_date := birthday_date + interval '1 year';
    ELSIF birthday_date > today_date + interval '180 days' THEN
      birthday_date := birthday_date - interval '1 year';
    END IF;

    offset_days := (birthday_date - today_date);

    -- Só entrega dentro de uma semana.
    IF abs(offset_days) > 7 THEN CONTINUE; END IF;

    IF offset_days = 0 THEN
      title_text := 'Hoje é aniversário de ' || birthday.nome || '! 🎂';
      message_text := 'Vamos celebrar esse dia especial! Abra o perfil de ' || birthday.nome || ' e deixe uma mensagem carinhosa para tornar a comemoração ainda mais feliz.';
    ELSIF offset_days = 1 THEN
      title_text := 'Amanhã é aniversário de ' || birthday.nome || '! 🎂';
      message_text := 'Prepare uma mensagem especial para celebrar o aniversário de ' || birthday.nome || ' amanhã.';
    ELSIF offset_days = -1 THEN
      title_text := 'Ontem foi aniversário de ' || birthday.nome || '! 🎂';
      message_text := 'Ainda dá tempo de parabenizar ' || birthday.nome || ' pela data especial.';
    ELSIF offset_days > 1 THEN
      title_text := 'Em ' || offset_days::text || ' dias é aniversário de ' || birthday.nome || '! 🎂';
      message_text := 'Lembre-se de preparar uma mensagem para ' || birthday.nome || ', que faz aniversário em ' || to_char(birthday_date, 'DD/MM') || '.';
    ELSE
      title_text := 'Há ' || abs(offset_days)::text || ' dias foi aniversário de ' || birthday.nome || '! 🎂';
      message_text := 'Ainda dá tempo de parabenizar ' || birthday.nome || ' pela data especial.';
    END IF;

    year_key := to_char(birthday_date, 'YYYY-MM-DD');
    dedupe := 'birthday:' || _group_id::text || ':' || birthday.id::text || ':' || _recipient_user_id::text || ':' || year_key;

    PERFORM public.create_user_notification(
      _recipient_user_id, _group_id, 'birthday', title_text, message_text,
      'birthday', birthday.id,
      jsonb_build_object('date', to_char(birthday_date, 'DD/MM/YYYY'), 'member_id', birthday.id, 'member_name', birthday.nome, 'photo_url', birthday.foto_url, 'offset_days', offset_days),
      dedupe
    );
    total_count := total_count + 1;
  END LOOP;

  RETURN total_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_today_birthday_notifications(uuid, uuid) TO authenticated;