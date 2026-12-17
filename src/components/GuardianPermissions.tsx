import { useI18n } from "@/lib/i18n";

export const guardianPermissions = {
  en: "A KinGuard guardian can see scam alerts you choose to share. A guardian cannot see or move your money, access your bank accounts, or make decisions for you. Being a KinGuard guardian is not power of attorney. You stay in charge.",
  es: "Un guardián de KinGuard puede ver las alertas de estafa que usted decida compartir. Un guardián no puede ver ni mover su dinero, entrar a sus cuentas bancarias ni tomar decisiones por usted. Ser guardián en KinGuard no es un poder legal. Usted sigue al mando.",
};

export function GuardianPermissions({ className = "" }: { className?: string }) {
  const { lang } = useI18n();
  return (
    <p data-testid="guardian-permissions" className={`leading-relaxed text-left ${className}`}>
      {guardianPermissions[lang === "es" ? "es" : "en"]}
    </p>
  );
}
