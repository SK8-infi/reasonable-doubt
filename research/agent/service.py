"""One question to a model behind any service with the OpenAI interface. Every answer is kept and given again when asked again.

    API_KEY    key of the service
    BASE_URL   default https://integrate.api.nvidia.com/v1
    MODEL      default nvidia/nemotron-3.5-super-vl-120b-a12b
    RPM        questions per minute, default 5
"""
import hashlib
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request

KEY = os.environ["API_KEY"]
URL = os.getenv("BASE_URL", "https://integrate.api.nvidia.com/v1") + "/chat/completions"
MODEL = os.getenv("MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b")
RPM = int(os.getenv("RPM", "5"))
lock, asked = threading.Lock(), []


def wait_for_a_slot():
    while True:
        with lock:
            now = time.time()
            asked[:] = [t for t in asked if t > now - 60]
            if len(asked) < RPM:
                asked.append(now)
                return
        time.sleep(0.4)


def ask(prompt, answers, max_tokens=8192, temperature=0.0):
    name = hashlib.sha1(f"{MODEL}|{max_tokens}|{temperature}|{prompt}".encode()).hexdigest()
    kept = answers / f"{name}.json"
    if kept.exists():
        return json.loads(kept.read_text(encoding="utf-8"))
    body = {"model": MODEL, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens, "temperature": temperature}
    if "nvidia" in URL:
        body["chat_template_kwargs"] = {"enable_thinking": False}
    head = {"content-type": "application/json", "authorization": f"Bearer {KEY}"}
    for attempt in range(40):
        wait_for_a_slot()
        start = time.time()
        try:
            request = urllib.request.Request(URL, json.dumps(body).encode(), head)
            with urllib.request.urlopen(request, timeout=420) as r:
                q = json.load(r)
            break
        except urllib.error.HTTPError as e:
            why = e.read().decode("utf-8", "replace")
            if e.code not in (429, 500, 502, 503, 504) or "PerDay" in why:
                raise RuntimeError(f"HTTP {e.code} {why[:600]}") from e
            time.sleep(min(70, 6 * (attempt + 1)))
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
            time.sleep(8)
    else:
        raise RuntimeError("no answer after 40 tries")
    text = re.sub(r"<think>.*?</think>", "", q["choices"][0]["message"].get("content") or "", flags=re.S).strip()
    used = q.get("usage", {})
    i, o = used.get("prompt_tokens", 0), used.get("completion_tokens", 0)
    answer = {
        "text": text, "tokens_input": i, "tokens_output": o, "tokens_total": i + o, "model": MODEL,
        "latency_ms": int(1000 * (time.time() - start)),
        "finish_reason": q["choices"][0].get("finish_reason") or "stop",
    }
    answers.mkdir(parents=True, exist_ok=True)
    kept.write_text(json.dumps(answer), encoding="utf-8")
    return answer
