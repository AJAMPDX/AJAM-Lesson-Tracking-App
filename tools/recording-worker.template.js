import { createHash } from "node:crypto";
export const maxDuration = 180;
const hash = (x) => createHash("sha256").update(x).digest();
const reply = (x, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private,no-store" },
  });
export async function POST(req) {
  if (
    Date.now() > EXPIRES ||
    hash(req.headers.get("authorization") || "").toString("hex") !==
      "SECRET_HASH"
  )
    return reply({}, 404);
  const authorization = process.env.ASSEMBLYAI_API_KEY?.trim();
  if (!authorization) return reply({ error: "key" }, 400);
  const base = "https://api.assemblyai.com/v2/";
  let stage = "input";
  try {
    const { url, id, expected } = await req.json();
    if (id && /^[a-z0-9-]{10,80}$/i.test(id)) {
      stage = "status";
      const res = await fetch(base + "transcript/" + id, {
        headers: { authorization },
        cache: "no-store",
      });
      if (!res.ok) return reply({ stage, code: res.status }, 502);
      const { status, utterances, audio_duration } = await res.json();
      return reply({
        status,
        audio_duration,
        segments: utterances?.map(({ speaker, start, end, text }) => ({
          speaker: speaker || "Unknown",
          role: ["Instructor", "Student"].includes(speaker) ? speaker : null,
          start,
          end,
          text,
        })),
      });
    }
    if (
      !/^https:\/\/[a-z0-9-]+\.dl\.dropboxusercontent\.com\//i.test(url) ||
      !ALLOWED.includes(expected)
    )
      return reply({}, 400);
    stage = "source";
    const src = await fetch(url, { cache: "no-store" });
    if (!src.ok) return reply({ stage, code: src.status }, 502);
    const audio = Buffer.from(await src.arrayBuffer()),
      blocks = [];
    for (let i = 0; i < audio.length; i += 4194304)
      blocks.push(hash(audio.subarray(i, i + 4194304)));
    if (hash(Buffer.concat(blocks)).toString("hex") !== expected)
      return reply({ stage: "mismatch" }, 400);
    stage = "upload";
    const up = await fetch(base + "upload", {
      method: "POST",
      headers: { authorization, "content-type": "application/octet-stream" },
      body: audio,
    });
    if (!up.ok) return reply({ stage, code: up.status }, 502);
    const { upload_url } = await up.json();
    stage = "submit";
    const res = await fetch(base + "transcript", {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({
        audio_url: upload_url,
        speech_models: ["universal-2"],
        speaker_labels: true,
        speech_understanding: {
          request: {
            speaker_identification: {
              speaker_type: "role",
              speakers: [
                {
                  role: "Instructor",
                  description: "Teaches the music lesson, demonstrates ideas, gives feedback and assigns practice.",
                },
                {
                  role: "Student",
                  description: "Takes the lesson, describes practice, tries exercises and responds to coaching.",
                },
                {
                  role: "Other",
                  description: "Visitor, background conversation, recorded media or any speaker whose role is unclear.",
                },
              ],
            },
          },
        },
        language_code: "en",
        disfluencies: true,
      }),
    });
    if (!res.ok) return reply({ stage, code: res.status }, 502);
    const job = await res.json();
    return reply({ id: job.id, status: job.status });
  } catch {
    return reply({ stage }, 502);
  }
}
