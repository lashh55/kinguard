import { supabase } from "@/integrations/supabase/client";

export type QuizLetter = "a" | "b" | "c" | "d";

export type QuizQuestion = {
  id: string;
  question_text: string;
  answer_a: string;
  answer_b: string;
  answer_c: string;
  answer_d: string;
};

export type QuizAnswerResult = {
  was_correct: boolean;
  explanation: string;
};

export async function fetchQuizQuestions(rotationGroup: number, limit: number) {
  const { data, error } = await supabase.rpc("get_quiz_questions", {
    _rotation_group: rotationGroup,
    _limit: limit,
  });
  return { questions: (data ?? []) as QuizQuestion[], error };
}

export async function submitQuizAnswer(questionId: string, answer: QuizLetter) {
  const { data, error } = await supabase.rpc("check_quiz_answer", {
    _question_id: questionId,
    _answer: answer,
  });
  return { result: (data?.[0] ?? null) as QuizAnswerResult | null, error };
}
