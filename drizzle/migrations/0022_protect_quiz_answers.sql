DROP POLICY IF EXISTS "anyone authed can read quiz" ON public.quiz_questions;

REVOKE SELECT ON public.quiz_questions FROM anon, authenticated;
REVOKE ALL ON public.quiz_questions FROM anon;
GRANT INSERT, UPDATE, DELETE ON public.quiz_questions TO authenticated;
GRANT ALL ON public.quiz_questions TO service_role;

CREATE POLICY "Admins can add quiz questions"
ON public.quiz_questions FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY "Admins can edit quiz questions"
ON public.quiz_questions FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete quiz questions"
ON public.quiz_questions FOR DELETE TO authenticated
USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.get_quiz_questions(_rotation_group integer, _limit integer DEFAULT 5)
RETURNS TABLE (
  id uuid,
  question_text text,
  answer_a text,
  answer_b text,
  answer_c text,
  answer_d text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY
    SELECT q.id, q.question_text, q.answer_a, q.answer_b, q.answer_c, q.answer_d
    FROM public.quiz_questions q
    WHERE q.rotation_group = _rotation_group
    ORDER BY q.created_at, q.id
    LIMIT LEAST(GREATEST(COALESCE(_limit, 5), 1), 5);
END;
$$;

CREATE OR REPLACE FUNCTION public.check_quiz_answer(_question_id uuid, _answer text)
RETURNS TABLE (was_correct boolean, explanation text)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _correct_answer text;
  _explanation text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF _answer IS NULL OR _answer NOT IN ('a', 'b', 'c', 'd') THEN
    RAISE EXCEPTION 'Invalid answer';
  END IF;

  SELECT q.correct_answer, q.explanation
  INTO _correct_answer, _explanation
  FROM public.quiz_questions q
  WHERE q.id = _question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  INSERT INTO public.quiz_attempts (user_id, question_id, was_correct)
  VALUES (auth.uid(), _question_id, _answer = _correct_answer);

  RETURN QUERY SELECT (_answer = _correct_answer), _explanation;
END;
$$;

REVOKE ALL ON FUNCTION public.get_quiz_questions(integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_quiz_questions(integer, integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.check_quiz_answer(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_quiz_answer(uuid, text) TO authenticated, service_role;