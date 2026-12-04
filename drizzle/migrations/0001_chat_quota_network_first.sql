CREATE OR REPLACE FUNCTION public.consume_chat_quota(client_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_window bigint;
  network_allowed boolean;
  global_allowed boolean;
BEGIN
  IF client_key IS NULL OR client_key !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid key';
  END IF;
  DELETE FROM public.chat_rate_limits WHERE expires_at < now() - interval '1 day';

  current_window := floor(extract(epoch FROM now()) / 600);
  INSERT INTO public.chat_rate_limits AS bucket (bucket_key, hits, expires_at)
    VALUES (client_key || ':' || current_window, 1, to_timestamp((current_window + 1) * 600))
    ON CONFLICT (bucket_key) DO UPDATE SET hits = bucket.hits + 1 WHERE bucket.hits < 12
    RETURNING true INTO network_allowed;
  IF network_allowed IS DISTINCT FROM true THEN RETURN false; END IF;

  INSERT INTO public.chat_rate_limits AS bucket (bucket_key, hits, expires_at)
    VALUES ('global:' || to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'), 1,
      (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day') AT TIME ZONE 'UTC')
    ON CONFLICT (bucket_key) DO UPDATE SET hits = bucket.hits + 1 WHERE bucket.hits < 100
    RETURNING true INTO global_allowed;
  RETURN global_allowed IS NOT DISTINCT FROM true;
END;
$$;
