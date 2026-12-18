# The sandbox's mail

A wait that wakes on a mail from the outside world, in the fictional company the workflows run against.

Acme Ledgers is eleven people in Berlin, a storefront and a ledger. Its mailboxes are one agent, `examples/sandbox/inbox`, which keeps mail the way a mail provider would.

```
$ cernanto deploy examples/sandbox/inbox
$ cernanto call examples/sandbox/inbox listMailboxes
[{"name":"default","address":"office@acmeledgers.example","displayName":"Acme Ledgers"},{"name":"billing","address":"billing@acmeledgers.example","displayName":"Acme Ledgers Billing"}]
```

The first call below waits for a mail with an attachment in the billing mailbox, and stays open. The second delivers one: the mail is [HK-77812.json](data/HK-77812.json) and its attachment the invoice [HK-77812.pdf](data/HK-77812.pdf). The wait then answers with that mail.

```
$ cernanto call examples/sandbox/inbox waitForMail account=billing hasAttachment:=true
                                                        # parks here
$ cernanto call examples/sandbox/inbox deliverMail address=billing@acmeledgers.example --file mail=notebooks/data/HK-77812.json --file mail.attachments.0=notebooks/data/HK-77812.pdf
"<73300549-df44-4dd5-a23f-9146a083acf0@hafenkaffee.example>"
$                                                       # the wait answers the mail, its attachment included
```

Open the PDF above and compare its name with the attachment in the waiting call’s answer. Which call supplied the file, and which one received it? The inbox is a service. Both calls reach the same memory, so one can wake the other.

```
$ cernanto trace examples/sandbox/inbox
```

Read [which agents can hold a wait](https://cernanto.com/docs/waiting#which-kind-holds-a-wait) or return to [Welcome](index.md).
