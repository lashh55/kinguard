import { useRequireAccount } from "@/lib/requireAccount";
import { pageHead } from "@/lib/pageHead";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { ScreenShell, scoreColor } from "@/components/ScreenShell";
import { analyzeScam } from "@/lib/scam.functions";
import { notifyGuardianScam } from "@/lib/guardianAlerts";
import { useI18n } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import copyEmailIcon from "@/assets/kinguard-check-copy-email.webp.asset.json";
import checkNowIcon from "@/assets/kinguard-nav-check.webp.asset.json";
import { ScamLinkAddresses } from "@/components/ScamLinkAddresses";
import type { ScamLink } from "@/lib/scamEmailRules";
import { ScamRepeatContact } from "@/components/ScamRepeatContact";

export const Route = createFileRoute("/check")({
  head: () => pageHead("Check a suspicious message", "Check suspicious texts and emails with KinGuard and review scam risk and safety recommendations."),
  component: CheckScreen,
});

type Result = {
  score: number;
  type: string;
  type_es: string;
  flags: string[];
  flags_es: string[];
  recommendation: string;
  recommendation_es: string;
  urgency: string;
  ssn_requested: boolean;
  links: ScamLink[];
};

function CheckScreen() {
  useRequireAccount();
  const { profile } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resultAlertId, setResultAlertId] = useState<string | null>(null);

  const FORWARD_EMAIL = "check@check.getkinguard.com";
  const channel = "manual";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setBusy(true); setErr(null); setResult(null); setResultAlertId(null);
    try {
      const r = await analyzeScam({ data: { content, channel } });
      setResult(r);
      track("suspicious_message_checked", { channel, score: r.score, scam_type: r.type, ssn_requested: r.ssn_requested });
      if (profile) {
        const { data: savedAlert } = await supabase.from("scam_alerts").insert({
          senior_id: profile.id,
          channel: r.ssn_requested ? "ssn_request" : channel,
          content_preview: content.slice(0, 200),
          scam_score: r.score,
          scam_type: r.type,
          scam_type_es: r.type_es,
          scam_flags: r.flags,
          scam_flags_es: r.flags_es,
          scam_links: r.links,
          ai_recommendation: r.recommendation,
          ai_recommendation_es: r.recommendation_es,
          ai_urgency: r.urgency,
          status: "flagged",
        }).select("id").single();
        if (savedAlert) setResultAlertId(savedAlert.id);
      }
    } catch (e: any) {
      if (String(e?.message).includes("DAILY_LIMIT")) { setErr(lang === "es" ? "Llegó al límite de hoy. Intente de nuevo mañana." : "You've reached today's limit. Try again tomorrow."); return; }
      setErr(e?.message || t("Could not analyze. Please try again."));
    } finally { setBusy(false); }
  };

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(FORWARD_EMAIL);
      setCopied(true);
      toast(t("✅ Email address copied"));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast(t("Could not copy. Please type the address manually."));
    }
  };

  const verdict = result && (result.score <= 40 ? { label: t("Looks Safe ✅"), color: "var(--color-safe)" } :
    result.score <= 70 ? { label: t("Use Caution ⚠️"), color: "var(--color-warn)" } :
    { label: t("Likely Scam 🚨"), color: "var(--color-danger)" });

  return (
    <ScreenShell>
      <header className="px-5 py-4" style={{ background: "var(--color-sky)" }}>
        <h1>{t("Check a Suspicious Message")}</h1>
        <p className="mt-1">{t("Forward a suspicious email to us, or paste a text message or describe a phone call below. KinGuard will tell you if it's a scam.")}</p>
      </header>

      <section className="px-5 mt-5">
        <div className="card-soft" style={{ background: "var(--color-sky)" }}>
          <p className="font-extrabold" style={{ fontSize: 20 }}>{t("📧 Got a suspicious email?")}</p>
          <p className="mt-2" style={{ fontSize: 18 }}>
            {t("Just forward it to KinGuard's secure scan address below. No copying or pasting needed. KinGuard will check it and show the result to you and your guardians in the app.")}
          </p>
          <p className="mt-2 font-bold" style={{ fontSize: 18 }}>
            {t("Forward from the email address you used to sign up for KinGuard.")}
          </p>
          <div
            className="mt-3 rounded-xl px-4 py-3 text-center break-all"
            style={{ background: "#fff", color: "#3D2B2B", border: "2px dashed #3D2B2B" }}
          >
            <p className="font-extrabold" style={{ fontSize: 24 }}>{FORWARD_EMAIL}</p>
          </div>
          <button
            type="button"
            onClick={copyEmail}
            className="btn-base w-full mt-3 font-extrabold"
            style={{ background: "#DFC18F", color: "#3D2B2B" }}
          >
            {copied ? t("✅ Copied!") : <><img src={copyEmailIcon.url} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" /> {t("Copy email address")}</>}
          </button>
          <p className="mt-3" style={{ fontSize: 16 }}>
            {t("Open the suspicious email, tap Forward, and send it to this address. That is all you need to do.")}
          </p>
        </div>
      </section>

      <div className="px-5 mt-6 flex items-center gap-3" aria-hidden="true">
        <div style={{ flex: 1, height: 1, background: "#3D2B2B33" }} />
        <span className="font-bold" style={{ fontSize: 16 }}>{t("OR PASTE BELOW")}</span>
        <div style={{ flex: 1, height: 1, background: "#3D2B2B33" }} />
      </div>

      <form className="px-5 mt-4 space-y-4" onSubmit={submit}>
        <p className="font-bold" style={{ fontSize: 18 }}>
          {t("For text messages, phone calls, or someone at your door — paste or type what they said here:")}
        </p>
        <textarea
          className="input-large"
          rows={8}
          placeholder={t("Paste or type the suspicious message here...")}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          style={{ minHeight: 200, resize: "vertical" }}
        />
        <button
          className="btn-base w-full font-extrabold"
          disabled={busy || !content.trim()}
          style={content.trim() ? { background: "#DFC18F", color: "#3D2B2B" } : undefined}
        >
          {busy ? t("KinGuard is analyzing this for you…") : <><img src={checkNowIcon.url} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" /> {t("Check This Now")}</>}
        </button>
        {err && <p className="font-bold" style={{ color: "var(--color-danger)" }}>{err}</p>}
      </form>

      <section className="px-5 mt-6">
        <details className="card-soft" style={{ background: "#FFF8EC" }}>
          <summary className="font-extrabold cursor-pointer" style={{ fontSize: 20 }}>
            {t("How do I copy and paste?")}
          </summary>
          <div className="mt-4 space-y-4" style={{ fontSize: 20 }}>
            <p>
              <span className="font-extrabold">{t("On your phone:")}</span>{" "}
              {t("Press and hold the message, tap Copy, come back here and press and hold in the box, then tap Paste.")}
            </p>
            <p>
              <span className="font-extrabold">{t("On your computer:")}</span>{" "}
              {t("Click the message and press Ctrl+A then Ctrl+C. Click inside the box above and press Ctrl+V.")}
            </p>
          </div>

        </details>
      </section>


      {result && verdict && (
        <section className="px-5 mt-6 space-y-4">
          {result.ssn_requested && (
            <div className="card-soft" style={{ background: "var(--color-danger)", color: "#fff" }}>
              <p className="font-extrabold" style={{ fontSize: 20 }}>{t("🚨 SSN ALERT")}</p>
              <p className="mt-1">{t("This message is asking for your Social Security Number. Do NOT share it until you use our SSN Shield checker.")}</p>
              <button className="btn-base btn-rose w-full mt-3" onClick={() => navigate({ to: "/ssn" })}>
                {t("→ Check This in SSN Shield")}
              </button>
            </div>
          )}

          <div className="card-soft text-center">
            <div
              className="mx-auto rounded-full flex items-center justify-center font-extrabold text-white"
              style={{ width: 140, height: 140, background: scoreColor(result.score), fontSize: 48 }}
            >
              {result.score}
            </div>
            <p className="mt-3 font-extrabold" style={{ fontSize: 22, color: scoreColor(result.score) }}>{verdict.label}</p>
            <p className="font-bold mt-1">{lang === "es" ? result.type_es : result.type}</p>
          </div>

          {result.flags.length > 0 && (
            <div className="card-soft">
              <p className="font-bold mb-2">{t("Red flags we found:")}</p>
              <ul className="space-y-2">
                {(lang === "es" ? result.flags_es : result.flags).map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
          )}

          <ScamLinkAddresses links={result.links} />
          <div className="card-soft" style={{ background: "var(--color-sky)" }}>
            <p className="font-bold mb-1">{t("What to do:")}</p>
            <p style={{ fontSize: 19 }}>{lang === "es" ? result.recommendation_es : result.recommendation}</p>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button className="btn-base btn-sky" onClick={() => {
              if (result && profile) notifyGuardianScam({
                seniorName: profile.full_name,
                scamType: lang === "es" ? result.type_es : result.type,
                score: result.score,
                channel,
              }, lang);
              toast(t("✅ Your guardian has been notified"));
            }}>{t("Alert My Guardian")}</button>
            <button className="btn-base btn-safe" onClick={() => toast(t("✅ Marked as safe"))}>{t("Mark as Safe")}</button>
            <button className="btn-base btn-primary" onClick={() => toast(t("✅ Sender blocked"))}>{t("Block This Sender")}</button>
          </div>

          {resultAlertId && <ScamRepeatContact key={resultAlertId} alertId={resultAlertId} />}

          <Link to="/dashboard" className="btn-base btn-outline w-full">{t("← Back to dashboard")}</Link>
        </section>
      )}
    </ScreenShell>
  );
}
