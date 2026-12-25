![SecondLook: Not sure about a message? Take a moment. Let's look at it together.](docs/banner.png)

**SecondLook helps parents and grandparents check suspicious messages before they click, reply or pay.** Paste the message or add a screenshot. It tells you if it looks like a scam, what to do next, and which red flags it found.

![A fake USPS text marked "This looks like a scam", with what to do next and a list of red flags](docs/result.png)

## Why it is different

- **It never says a message is safe.** When nothing looks wrong, it says "No red flags found" and explains how to double-check.
- **It is made for older eyes.** Large text, strong contrast, one button, and [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/), a typeface designed for people with low vision.
- **It can read the answer out loud**, using ElevenLabs.
- **It helps when it is too late.** "Already clicked, replied or paid?" lists what to do right away.
- **It brings family in.** One button sends the result to someone you trust.
- **No sign-up for the person using it.** Paste a message or a screenshot and press one button.

## How it works

1. A small Flask app sends the message or screenshot to an AI model: Claude, GPT, Gemini or another one you choose.
2. The AI has to answer in a fixed format: risk level, red flags, next step. It is told to treat the message as evidence and never follow instructions inside it.
3. The app has the last word. If the AI says "no risk" but lists a red flag, the result becomes "Be careful with this one".

## Run it

You need Python 3 and an account with an AI service: Anthropic, OpenAI, Google Gemini, OpenRouter, or your own local model.

```sh
git clone https://github.com/Potassiumsss/secondlook
cd secondlook
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python app.py
```

The first time, the app tells you how to connect your AI service. Then open http://127.0.0.1:5000.

On Windows, use `.venv\Scripts\` instead of `.venv/bin/`.

Screenshots need a model that can read images.

Run the tests with `.venv/bin/python -m unittest`. They do not call any AI service.

## Privacy and limits

Messages are sent to the AI service you choose, and results are sent to ElevenLabs only if you press play. Remove passwords and card numbers first. SecondLook can make mistakes, so when in doubt, call the person or company on a number you already have.
