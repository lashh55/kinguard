CREATE TABLE public.scam_repeat_contact_responses (
 alert_id uuid PRIMARY KEY REFERENCES public.scam_alerts(id) ON DELETE CASCADE,
 happened_before boolean NOT NULL,
 answered_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.scam_repeat_contact_responses TO authenticated;
GRANT ALL ON public.scam_repeat_contact_responses TO service_role;
ALTER TABLE public.scam_repeat_contact_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Only scan owners read follow-up responses" ON public.scam_repeat_contact_responses FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.scam_alerts a WHERE a.id = alert_id AND a.senior_id = (select auth.uid())));
CREATE FUNCTION public.get_scam_repeat_contact_question(_alert_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.scam_alerts a WHERE a.id = _alert_id AND a.senior_id = auth.uid() AND jsonb_typeof(a.scam_flags) = 'array' AND jsonb_array_length(a.scam_flags) > 0 AND NOT EXISTS (SELECT 1 FROM public.scam_repeat_contact_responses r WHERE r.alert_id = a.id));
$$;
CREATE FUNCTION public.answer_scam_repeat_contact(_alert_id uuid, _happened_before boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF _happened_before IS NULL OR NOT EXISTS (SELECT 1 FROM public.scam_alerts a WHERE a.id = _alert_id AND a.senior_id = auth.uid() AND jsonb_typeof(a.scam_flags) = 'array' AND jsonb_array_length(a.scam_flags) > 0) THEN RAISE EXCEPTION 'Not allowed'; END IF;
 INSERT INTO public.scam_repeat_contact_responses(alert_id, happened_before) VALUES (_alert_id, _happened_before) ON CONFLICT (alert_id) DO NOTHING;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.get_scam_repeat_contact_question(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.answer_scam_repeat_contact(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_scam_repeat_contact_question(uuid), public.answer_scam_repeat_contact(uuid, boolean) TO authenticated;
COMMENT ON TABLE public.scam_repeat_contact_responses IS 'Private optional follow-up: Yes/No and date only; no message text or guardian fan-out. Scan reference permits owner authorization and cascading deletion.';