import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export function ScamRepeatContact({ alertId }: { alertId: string }) {
  const { lang } = useI18n();
  const [visible, setVisible] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const es = lang === "es";
  useEffect(() => {
    let alive = true;
    void supabase.rpc("get_scam_repeat_contact_question", { _alert_id: alertId })
      .then(({ data }) => { if (alive) setVisible(data === true); });
    return () => { alive = false; };
  }, [alertId]);
  const save = async (value: boolean) => {
    if (busy) return;
    setBusy(true); setError(false);
    const { error, data } = await supabase.rpc("answer_scam_repeat_contact", {
      _alert_id: alertId, _happened_before: value,
    });
    setBusy(false);
    if (error || !data) { setError(true); return; }
    setAnswer(value); setVisible(false);
  };
  if (answer === true) return <p role="status" className="text-lg">
    {es ? "Los estafadores suelen intentarlo más de una vez, a veces con historias diferentes. Hizo lo correcto al verificar." : "Scammers often try more than once, sometimes with different stories. You did the right thing by checking."}
  </p>;
  if (!visible) return null;
  return <section className="space-y-3 border-t border-border pt-4">
    <p className="text-lg font-bold">{es ? "¿Ha recibido antes una llamada, mensaje o correo parecido?" : "Have you gotten a similar call, text, or email before?"}</p>
    <div className="flex flex-wrap gap-3">
      <Button disabled={busy} onClick={() => void save(true)} className="min-h-14 px-6 text-lg">{es ? "Sí" : "Yes"}</Button>
      <Button disabled={busy} variant="outline" onClick={() => void save(false)} className="min-h-14 px-6 text-lg">No</Button>
      <Button disabled={busy} variant="ghost" onClick={() => setVisible(false)} className="min-h-14 px-6 text-lg">{es ? "Omitir" : "Skip"}</Button>
    </div>
    {error && <p role="alert">{es ? "No se pudo guardar. Inténtelo de nuevo o seleccione Omitir." : "Could not save. Please try again or choose Skip."}</p>}
  </section>;
}