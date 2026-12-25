# SecondLook

Paste a suspicious message or add a screenshot, see the red flags and what to do next. Built for parents and grandparents.

## Run

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
export ANTHROPIC_API_KEY=your-key
.venv/bin/python app.py
```

Open http://127.0.0.1:5000.

## Test

```sh
.venv/bin/python -m unittest
```

Tests do not need an API key. SecondLook can make mistakes: "No red flags found" does not mean a message is safe.
