import { Parser } from "htmlparser2";

export type ScamLink = { address: string; government_warning: boolean };
const governmentClaim = /\b(government|federal|medicare|social security|irs|ssa|gobierno|gubernamental|seguro social)\b|\.gov\b/i;

export function isGovernmentAddress(address: string): boolean {
  try { return new URL(address).hostname.toLowerCase().endsWith(".gov"); }
  catch { return false; }
}

export function inspectEmailLinks(content: string, html = ""): { text: string; links: ScamLink[] } {
  const found = new Map<string, ScamLink>();
  const add = (raw: string, claim: string) => {
    try {
      const url = new URL(raw.trim().startsWith("www.") ? `https://${raw.trim()}` : raw.trim());
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      const address = url.href;
      const government_warning = governmentClaim.test(claim) && !isGovernmentAddress(address);
      found.set(address, { address, government_warning: government_warning || (found.get(address)?.government_warning ?? false) });
    } catch { /* Invalid or relative destinations cannot be identified as full web addresses. */ }
  };
  let text = "";
  let anchor: { href: string; label: string } | undefined;
  const anchors: { href: string; label: string }[] = [];
  let hiddenDepth = 0;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === "script" || name === "style") hiddenDepth++;
      if (!hiddenDepth && name === "a" && attrs.href) anchor = { href: attrs.href, label: "" };
      if (["p", "br", "div", "li"].includes(name)) text += "\n";
    },
    ontext(value) { if (!hiddenDepth) { text += value; if (anchor) anchor.label += value; } },
    onclosetag(name) {
      if (name === "a" && anchor) { anchors.push(anchor); anchor = undefined; }
      if (name === "script" || name === "style") hiddenDepth = Math.max(0, hiddenDepth - 1);
      if (["p", "div", "li"].includes(name)) text += "\n";
    },
  }, { decodeEntities: true });
  parser.write(html || (/<[a-z][\s\S]*>/i.test(content) ? content : ""));
  parser.end();
  const visible = text.trim() || content;
  for (const item of anchors) add(item.href, `${item.label} ${visible} ${content}`);
  const plain = /<[a-z][\s\S]*>/i.test(content) ? visible : `${content}\n${visible}`;
  for (const match of plain.matchAll(/(?:https?:\/\/|www\.)[^\s<>"']+/gi)) {
    add(match[0].replace(/[.,;!?)\]}]+$/, ""), `${visible} ${content}`);
  }
  return { text: visible, links: [...found.values()] };
}

export function seasonalWarnings(content: string) {
  const enrollment = /open enrollment|medicare plan|benefits card|free rebate|medical discount card|inscripci[oó]n abierta|plan de medicare|tarjeta de beneficios|reembolso gratis|tarjeta de descuento m[eé]dico/i.test(content);
  const sensitiveRequest = /(?:send|share|provide|enter|give|request|need|sign up|enroll|env[ií]e|comparta|proporcione|ingrese|d[eé]|solicit|necesit|inscr[ií]base|reg[ií]strese)[\s\S]{0,120}(?:medicare|social security|\bssn\b|bank|immediately|right now|seguro social|bancari|inmediatamente|ahora)|(?:medicare number|social security number|bank information|n[uú]mero de medicare|n[uú]mero de seguro social|informaci[oó]n bancaria)[\s\S]{0,80}(?:required|needed|requested|requerid|solicitad)|(?:immediate sign.?up|inscripci[oó]n inmediata)/i.test(content);
  const prize = /\b(prize|winner|won|winnings|sweepstakes|lottery|premio|ganador|gan[oó]|sorteo|loter[ií]a)\b/i.test(content);
  const fee = /\b(tax(?:es)?|shipping|processing|insurance|release fee|impuestos?|env[ií]o|procesamiento|seguro|liberaci[oó]n)\b/i.test(content);
  const paymentRequest = /\b(pay|payment|send|fee|cost|charge|owe|deposit|pague|pagar|pago|env[ií]e|tarifa|costo|cargo|deposite)\b/i.test(content);
  return { enrollment, sensitiveRequest, prizeFee: prize && fee && paymentRequest };
}

export function personalDetailsWarning(content: string): boolean {
  return /(?:we|i)\s+(?:already\s+)?(?:have|know|hold)\s+(?:all\s+)?your\s+(?:personal\s+)?(?:information|details|name|age|address)|(?:your\s+(?:name|age|address)\s*(?:is|:)|you\s+are\s+\d{1,3}\s+years\s+old|you\s+live\s+at)|(?:ya\s+)?(?:tenemos|tengo|conocemos|conozco|sabemos|s[eé])\s+(?:toda\s+)?su\s+(?:informaci[oó]n|datos|nombre|edad|direcci[oó]n)|su\s+(?:nombre|edad|direcci[oó]n)\s*(?:es|:)|usted\s+(?:tiene\s+\d{1,3}\s+a[nñ]os|vive\s+en)/i.test(content);
}

export function qrCodeWarning(content: string): boolean {
  const qr = /\bqr\b|quick.response\s+code/i.test(content);
  const request = /\b(?:pay|payment|verify|verification|confirm|confirmation|pagar|pague|pago|verificar|verifique|verificaci[oó]n|confirmar|confirme|confirmaci[oó]n)\b/i.test(content);
  return qr && request;
}

const NEGATED = /(?:\bnever|\bdon'?t|\bdo not|\bnunca|\bno)\s+(?:\S+\s+){0,2}$/i;
const sentences = (content: string) => content.split(/[.!?\n]+/);
/** True when the pattern appears in a sentence that is not a "never do this" warning. */
function requested(content: string, pattern: RegExp): boolean {
  return sentences(content).some((sentence) => {
    const match = pattern.exec(sentence);
    return !!match && !NEGATED.test(sentence.slice(0, match.index));
  });
}

export function verificationCodeWarning(content: string): boolean {
  return requested(content, /(?:share|send|read|give|tell|provide|reply|respond|text|forward|comparta|compartir|env[ií]e|enviar|lea|leer|d[eé]nos|deme|d[ií]ganos|diga|proporcione|responda|reenv[ií]e)\b.{0,60}?(?:(?:verification|security|one[- ]time|authentication|confirmation|login|\d[- ]digit)\s+(?:pass)?code|\botp\b|\bpasscode|code\s+(?:we|i)\s+(?:just\s+)?(?:sent|texted|emailed)|c[oó]digo\s+(?:de\s+)?(?:verificaci[oó]n|seguridad|confirmaci[oó]n|acceso|autenticaci[oó]n|un solo uso|\d\s+d[ií]gitos)|c[oó]digo\s+que\s+le\s+(?:enviamos|mandamos|envi[eé]))/i);
}

export function digitalWalletWarning(content: string): boolean {
  const wallet = /digital wallet|mobile wallet|apple pay|google pay|samsung pay|(?:apple|google|samsung) wallet|billetera (?:digital|m[oó]vil)|cartera (?:digital|m[oó]vil)|monedero digital/i;
  return requested(content, /(?:add|link|register|enroll|set up|agregue|agregar|a[nñ]ada|a[nñ]adir|vincule|vincular|registre|registrar)\b.{0,80}?(?:card|tarjeta)/i)
    && sentences(content).some((s) => wallet.test(s) && /card|tarjeta/i.test(s));
}

export function tollOrPostageWarning(content: string, hasLinks = false): boolean {
  const fee = /\b(?:tolls?|postage|postal fee|redelivery fee|peajes?|franqueo|tarifa postal|tarifa de (?:env[ií]o|reenv[ií]o|entrega)|cargo postal)\b/i.test(content);
  const pay = /\b(?:pay|payment|paid|unpaid|owe|due|settle|pague|pagar|pago|pendiente|adeuda|debe|liquide)\b/i.test(content);
  const channel = hasLinks || /\bqr\b|\blink\b|\bclick\b|tap here|https?:\/\/|www\.|\benlace\b|v[ií]nculo|haga clic|toque aqu[ií]/i.test(content);
  return fee && pay && channel;
}

export function applySeasonalRules<T extends { score: number; urgency: "low" | "medium" | "high" | "critical"; flags: string[]; flags_es: string[] }>(result: T, content: string, hasLinks = false): Omit<T, "urgency"> & { urgency: "low" | "medium" | "high" | "critical" } {
  const signals = seasonalWarnings(content);
  const flags = [...result.flags];
  const flags_es = [...result.flags_es];
  const add = (en: string, es: string) => { flags.push(en); flags_es.push(es); };
  if (qrCodeWarning(content)) add("⚠️ A QR code asks you to pay, verify, or confirm delivery details. For deliveries, go to the official USPS, UPS, or FedEx website yourself.", "⚠️ Un código QR le pide pagar, verificar o confirmar datos de entrega. Para entregas, vaya usted mismo al sitio oficial de USPS, UPS o FedEx.");
  if (personalDetailsWarning(content)) add("⚠️ Knowing your personal details is not proof of identity. Scammers can buy lists. Hang up and call the real number yourself.", "⚠️ Conocer sus datos personales no prueba la identidad de quien lo contacta. Los estafadores pueden comprar listas. Cuelgue y llame usted mismo al número real.");
  if (signals.enrollment) add("⚠️ Health-plan or Medicare enrollment wording: verify the offer through official sources.", "⚠️ Texto sobre inscripción en un plan de salud o Medicare: verifique la oferta con fuentes oficiales.");
  if (signals.sensitiveRequest) add("⚠️ Requests personal information or immediate sign-up. Do not share your Medicare number, Social Security number or bank information.", "⚠️ Pide información personal o inscripción inmediata. No comparta su número de Medicare, Seguro Social ni información bancaria.");
  if (signals.prizeFee) add("⚠️ Payment requested to receive a prize. A familiar company or charity name does not make it safe.", "⚠️ Pide un pago para recibir un premio. El nombre de una compañía o caridad conocida no lo hace seguro.");
  const code = verificationCodeWarning(content);
  const wallet = digitalWalletWarning(content);
  const toll = tollOrPostageWarning(content, hasLinks);
  if (code) add("⚠️ Asks you to share a verification code. Never read a code to anyone who calls or texts you, even if they say they're from your bank.", "⚠️ Le pide compartir un código de verificación. Nunca le lea un código a nadie que lo llame o le escriba, aunque diga que es de su banco.");
  if (wallet) add("⚠️ Asks you to add a card to a digital wallet. That can let a scammer use your card from their own phone.", "⚠️ Le pide agregar una tarjeta a una billetera digital. Eso puede permitir que un estafador use su tarjeta desde su propio teléfono.");
  if (toll) add("⚠️ Asks you to pay a toll or postage fee through a link or QR code. Go to the official website yourself instead.", "⚠️ Le pide pagar un peaje o una tarifa de envío por un enlace o código QR. Mejor vaya usted mismo al sitio oficial.");
  const highRisk = signals.prizeFee || code || wallet || toll;
  return { ...result, flags, flags_es, score: highRisk ? Math.max(75, result.score) : result.score,
    urgency: highRisk && result.urgency !== "critical" ? "high" : result.urgency };
}