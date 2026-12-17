# Social post drafts

Replace `[ARTICLE URL]` and `[VIDEO URL]` after publishing. Post the article link as the first comment, then add a second comment linking Hindsight: https://github.com/vectorize-io/hindsight

## LinkedIn (main post, under 800 characters)

```
Your on-call agent is smart. It just doesn't remember last month.

I ran one login outage alert through the same agent twice. Same prompt, model and tools. The only change: which Hindsight memory bank it recalls from.

Empty bank: generic checklist, no precedent, low confidence.
Team bank: "Matches INC-0412 from Nov 26. Flush the JWKS cache, drop the TTL to 10m. The IdP was ruled out last time."

What I'd copy tomorrow:
1. Retain raw incident timelines, not your summaries.
2. Retain what was ruled out, not just the fix.
3. Recall rules by tag so they never get outranked.
4. After each fix, use reflect to write a runbook rule.

Choosing Hindsight agent memory made this three calls: retain, recall, reflect.

Code: https://github.com/pvsaravanan/precedent

#AIAgents #AgentMemory #Hindsight
```

First comment:

```
Full write-up on how Precedent uses Hindsight: [ARTICLE URL]
```

Second comment:

```
Here's Hindsight if you want to try it: https://github.com/vectorize-io/hindsight
```

## X (single post)

```
Same login outage. Same agent, prompt, model.
Only change: which Hindsight memory bank it recalls.

Empty: generic checklist.
Team: "Matches INC-0412. Flush JWKS cache, TTL to 10m. IdP already ruled out."

Memory is the feature.

https://github.com/pvsaravanan/precedent
```

## X (short thread)

```
1/ On-call engineers lose the first 20 minutes of an outage rediscovering a fix someone already found. I built Precedent to stop that, on Hindsight agent memory.

2/ Every triage starts with two recalls: similar incidents by error signature, and learned runbook rules by tag (so a new rule never gets outranked by old timelines).

3/ Every resolve ends with retain (outcome + what was ruled out) and reflect, which writes a structured rule: first signal to check, services it applies to, confidence.

4/ The demo runs one alert against an empty bank and the team bank, side by side. Fix one service, and the next service with the same failure gets the rule.

5/ Write-up: [ARTICLE URL]
Code: https://github.com/pvsaravanan/precedent
Hindsight: https://github.com/vectorize-io/hindsight
```

## Reddit (link post to r/aiagents, r/llmdevs, r/aimemory or r/sideproject)

Title: `Same alert, same agent, two memory banks: what Hindsight changed for on-call triage`

Link: `[ARTICLE URL]`
