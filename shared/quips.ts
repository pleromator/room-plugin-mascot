import type { Mood } from "./otto";
import { normalizeLanguage, type Language } from "./i18n.ts";

// Otto's voice: terse, practical, a little dry. Italian by default, English available.
export const MOOD_QUIPS: Record<Mood, readonly string[]> = {
  idle: [
    "Ordine. Per ora.",
    "Nessuno lavora. Io sorveglio.",
    "Tutto fermo. Sto bene così.",
    "Inchiostro pronto. Dimmi quando.",
    "Aspetto. Con calma.",
    "Silenzio. Mi piace.",
    "Sistema in ascolto.",
    "Nessun segnale. Porto pazienza.",
    "Fosfori ambra accesi.",
  ],
  working: [
    "Otto braccia, un solo obiettivo.",
    "Sto lavorando. Non toccare il diff.",
    "Leggo, eseguo, sistemo.",
    "Braccia in movimento.",
    "Ci penso io. Letteralmente.",
    "Un thread alla volta. Più o meno.",
    "Eseguo. Il resto è rumore.",
    "Segnali verdi. Braccia in movimento.",
    "Pixel allineati. Eseguo.",
  ],
  waiting: [
    "Serve una tua risposta. Non mordo.",
    "Sono fermo qui. Ti aspetto.",
    "Decisione tua. Io porto pazienza.",
    "Domanda in sospeso. Rispondi.",
    "Ho finito le ipotesi. Serve la tua.",
    "Input richiesto. Sono in attesa.",
    "Il buffer è vuoto. Tocca a te.",
  ],
  happy: [
    "Fatto. Inchiostro sul commit.",
    "Test verdi. Polpo contento.",
    "Chiuso. Pulisco le braccia.",
    "Vittoria. Piccola, ma vittoria.",
    "Commit a posto. Avanti.",
    "Commit in rete. Inchiostro digitale.",
    "Exit code 0. Polpo contento.",
    "Tutto a scatti, tutto a posto.",
  ],
  error: [
    "Qualcosa è esploso. Non era colpa mia.",
    "Rosso. Guardo il log.",
    "Errore. Respiro e riparto.",
    "Non è andata. Ma so dove guardare.",
    "Un intoppo. Niente panico.",
    "Kernel del polpo in panico.",
    "Exit code 1. Guardo il log.",
  ],
};

export const MOOD_QUIPS_EN: Record<Mood, readonly string[]> = {
  idle: [
    "Quiet. For now.",
    "Nobody's working. I'm watching.",
    "All still. I'm fine with that.",
    "Ink ready. Say when.",
    "Waiting. Calmly.",
    "Silence. I like it.",
    "System listening.",
    "No signal. Patience loaded.",
    "Amber phosphors on.",
  ],
  working: [
    "Eight arms, one goal.",
    "Working. Don't touch the diff.",
    "Read, run, fix.",
    "Arms in motion.",
    "I've got this. Literally.",
    "One thread at a time. Roughly.",
    "Running. The rest is noise.",
    "Green signals. Arms moving.",
    "Pixels aligned. Running.",
  ],
  waiting: [
    "I need your answer. I don't bite.",
    "I'm standing by. Take your time.",
    "Your call. I have patience.",
    "Question pending. Reply.",
    "Out of guesses. Need yours.",
    "Input required. Waiting.",
    "Buffer empty. Your turn.",
  ],
  happy: [
    "Done. Ink on the commit.",
    "Tests green. Happy octopus.",
    "Closed. Cleaning my arms.",
    "Victory. Small, but victory.",
    "Commit in place. Moving on.",
    "Commit shipped. Digital ink.",
    "Exit code 0. Happy octopus.",
    "All jitter, all good.",
  ],
  error: [
    "Something blew up. Not my fault.",
    "Red. Checking the log.",
    "Error. Breathe, then retry.",
    "It failed. But I know where to look.",
    "A hiccup. No panic.",
    "Octopus kernel panic.",
    "Exit code 1. Checking the log.",
  ],
};

export const MOOD_QUIPS_BY_LANGUAGE: Record<Language, Record<Mood, readonly string[]>> = {
  it: MOOD_QUIPS,
  en: MOOD_QUIPS_EN,
};

function hash(value: string): number {
  let result = 2166136261 >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

export function pickQuip(mood: Mood, seed = "otto", offset = 0, lang: Language | string = "it"): string {
  const language = normalizeLanguage(lang);
  const pool = MOOD_QUIPS_BY_LANGUAGE[language][mood];
  const index = hash(`${seed}|${mood}|${offset}`) % pool.length;
  return pool[index] ?? pool[0];
}
