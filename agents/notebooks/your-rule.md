# 14 · Which bills need approval?

A coffee bill is €150 over budget. Your manager changes “at least €150” to “more than €150”. Who reviews that exact bill now?

## 1. Try the original rule

You’ll deploy two versions of `practice/reviewer`. Use a practice namespace where that name is free. On your own platform, compiling each version uses your coding assistant and may take a few minutes.

We measure the difference in cents. **15000** is €150. Find the expected answer for that amount under **Tests**, then deploy the rule.

```
$ cernanto deploy practice/reviewer --instructions 'Let reviewerFor take one number called extraCents. Answer “manager” for an overcharge of at least €150 and “buyer” for anything smaller.' --tests 'Call reviewerFor with extraCents of 14999, 15000 and 15001. Expect “buyer”, “manager” and “manager” respectively.'
$ cernanto call practice/reviewer reviewerFor extraCents:=15000
```

> **Manager.** Keep this first answer on the page.

## 2. Change the boundary

Below, the rule now says **more than**. Look at the three expected answers. Which one changed?

Deploy this version under the same ID and give it the same bill.

```
$ cernanto deploy practice/reviewer --instructions 'Let reviewerFor take one number called extraCents. Answer “manager” for an overcharge of more than €150 and “buyer” for anything smaller.' --tests 'Call reviewerFor with extraCents of 14999, 15000 and 15001. Expect “buyer”, “buyer” and “manager” respectively.'
$ cernanto call practice/reviewer reviewerFor extraCents:=15000
```

> **Buyer.** You changed the program behind the same function. Both call cells now reach the revised version when you run them again.

## 3. Try one cent on either side

Change **extraCents** in the second call. Check your results against both sets of tests.

| Extra cents | At least €150 | More than €150 |
| ----------: | ------------- | -------------- |
|       14999 | buyer         | buyer          |
|       15000 | manager       | buyer          |
|       15001 | manager       | manager        |

Only the middle row changes. Find the strict comparison in the compiled code and the test that protects it.

```
$ cernanto compiled practice/reviewer
$ cernanto tests practice/reviewer
```

To follow a bill through purchasing, [return to the project menu](menu.md) and choose **Try the solutions**.

**[Continue to 15 · Ask for the same refund twice](refund-desk.md)**
