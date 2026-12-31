# 4 · When should I use a loop?

A customer can upload a photo at home. The same upload fails in two offices. Where would you look first?

The invoice desk knew exactly which numbers to compare. Here, the next question depends on what you find. A **loop** lets a model choose which records to read next.

## 1. What can the investigator do?

Install the IT desk and open the Map. Find the investigator and its connection to the incident records.

```
$ cernanto deploy examples/workflows/it-desk
$ cernanto map examples/workflows/incident-investigation
```

The desk checks the file size in code. If the file fits, it asks the investigator for help. The investigator can read tickets and search the records. It has no tool to change a setting or contact the customer.

## 2. Follow the evidence

Run the desk on practice ticket **IT-42**. On your own platform the investigation uses your coding assistant. The browser replays a sample investigation.

<!-- lab manual: runs an investigation with your coding assistant -->

```
$ cernanto call examples/workflows/it-desk triage ticketId=IT-42
```

> Read **Findings → Cause**. Which gateway did the two offices share? What changed two minutes before the first rejection?

Open [the investigation in Trace](#/agents/examples/workflows/incident-investigation?tab=trace). Check the routing map **N8** and change history **C18**. Both offices used gateway G2. Its upload limit dropped to 1 MiB. At home the customer used G5.

An engineer can verify the finding before changing anything. To follow a different trail, try ticket `IT-43` in the same cell.

---

What happens when the agent can issue a refund and the server crashes just after it pays?

**[Continue to 5 · The broken mugs](damages.md)**
