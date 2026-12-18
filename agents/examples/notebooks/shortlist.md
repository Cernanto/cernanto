# Shortlist: choose from a list, best first

A decision does not have to write anything. Shortlist is handed a question and some help articles, and answers which articles answer the question, best first. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/shortlist
```

## 2. Read its source

It asks for two things over one list: "the articles that answer the question, best first and at most three", and "the one article the answer should come from".

```
$ cernanto source examples/basics/shortlist
```

## 3. Hand it a question and four articles

Two articles describe password resets. Which one would you use to answer the question?

```
$ cernanto call examples/basics/shortlist shortlist question="How do I reset my password?" articles:='[{"title":"Resetting your password from the sign-in page","text":"Click Forgot password under the sign-in form and follow the mail."},{"title":"Changing your billing address","text":"Open Billing, then Address, and save."},{"title":"Password reset by email link, step by step","text":"We mail a link that opens a page where you type a new password twice."},{"title":"Shipping times by region","text":"Two days in the EU, five elsewhere."}]'
```

Now change only `question` to “How do I cancel my subscription?” and run the cell again. None of the four articles covers cancellation. Look for an empty shortlist and `article: null`. [How decisions over a list work](https://cernanto.com/docs/judgments#what-a-model-can-be-asked)

## What this shows

- **Nothing is written.** The answer is the caller's own articles, chosen and put in order.
- **One filter supplies both answers.** `decideFilter` returns the matching articles best first. The code takes the first item when there is one.
- **The answer keeps the list's own shape.** What comes back is the articles as they were handed over, so the caller needs no parsing.

## Where to go next

- [The compiled code](#/agents/examples/basics/shortlist?tab=code) shows where the list is limited to three articles.
- [Examples](index.md) is the list of every example, with what each one shows.
