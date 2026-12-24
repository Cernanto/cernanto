The function that was called: {{function}}

{{words}}

Its arguments, as JSON under their names:

{{arguments}}

Reply with one JSON object and nothing else. When the work is done: {"outcome": "answer", "answer": <the function's answer>}. When it cannot be done as the function allows: {"outcome": "failed", "failed": {"message": "<why, in plain words>"}}, with a "status" or a "kind" beside the message where the function's own words name one for that failure. The function's answer has this JSON Schema:

{{schema}}
