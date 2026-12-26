// Round 8: chaptered project tapes + contact card.
// Facts only from the portfolio/resume copy already on the site — no invented
// metrics. Chapters render as an accessible DOM card over the room; the tape
// video itself is unchanged.
export const CHAPTERS = {
  "Pratyaksh-AI": [
    ["Problem", "Questioned documents, fingerprints and cyber evidence are examined with fragmented tools."],
    ["Built", "A forensic AI platform covering cyber forensics, questioned documents, and fingerprint analysis."],
    ["How", "One workspace brings the three examination areas together instead of separate utilities."],
    ["Tech", "Web platform — live at pratyaksh-ai.vercel.app."],
    ["Role", "Developer — Ayush Tyagi."],
    ["Result", "Patent application filed: 2024/0103322A."],
  ],
  "Aurex": [
    ["Problem", "Communication and stored data need protection by design, not by trust."],
    ["Built", "A communication and collaboration platform designed around cryptography."],
    ["How", "Protected storage and authenticated interactions are the core of the design."],
    ["Tech", "Cryptography · protected storage · authentication."],
    ["Role", "Developer — Ayush Tyagi."],
    ["Result", "Live at aurexcyber.vercel.app."],
  ],
  "CyberRepo Hub": [
    ["Problem", "Useful developer and security tools are scattered across ecosystems."],
    ["Built", "A curated multi-ecosystem repository hub."],
    ["How", "Repositories curated across cybersecurity, AI/ML, web dev, DevOps, and systems."],
    ["Tech", "Web hub + GitHub curation (Velqore/CyberRepo)."],
    ["Role", "Curator & developer — @Velqore."],
    ["Result", "Live at cyberrepo.dpdns.org."],
  ],
  "SIFS Forensics": [
    ["Role", "Forensic Science Intern — SIFS Lab, June–July 2026."],
    ["Work", "Questioned documents, fingerprint analysis, and careful interpretation of evidence."],
    ["Result", "Hands-on forensic investigation practice."],
  ],
  "Beyond Evidence": [
    ["Role", "Legal & Forensic Intern — Beyond Evidence, Supreme Court of India, July–August 2025."],
    ["Work", "Forensic inquiry, chain-of-custody, legal practice, and courtroom presentation."],
    ["Result", "How forensic evidence meets the legal system."],
  ],
};

export function chaptersFor(tape) {
  return (tape && CHAPTERS[tape.t]) || null;
}

// Transcript = the chapter text read in order (captions for the tape story).
export function transcriptFor(tape) {
  const ch = chaptersFor(tape);
  if (!ch) return tape ? tape.d : "";
  return ch.map(([k, v]) => `${k}: ${v}`).join(" ");
}

export const CONTACT = [
  ["Email", "ayushtyagi5544@gmail.com", "mailto:ayushtyagi5544@gmail.com"],
  ["LinkedIn", "Ayush Tyagi", "https://www.linkedin.com/in/ayush-tyagi-96b3b7350"],
  ["GitHub", "@Velqore", "https://github.com/Velqore"],
];
