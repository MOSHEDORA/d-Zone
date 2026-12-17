# D-Zone Python ML & Agent Engine (`python_ml`)

Standalone Python 3 Machine Learning & Agentic Helper package for D-Zone Full-Stack Marketplace.
Uses pure Python 3 standard library modules (zero external pip installs required) so it runs seamlessly both locally on Windows/macOS/Linux and inside the Render Docker container.

## Modules
- `nb_classifier.py`: Online Multinomial Naive Bayes classifier, rule trainer, sentiment analyzer, and persistent JSON weights store (`data/model_state.json`).
- `url_extractor.py`: SSRF-safe public HTML / OpenGraph / Twitter Card / JSON-LD / `<img>` extractor capable of downloading up to 6 verified product images (`image/jpeg`, `image/png`, `image/webp`) as base64 payloads while training the Naive Bayes weights.
- `intake_agent.py`: Conversational multi-domain intake agent (`product`, `service`, `employee`, `finance`), smart NLP search, and service partner application generator.
- `dzone_ml_engine.py`: JSON-over-stdin/stdout entrypoint invoked cleanly by Spring Boot (`PythonMlBridge.java`) or directly from CLI.

## CLI Quick Test
```bash
python python_ml/dzone_ml_engine.py <<< '{"action":"status"}'
```
