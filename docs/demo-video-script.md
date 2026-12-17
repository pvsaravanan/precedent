# Demo video script (about 2 minutes)

One alert, shown twice: once with an empty memory bank and once with the team bank. Memory is the star; keep the camera on the memory panel whenever Hindsight is called.

## Before you record

- Run the app locally with real keys (`HINDSIGHT_API_KEY`, `GROQ_API_KEY`). The header must say **Hindsight**, not "local stand-in".
- Run `python data/scripts/seed_memory.py`, start backend and frontend (see README), then press **Reset demo** once so both banks are fresh.
- Browser at 1080p or higher, zoom 110 to 125%, notifications off, one tab open.
- Do one dry run of L1 so Groq is warm, then **Reset demo** again before recording.
- Optional: webcam bubble in a corner for the intro and outro.

## Script and shot list

| Time | On screen | Say (conversational, don't read word for word) |
|---|---|---|
| 0:00 to 0:15 | Webcam or title card: "Precedent". Then the app's home screen. | "Hi, I'm Saravanan. This is Precedent, an on-call helper for login and SSO outages that remembers how past incidents were found and fixed. Its memory is Hindsight, by Vectorize." |
| 0:15 to 0:30 | Click **L1 login-api 401 spike**. Show the alert and the log preview with `invalid_signature: kid not found`. | "It's 2 AM, login-api is returning 401 to almost forty percent of users. The person on call tonight wasn't here last month when we fixed something that looked a lot like this." |
| 0:30 to 0:40 | Point at the **Compare** toggle and the two column headers: empty bank, team bank. | "Same agent, same prompt, same Groq model, same log tools. The only difference: the left side recalls from an empty Hindsight bank, the right side from our team's bank." |
| 0:40 to 1:05 | Press **Triage L1**. Let both columns run. Move the cursor to the memory panel as recall events appear. | "Watch the memory panel. On the right, two recalls go to Hindsight: one for similar incidents by error signature, one for runbook rules by tag." |
| 1:05 to 1:25 | Zoom or hover on the left card, then the right card. Highlight: precedent INC-0412, the `authctl jwks-cache flush` command, confidence, step count. | "Without memory: a generic checklist and no precedent. With memory: it matched INC-0412 from November, a stale signing-key cache, quoted the exact flush command, and noted the IdP was already ruled out last time. Fewer steps, higher confidence." **[Fill in the real step counts and simulated minutes you see.]** |
| 1:25 to 1:40 | Click **Resolve and learn**. Confirm cause and fix. Show the purple **reflect** event and the new rule. | "When I resolve, Precedent retains the outcome and what was ruled out. Then Hindsight's reflect reasons over the whole bank and writes a runbook rule." |
| 1:40 to 1:55 | Select **L2 partner-sso 401 spike**, press Triage. Point at the rule recalled in the memory panel and "rule applied" on the card. | "Now a different service, a different log message. The rule we just learned is recalled and applied. One fix, and the next team gets it for free." |
| 1:55 to 2:10 | **Learning curve** tab. Then webcam or end card with the repo URL. | "Memory on versus off, alert by alert. What surprised me: the biggest win wasn't the fix, it was remembering what *wasn't* the cause. Code is at github.com/pvsaravanan/precedent." |

If you have time for a longer cut (up to 3 minutes), add L3 (clock skew on one node, a different precedent) and L4 (weak match, the agent says "no strong precedent"), right before the learning curve.

## Title ideas

- Same outage, same AI agent, one difference: memory
- I gave my on-call agent memory. Here's the before and after.
- This agent remembers last month's 2 AM fix (Hindsight demo)
- Watch an AI agent learn a runbook rule from one incident
- Agent memory vs no memory on a real-looking login outage

## Thumbnail prompt (optional)

> Generate a 16:9 YouTube thumbnail. Split screen: left side grey and cluttered, labelled "NO MEMORY"; right side bright with a glowing note card labelled "INC-0412: fixed in 18 min", labelled "WITH MEMORY". Bold text across the top: "Same outage. One remembers." Include the attached photo of me on the right edge, looking at the right side. Clean, high contrast, readable on a phone.
