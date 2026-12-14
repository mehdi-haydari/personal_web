# Beyond the Prototype: Rethinking the Architecture of an AI Voice Assistant

*Lessons in structured extraction, context management, deterministic workflows, and AI evaluation.*

## Introduction

Building an application with a large language model is becoming increasingly accessible. Understanding whether the resulting application is architecturally sound is a different challenge.

As a software engineer with a background in backend development and enterprise integrations, I wanted to explore how AI could be incorporated into a conventional business workflow.

Anuxti was one of my first attempts.

With the help of AI coding tools, I developed a local Turkish-language voice assistant prototype for a real estate agency. It could listen to callers, extract information, search property listings, ask follow-up questions, and prepare simulated callback requests.

The prototype worked under certain conditions. However, getting something to work did not necessarily mean I understood all the architectural decisions behind it.

When I revisited the project with a better understanding of applied AI, I discovered several limitations in its context management, retrieval strategy, conversation flow, and evaluation infrastructure.

This article is a retrospective examination of those decisions, what I learned from them, and how I would approach the same problem today.

---

## 1. Understanding the actual business problem

Imagine a real estate agency with approximately 50 consultants. Each consultant manages a portfolio of properties available for sale or rent.

Potential customers discover these properties through online platforms such as Sahibinden or physical advertisements placed around neighborhoods.

When a customer calls the agency, they may not remember the listing number. Instead, they might remember the neighborhood, the apartment's floor, the number of rooms, or part of the consultant's name.

The agency needs to identify the property and connect the customer with the appropriate consultant.

Anuxti was designed around three possible outcomes:

- If the property is identified, notify the responsible consultant with the customer's contact information and property details.
- If only the consultant is identified, forward the available information to that consultant.
- If neither can be identified, forward the collected information to a human assistant.

An important distinction is that Anuxti is not a property recommendation engine. Its purpose is to identify a property the caller has already encountered.

This distinction influences almost every architectural decision.

The objective is not to maximize conversational intelligence. It is to identify the appropriate person or property quickly enough to provide a useful customer experience.

A technically sophisticated system that frustrates callers with excessive questions would not necessarily be a successful solution.

## 2. The original architecture

The prototype consists of several components:

- Whisper for speech-to-text.
- A local Qwen model running through llama.cpp.
- FastAPI services for AI-related operations.
- A React and TypeScript application responsible for property matching and conversation logic.
- Optional FreyaTTS for speech generation.
- DeepEval for simulated conversation evaluation.

The original workflow can be represented as follows:

```mermaid
flowchart TD
    A[Caller audio] --> B[Whisper STT]
    B --> C[Qwen information extraction]
    C --> D[JSON parsing]
    D --> E[Exact property filtering]
    E --> F[Candidate ranking]
    F --> G[Rule-based conversation controller]
    G --> H[Response templates]
    H --> I[Optional TTS]
    I --> J[Caller]
```

The large language model does not control the entire conversation.

Instead, it has a narrowly defined responsibility: extracting structured information from natural-language statements.

Property retrieval, ranking, follow-up question selection, property confirmation, and response generation are handled through conventional application logic.

This separation is one of the architectural decisions I would preserve.

The current implementation is a browser-based prototype using fictional property listings. It is not connected to telephone infrastructure, a real agency database, or an actual notification service. Callback delivery is simulated.

## 3. Separating probabilistic and deterministic responsibilities

One of the most important lessons from this project was understanding where an LLM provides value and where conventional code is more appropriate.

Natural language is inherently ambiguous. A caller might say:

> Kadıköy'de Sahibinden'de gördüğüm bir daire vardı. Sanırım üçüncü kattaydı.

A conventional application would struggle to interpret every possible variation of such a statement without extensive language-specific rules.

An LLM can transform the statement into structured information:

```json
{
  "discovery_channel": "sahibinden",
  "location": "Kadıköy",
  "property_type": "daire",
  "floor_number": 3
}
```

This simplified example illustrates the extraction concept. The actual implementation requires additional fields.

Once the information has been extracted, searching structured property records does not necessarily require an LLM.

Conventional filtering and ranking provide several benefits:

- Predictable execution.
- Lower computational cost.
- Easier testing and debugging.
- Explicit control over business rules.
- Reduced opportunities for fabricated property information.

The resulting architecture combines probabilistic language understanding with deterministic application behavior.

The important lesson is that an AI-powered application does not need to delegate every decision to AI.

The LLM should be introduced where its capabilities provide a meaningful advantage over conventional software.

## 4. Structured outputs are not enough

The original extraction request included three important elements:

- System instructions describing how to interpret caller statements.
- Conversation information to process.
- A JSON Schema describing the expected output.

The system prompt instructed the model to extract only explicitly stated information and avoid guessing.

The schema defined required fields, permitted data types, enumerations, nullable values, and length restrictions.

For example:

```json
{
  "floor_number": {
    "type": ["integer", "null"]
  },
  "transaction_type": {
    "type": ["string", "null"],
    "enum": ["satılık", "kiralık", null]
  }
}
```

However, the application currently checks whether the response is valid JSON without independently verifying its complete schema.

This exposed an important distinction between four separate responsibilities.

| Layer | Responsibility |
|---|---|
| Prompt engineering | Describe the desired behavior. |
| Structured outputs | Define and potentially constrain the generated structure. |
| Schema validation | Verify that the returned structure complies with the contract. |
| Semantic evaluation | Determine whether the returned information is actually correct. |

Suppose the caller says that the property is on the third floor.

The model returns:

```json
{
  "floor_number": 5
}
```

The response can comply with the JSON Schema while still being factually incorrect.

Conversely, a response containing `"third"` may express the correct meaning but violate the expected integer type.

Schema validity and semantic correctness are different properties.

In a revised architecture, I would introduce independent runtime schema validation using Pydantic or a JSON Schema validation library.

I would also maintain a shared schema definition where possible, rather than manually maintaining separate contracts for model generation and application validation.

Provider-side structured generation and backend validation are complementary. The first constrains generation when supported; the second protects the application boundary.

Neither guarantees that the model correctly interpreted the caller.

## 5. Schema design is part of application design

Another issue I discovered was that several extraction fields accepted unrestricted strings even though their possible values were known by the business.

For example, the property type could be returned as:

- `daire`
- `apartman dairesi`
- `apartment`
- `konut`

These values may have similar meanings but behave differently during exact filtering.

If the property portfolio supports a known set of categories, the output schema should reflect those categories.

An illustrative improvement would be:

```json
{
  "property_type": {
    "type": ["string", "null"],
    "enum": ["daire", "villa", "arsa", "ofis", null]
  }
}
```

The actual enumeration should be derived from the application's supported property types.

I also reconsidered how missing information was represented.

In the original schema, every field was required, while many fields accepted null values.

This is appropriate for full information extraction, where the model returns a complete snapshot of its understanding.

However, it becomes less appropriate when the objective is to update an existing conversation state.

A missing field, an unknown value, and an explicitly removed value may represent three different situations.

The schema should express these differences instead of leaving the backend to guess what the model intended.

## 6. The limitations of full-history context management

The original implementation sends the caller's previous messages to the LLM on subsequent requests.

This approach is straightforward and preserves previous caller statements.

However, it introduces two problems.

### Context completeness

Consider this conversation:

**Caller:** Kadıköy'de bir daire gördüm.

**Assistant:** Satılık mıydı?

**Caller:** Evet.

If only the caller's statements are provided to the model, it receives:

> Kadıköy'de bir daire gördüm. Evet.

The final statement cannot be interpreted reliably without knowing the assistant's question.

Sending conversation history does not necessarily mean that we are sending sufficient context.

However, including assistant statements introduces another challenge. The model must distinguish between facts confirmed by the caller and suggestions introduced by the assistant.

For example, the assistant asking whether a property has two bedrooms does not establish that it actually has two bedrooms.

The system instructions and state representation need to preserve that distinction.

### Context growth

As a conversation progresses, repeatedly transmitting the full history increases input size.

Assume that each caller message contains 100 tokens.

After ten requests, the accumulated conversation input would be:

| Request | Conversation tokens sent |
|---|---:|
| 1 | 100 |
| 2 | 200 |
| 3 | 300 |
| 5 | 500 |
| 10 | 1,000 |

Across all ten requests, the application transmits 5,500 conversation tokens, despite the caller having supplied only 1,000 unique tokens.

This excludes system instructions, formatting overhead, and generated output.

For a local model, there may be no per-token API charge, but processing still consumes computational resources and memory.

Longer contexts can affect latency and the number of concurrent conversations the infrastructure can support.

## 7. Hybrid context and incremental state updates

For a narrowly scoped application like Anuxti, I would investigate hybrid context management.

Instead of repeatedly asking the model to reconstruct everything the caller has said, the application could maintain structured state and provide recent conversational context.

For example:

```json
{
  "current_state": {
    "location": "Kadıköy",
    "property_type": "daire",
    "room_count": "2+1",
    "floor_number": null
  },
  "recent_conversation": [
    {
      "role": "assistant",
      "content": "Kaçıncı kattaydı?"
    },
    {
      "role": "caller",
      "content": "Üçüncü katta."
    }
  ]
}
```

The model could then propose an incremental update:

```json
{
  "floor_number": 3
}
```

Rather than replacing the entire state, the application validates the proposed changes and merges them into the existing state.

This resembles the difference between PUT and PATCH in conventional REST APIs.

The approach could reduce unwanted changes to previously extracted information and make context size more manageable.

However, it introduces additional complexity.

If the model incorrectly extracts a location during an early conversation turn, that mistake may persist in subsequent structured states.

With full-history extraction, the model has another opportunity to interpret the original statement. With incremental state, the incorrect interpretation may become established context.

This is a form of error propagation.

One possible mitigation is retaining supporting evidence alongside extracted information.

```json
{
  "location": {
    "value": "Kadıköy",
    "evidence": "Kadıköy'de bir daire gördüm."
  }
}
```

This preserves information about where an extracted value originated, a concept commonly referred to as data provenance.

The application can retain the original transcript separately for debugging and evaluation.

Hybrid context management should not automatically be considered superior. Its benefits must be evaluated against information loss, error propagation, implementation complexity, and actual conversation length.

## 8. How inference caching changes the trade-off

Initially, I considered reducing the prompt size primarily to reduce repeated LLM computation.

Understanding inference caching added another dimension to that decision.

During inference, models calculate internal representations associated with tokens. KV caching allows previously calculated key and value vectors to be reused instead of recalculating them during each generation step.

Some inference engines also support prefix caching across requests.

Consider a 300-token system prompt followed by increasingly long conversation history.

| Request | Input tokens | Fresh tokens with ideal prefix reuse |
|---|---:|---:|
| 1 | 400 | 400 |
| 2 | 500 | 100 |
| 3 | 600 | 100 |

Under ideal conditions, unchanged prefixes can reuse previously calculated representations.

This does not mean that the application sends fewer tokens or that the complete inference operation becomes proportionally faster. New tokens still attend to previous context, and output generation requires additional computation.

It also introduces a memory trade-off because cached representations occupy resources.

Three concepts need to remain separate:

- Response caching stores previously generated answers.
- Prefix caching reuses computations for matching prompt prefixes.
- Context management determines which information is available to the model.

The actual prefix-cache behavior of Anuxti's llama.cpp configuration has not been verified.

Consequently, I cannot claim that caching currently improves its performance.

What I learned is that a larger context is not always equivalent to proportionally more fresh computation. Before replacing a simple full-history architecture with a more complex state-management system, I would measure actual inference behavior, cache reuse, memory consumption, and end-to-end latency.

## 9. Exact filtering and retrieval failure

The original property retrieval implementation searches structured records stored in a JSON file.

It applies exact filtering and uses weighted scores to rank remaining candidates.

This is appropriate for a prototype with a small, structured portfolio.

However, exact filtering introduces a significant limitation: an incorrect field may eliminate the correct property completely.

Imagine the property has these attributes:

```json
{
  "location": "Kadıköy",
  "room_count": "2+1",
  "floor_number": 3
}
```

If the caller misremembers the floor or the model extracts the wrong value, the search might use:

```json
{
  "location": "Kadıköy",
  "room_count": "2+1",
  "floor_number": 4
}
```

Exact filtering returns no results.

Adding another search criterion cannot recover the property unless an existing criterion is corrected or relaxed.

In the existing implementation, Anuxti generally asks for another clue when no candidates remain. It does not automatically relax the filters.

A wording bug also allows the application to suggest that possible listings remain even when the candidate list is empty.

Interestingly, this is not an AI hallucination. It is a conventional application logic bug.

An ordinary deterministic test can detect it without involving an LLM evaluator.

### Hard and soft constraints

In a revised retrieval strategy, I would distinguish between hard and soft constraints.

A valid listing number is a strong identifier and should not be silently replaced by an approximate match.

Transaction type and location may also require stronger verification before being relaxed.

Room count and floor information could be treated more flexibly when no exact matches exist, because callers may misremember them.

The actual classification should reflect the agency's data and business requirements.

A possible retrieval workflow would be:

1. Normalize input values.
2. Apply exact filters.
3. If no candidates remain, relax selected soft constraints.
4. Rank potential matches.
5. Identify conflicting attributes.
6. Ask the caller a targeted clarification question.
7. Escalate to a human if identification remains unsuccessful.

This does not require vector search or RAG by default.

For structured property data, conventional retrieval remains a strong starting point.

## 10. A unique match is not necessarily a reliable match

Another limitation is treating the existence of exactly one result as sufficient evidence that the correct property has been identified.

Consider two situations:

| Evidence | Situation A | Situation B |
|---|---|---|
| Location | Kadıköy | Kadıköy |
| Room count | Unknown | 2+1 |
| Floor | Unknown | 3 |
| Listing number | Unknown | Known and matched |
| Remaining candidates | 1 | 1 |

Both searches produce one candidate, but the quality of the supporting evidence differs significantly.

The number of remaining candidates is not a complete measure of confidence.

The same principle applies to consultant identification.

Suppose fuzzy matching produces two hypothetical results.

| Consultant | Search A | Search B |
|---|---:|---:|
| Mehmet Yılmaz | 95 | 95 |
| Mehmet Kaya | 60 | 93 |

The highest score is identical, but the second search is considerably more ambiguous.

A similarity threshold determines whether a candidate is sufficiently similar. A score margin helps determine whether the leading candidate is clearly distinguishable from competing candidates.

Neither score should be interpreted directly as a probability of correctness.

For Anuxti, I would investigate normalization, exact matching, and fuzzy matching in that order.

Tools such as RapidFuzz or PostgreSQL's trigram similarity extension could support this approach, depending on how the portfolio is stored.

Thresholds should be established through evaluation rather than chosen arbitrarily.

## 11. Asking better questions instead of more questions

The most interesting architectural limitation was not information extraction itself. It was choosing the next question.

In the original implementation, the LLM extracts information, while the application selects follow-up questions according to its own rules.

This is fast and predictable, but it can result in questions that collect missing information without meaningfully narrowing the candidate list.

Suppose three properties remain after filtering:

| Attribute | Property A | Property B | Property C |
|---|---|---|---|
| Location | Kadıköy | Kadıköy | Kadıköy |
| Rooms | 2+1 | 2+1 | 2+1 |
| Floor | 3 | 5 | 3 |
| Consultant | Mehmet | Mehmet | Ahmet |

Asking about location or room count provides little additional value because these attributes are identical across all candidates.

Asking about the floor or consultant could reduce the number of candidates.

This is a question-selection problem.

A deterministic implementation could inspect the remaining candidates and identify attributes that distinguish them.

A more advanced approach could estimate the expected reduction in uncertainty using information gain, while considering whether the caller is likely to remember the requested detail.

Alternatively, an LLM could receive a compact summary of the candidate set:

```json
{
  "candidate_count": 3,
  "common_attributes": {
    "location": "Kadıköy",
    "room_count": "2+1"
  },
  "distinguishing_attributes": {
    "floor_number": [3, 5],
    "consultant_name": ["Mehmet", "Ahmet"]
  }
}
```

The model could then suggest an appropriate clarification question.

This avoids sending the entire property portfolio to the model.

However, generating a question after extracting information and retrieving candidates may require a second sequential LLM call.

For a voice application already experiencing latency problems, that is a meaningful trade-off.

My preferred direction would be a hybrid strategy:

- Use predefined responses for standard situations.
- Use deterministic question selection when candidate differences are straightforward.
- Introduce selective LLM-generated questions when conventional logic is insufficient.

The system should progress toward identifying the correct property, not simply toward completing every field in a schema.

## 12. Reliability, retries, and human escalation

AI components introduce failure modes that conventional software also needs to manage.

A model may return an incomplete response, violate a schema, misunderstand a request, or fail to respond within the expected time.

I would introduce a bounded retry strategy for responses that cannot be processed safely.

The application should consider its remaining latency budget before retrying.

If another attempt is not appropriate, it should preserve the previously accepted state and choose a graceful fallback.

A library such as Tenacity could help implement retry policies, although application-level timeouts and business rules would still be necessary.

Semantic errors are more difficult.

Several approaches are possible:

| Technique | Limitation |
|---|---|
| Deterministic verification | Natural-language rules can become difficult to maintain. |
| Evidence-based extraction | Valid evidence does not necessarily prove that its interpretation is correct. |
| Synchronous LLM verification | Adds another inference operation and potential latency. |
| Caller confirmation | Adds conversation turns and may frustrate callers. |

For Anuxti, I would avoid adding a synchronous LLM judge to every extraction request without clear evidence that the benefits justify the cost.

Instead, I would consider selective deterministic checks and confirmation at important business decision points.

For example, the system could confirm the identified property before preparing a callback request, rather than asking the caller to confirm every extracted field individually.

When neither the property nor the consultant can be identified after reasonable clarification and retrieval attempts, the appropriate outcome is human escalation.

A successful business workflow does not always require the AI component to resolve the entire problem independently.

## 13. The proposed revised architecture

The revised architecture would preserve conventional retrieval and business logic while giving the AI component more useful context.

```mermaid
flowchart TD
    A[Caller audio] --> B[Speech recognition]
    B --> C[Structured state and recent messages]
    C --> D[LLM proposes incremental updates]
    D --> E[Runtime schema validation]
    E --> F{Valid response?}
    F -->|No| G[Bounded retry or fallback]
    G --> E
    F -->|Yes| H[Apply validated updates]
    H --> I[Exact filtering and candidate ranking]
    I --> J{Reliable match?}
    J -->|Yes| K[Caller confirmation]
    J -->|No| L[Filter relaxation and candidate analysis]
    L --> M{Useful clarification available?}
    M -->|Yes| N[Select next question]
    M -->|No| O[Human escalation]
    N --> P[Template or selective LLM response]
    P --> Q[Speech generation]
    Q --> A
    K --> R[Prepare callback request]
```

This diagram represents a proposed design, not the current implementation.

It also simplifies several unresolved details, including retry termination, consultant-only matching, and the final callback delivery mechanism.

The major architectural changes would be:

- Explicit runtime validation.
- Incremental state updates.
- More complete conversational context.
- Retrieval-aware question selection.
- Selective use of additional LLM calls.
- Explicit fallback and human escalation paths.

I would introduce these changes incrementally rather than rebuilding the entire system at once.

## 14. Evaluating an AI application

One of the most valuable parts of the project was developing an evaluation pipeline.

Traditional automated testing remains essential, but an AI-powered conversation introduces behaviors that cannot always be evaluated through exact string comparisons.

Anuxti's existing evaluation system simulates entire text conversations.

Each scenario defines:

- A starting caller message.
- Information known by the caller.
- Rules describing caller behavior.
- Expected outcomes.
- Forbidden outcomes.

A local caller simulator responds to Anuxti's actual messages.

The evaluation runner uses the real conversation controller, Qwen extraction service, and portfolio service.

It then combines deterministic checks with a custom LLM judge.

Deterministic checks inspect selected business outcomes, such as the identified listing, consultant, caller details, and callback state.

The custom judge evaluates qualities such as grounding, continuity, question choice, respect for the caller, and clarity.

The judge assigns scores from zero to two for applicable criteria and is instructed to provide evidence from the conversation.

DeepEval provides the evaluation framework, while the scoring criteria and judge workflow are custom implementations.

This is not an evaluation of the complete voice application. Speech recognition, speech generation, browser behavior, and real telephone interactions are outside its current scope.

## 15. Schema validation, deterministic evaluation, and semantic evaluation

Developing the evaluation system helped me understand three different responsibilities.

Schema validation verifies whether an output is structurally acceptable.

Deterministic evaluation compares an actual result against a known expected result.

Semantic evaluation assesses qualities that cannot easily be expressed through exact assertions.

Suppose the expected extraction is:

```json
{
  "floor_number": 3
}
```

An output containing the integer five can pass schema validation but fail deterministic evaluation.

When evaluating whether a follow-up question is helpful, however, multiple different responses could be acceptable.

This is where an LLM judge can be useful.

My preferred testing strategy would combine several levels:

| Level | Purpose |
|---|---|
| Component evaluation | Independently evaluate LLM extraction accuracy. |
| Conventional unit tests | Validate filtering, ranking, and business rules. |
| Integration tests | Verify interactions between extraction and application logic. |
| End-to-end conversation evaluation | Measure complete business outcomes. |
| Voice pipeline evaluation | Measure speech recognition, speech output, and user-facing latency. |

End-to-end evaluation indicates whether the system succeeds.

Component and integration tests help identify why it fails.

## 16. When the test infrastructure itself is unreliable

The current evaluation system has an important limitation: it uses an LLM-based simulator to generate caller responses.

The simulator provides flexibility because the order of follow-up questions may vary.

However, it may also introduce information inconsistent with the predefined scenario.

Suppose a scenario establishes that a property is on the third floor.

If the caller simulator responds that it is on the fifth floor, Anuxti may fail to identify the expected property despite behaving correctly according to the information it received.

The evaluation failure is then caused by the simulator rather than the application.

This is a problem of test validity.

One proposed improvement is constrained simulation.

Instead of allowing the simulator to generate factual answers freely, it could identify which information is being requested:

```json
{
  "requested_field": "floor_number"
}
```

The evaluation runner could retrieve the correct value from the scenario and construct a controlled response.

The simulator would still be capable of misunderstanding a question, but the factual content would be more tightly controlled.

This approach sacrifices some conversational realism in exchange for more reproducible and trustworthy test inputs.

A combination of controlled and free-form simulation may eventually be more useful than either approach alone.

### Reporting invalid evaluations

An evaluation report should distinguish application failures from invalid test executions.

For example, if a hypothetical test run contains 100 conversations, with 85 successes, five application failures, and ten invalid simulator runs, the success rate among valid runs is 94.4%.

However, the 10% invalid-run rate must also be reported.

Otherwise, the evaluation could present an overly optimistic picture of reliability.

These numbers are illustrative, not actual Anuxti results.

Anuxti's three recent evaluation runs were excluded because of simulator or evaluation issues. Therefore, I cannot currently report a validated success rate.

Establishing a trustworthy baseline is more important than reporting an impressive number.

## 17. Can an LLM judge be trusted?

Using an LLM to evaluate another AI system introduces another probabilistic component.

A judge may be inconsistent, overly generous, sensitive to prompt wording, or unable to distinguish between minor and critical failures.

Its reliability should therefore be evaluated independently.

The starting point is an explicit evaluation rubric.

For example, question quality could be scored according to the following criteria:

| Score | Definition |
|---|---|
| 0 | The question is irrelevant or unnecessarily repeats known information. |
| 1 | The question is relevant but provides limited progress. |
| 2 | The question meaningfully advances property identification. |

A clear rubric helps both human evaluators and the model interpret quality consistently.

The next step is comparing judge scores against human-assigned scores.

Several metrics can help quantify agreement:

- Exact agreement rate.
- Mean absolute error.
- Weighted Cohen's kappa.
- Frequency of critical failures incorrectly classified as acceptable.

Human disagreement must also be considered.

If two human evaluators consistently disagree, the problem may be an ambiguous rubric rather than an inadequate judge model.

Judge calibration can involve refining scoring criteria, improving instructions, and providing examples of correctly evaluated conversations.

Providing examples in the prompt is few-shot prompting, not additional model training.

The current Anuxti judge has not been calibrated against a human-annotated dataset.

Its scores should therefore be treated as preliminary indicators rather than authoritative measurements of conversation quality.

## 18. Avoiding evaluation overfitting

Repeatedly improving a system using the same test scenarios can produce misleading results.

The system may become increasingly effective at handling familiar examples without improving its performance on unseen situations.

The same problem applies to the LLM judge.

An evaluation strategy should distinguish between:

| Dataset | Purpose |
|---|---|
| Development | Investigate failures and improve the system. |
| Validation | Compare different configurations and select improvements. |
| Holdout test | Measure performance on previously unseen examples. |

Once holdout failures are examined and used to modify the system, those examples are no longer untouched evaluation data.

They may still be valuable regression tests, but a new independent holdout set is needed for a fresh estimate of generalization.

Anuxti currently contains only five easy scenarios.

The existing dataset is a useful starting point, but it cannot support broad conclusions about reliability.

I would expand coverage progressively across standard conversations, incomplete information, incorrect clues, ambiguous matches, corrections, consultant-only matches, failed retrieval, and human escalation.

Scenario diversity is more important than simply increasing the number of similar test cases.

## 19. Measuring business impact rather than accuracy alone

Not all errors have equal consequences.

An unnecessary follow-up question may slightly inconvenience a caller.

Identifying the wrong property, notifying the wrong consultant, or preparing a callback with incorrect contact information can have more serious operational consequences.

An evaluation strategy should distinguish between three related concepts:

- Acceptance criteria define what the system must achieve.
- Evaluation metrics quantify its performance.
- Release gates determine whether a version is acceptable for deployment.

For example, a business requirement could state that the system must never fabricate property records.

A corresponding metric could measure the frequency of fabricated property references in the evaluation dataset.

A release gate could block deployment when such a failure is observed in critical test scenarios.

Passing that gate would not guarantee that the error can never occur in production, but it provides a measurable engineering control.

Similarly, latency requirements should be derived from actual customer expectations and measured across the complete voice pipeline.

A higher aggregate evaluation score is not necessarily an improvement if the new version introduces more severe failures.

## 20. Observability and continuous evaluation

The current prototype does not have an established continuous evaluation process.

However, a production-oriented version would need mechanisms for understanding both operational behavior and AI quality.

Observability would help answer questions such as:

- Which component contributes most to response latency?
- What information was provided to the model?
- Which fields were extracted?
- How did the candidate list change?
- Why was a particular question selected?
- Why did the conversation fail?

Evaluation would then help determine whether those behaviors were correct or acceptable.

These are related but distinct responsibilities.

Tools such as OpenTelemetry, Langfuse, or Arize Phoenix could help capture and inspect relevant traces, depending on the final infrastructure.

A continuous evaluation process could follow this cycle:

```mermaid
flowchart TD
    A[Deploy application] --> B[Observe real interactions]
    B --> C[Evaluate outcomes]
    C --> D[Review failures]
    D --> E[Add regression scenarios]
    E --> F[Improve system]
    F --> G[Run evaluation suite]
    G --> A
```

Production conversations could provide valuable evaluation examples, provided that the organization has appropriate authorization and privacy controls.

Personal information should not be copied indiscriminately into logs or test datasets.

The objective is to establish a feedback loop through which discovered failures inform future development.

## 21. What I would prioritize next

If I resumed development of Anuxti today, I would not immediately introduce an agent framework, vector database, or more powerful LLM.

I would first establish a trustworthy evaluation baseline by addressing simulator reliability and expanding scenario coverage.

I would introduce independent runtime schema validation and component-level extraction tests.

I would also measure the latency of speech recognition, LLM inference, property retrieval, and speech generation separately.

Only after understanding the actual bottlenecks would I introduce more complex context management or additional LLM calls.

I would then improve retrieval fallbacks, candidate-aware question selection, and human escalation.

This order reflects an important change in my approach to AI engineering.

Instead of selecting technologies and then finding problems for them to solve, I would identify measurable limitations and choose the simplest appropriate solution.

## Conclusion

Anuxti started as an experiment in building a Turkish-language voice assistant.

Revisiting the project turned it into a broader lesson in applied AI architecture.

The most valuable discoveries were not about finding a better model or adopting a new framework. They were about understanding the boundaries between AI and conventional software.

An LLM can interpret ambiguous natural language, but the application still needs to manage state, enforce contracts, execute business rules, retrieve reliable data, recover from failures, and evaluate outcomes.

Caching may reduce computation, but it does not replace context management.

Structured outputs may improve consistency, but they do not guarantee correctness.

An LLM judge may evaluate conversational qualities, but its own reliability must be established.

A successful prototype demonstrates that a solution is possible. A reliable application requires evidence that the solution behaves acceptably under realistic conditions.

For me, this is one of the central challenges of applied AI engineering: not simply making a model perform a task, but designing a complete system around its capabilities, limitations, and uncertainty.

Anuxti remains a prototype, and the architectural improvements described here remain proposals rather than validated results.

Nevertheless, examining those limitations has been as valuable to my engineering development as building the original application.
