// MOCK AI BACKEND – no OpenAI calls needed
// Keeps the same /api/suggest API used by your frontend.

import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

/** Small helper to decide urgency by keywords */
function inferUrgency(symptoms = "", region = "") {
  const s = (symptoms || "").toLowerCase();
  const r = (region || "").toLowerCase();
  const red =
    /chest pain|pressure|shortness of breath|faint|blurred vision|weakness one side|confusion|seizure|severe|worst headache|bleeding/.test(
      s
    ) || (r === "chest" && /pain|pressure|tight/.test(s));
  if (red) return "urgent";
  if (/mild|dull|occasional|since yesterday|couple of days/.test(s)) return "routine";
  return "self-care";
}

/** Region-specific cookbook (very small, just for demo) */
const KB = {
  Head: {
    issues: ["Tension headache", "Migraine", "Sinusitis"],
    doctors: ["General Physician", "Neurologist", "ENT"],
    tests: ["CBC", "Sinus X-ray (if sinus symptoms)", "Eye exam (if visual aura)"],
    care: [
      "Hydrate well, rest in a dark quiet room",
      "Paracetamol as per label (if no allergy)",
      "Cold/warm compress on forehead",
    ],
    flags: [
      "Sudden worst headache of life",
      "Fever + stiff neck",
      "Weakness or trouble speaking",
      "Headache after head injury",
    ],
  },
  Chest: {
    issues: ["Muscle strain", "Acid reflux (GERD)", "Anxiety-related chest discomfort"],
    doctors: ["General Physician", "Cardiologist (if red flags)", "Gastroenterologist"],
    tests: ["ECG", "Troponin (if recommended by clinician)", "Chest X-ray (if cough/fever)"],
    care: [
      "Rest, avoid heavy lifting",
      "Avoid large/fatty meals; don’t lie down right after eating",
      "OTC antacid as per label (if reflux-like burning)",
    ],
    flags: [
      "Chest pain + shortness of breath, sweating, nausea, or radiation to arm/jaw",
      "Crushing/pressure-like pain",
      "Pain at rest lasting >10 minutes",
    ],
  },
  "Lower Back": {
    issues: ["Lumbar muscle strain", "Disc-related pain (sciatica)", "Poor posture"],
    doctors: ["General Physician", "Orthopedician", "Physiotherapist"],
    tests: ["No tests initially", "X-ray/MRI only if severe or persistent >6 weeks"],
    care: [
      "Short periods of rest; keep moving gently",
      "Heat/ice packs 15–20 minutes",
      "Back-safe stretching, posture correction",
    ],
    flags: [
      "Back pain with fever, weight loss, cancer history",
      "New bladder/bowel control issues or leg weakness/numbness",
      "Severe night pain not easing with rest",
    ],
  },
  Knee: {
    issues: ["Patellofemoral pain", "Ligament/meniscus sprain", "Osteoarthritis"],
    doctors: ["Orthopedician", "Physiotherapist"],
    tests: ["X-ray (if trauma/severe)", "MRI (if locking/giving-way, clinician decision)"],
    care: [
      "R.I.C.E. (rest, ice, compression, elevation)",
      "Avoid twisting/high-impact activity",
      "Quadriceps strengthening when pain allows",
    ],
    flags: [
      "Inability to bear weight",
      "Gross swelling, deformity, or locking",
      "Fever with a very hot, red knee",
    ],
  },
};

/** Lightly tailor suggestions using symptom keywords */
function personalize(region, symptoms = "") {
  const base = KB[region] || KB.Head;
  const s = (symptoms || "").toLowerCase();

  let issues = [...base.issues];
  let tests = [...base.tests];
  let doctors = [...base.doctors];
  const care = [...base.care];
  const flags = [...base.flags];

  // Tiny heuristics
  if (region === "Head" && /throb|nausea|light|aura|one-sided/.test(s)) {
    issues = ["Migraine", "Tension headache"];
    doctors = ["General Physician", "Neurologist"];
  }
  if (region === "Chest" && /burn|acid|after eating|reflux/.test(s)) {
    issues = ["Acid reflux (GERD)", "Muscle strain"];
    doctors = ["General Physician", "Gastroenterologist"];
  }
  if (region === "Lower Back" && /leg|shoot|tingle/.test(s)) {
    issues = ["Disc-related pain (sciatica)", "Lumbar muscle strain"];
    tests = ["No tests initially", "MRI (if persistent neuro deficits)"];
  }
  if (region === "Knee" && /twist|sports|pivot|swelling/.test(s)) {
    issues = ["Ligament/meniscus sprain", "Patellofemoral pain"];
    tests = ["X-ray (if trauma/severe)", "MRI (if locking/giving-way)"];
  }

  const urgency = inferUrgency(symptoms, region);

  return {
    region,
    symptoms,
    likely_issues: issues,
    doctor_types: doctors,
    suggested_tests: tests,
    self_care: care,
    red_flags: flags,
    urgency,
  };
}

app.post("/api/suggest", async (req, res) => {
  try {
    const { region, symptoms = "" } = req.body || {};
    if (!region) return res.status(400).json({ error: "region is required" });
    const data = personalize(region, symptoms);
    // Simulate latency so it feels real
    setTimeout(() => res.json(data), 400);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Mock AI failed" });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () =>
  console.log(`FAKE AI backend running on http://localhost:${PORT}`)
);