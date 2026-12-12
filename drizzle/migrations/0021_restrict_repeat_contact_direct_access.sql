REVOKE ALL ON TABLE public.scam_repeat_contact_responses FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.scam_repeat_contact_responses FROM authenticated;