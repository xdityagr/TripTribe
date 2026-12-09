"""Map natural-language requests onto a small, read-only list of planning intents."""
import json
import os
import re
from urllib.request import Request, urlopen

INTENTS = ("Next stop", "Delay", "Rain", "Lower cost", "Lighter day", "Nearby gems")

def classify(text):
    model = os.getenv("TRIPTRIBE_OLLAMA_MODEL")
    if model:
        messages = [
            {"role":"system","content":"Classify this travel request. Return JSON with intent and minutes. Valid intents: " + ", ".join(INTENTS)},
            {"role":"user","content":text},
        ]
        payload=json.dumps(dict(model=model,messages=messages,stream=False,format="json")).encode()
        try:
            request=Request("http://127.0.0.1:11434/api/chat",data=payload,headers={"Content-Type":"application/json"})
            with urlopen(request,timeout=12) as response:
                result=json.loads(json.load(response)["message"]["content"])
            if result.get("intent") in INTENTS:
                return dict(intent=result["intent"],minutes=max(0,min(240,int(result.get("minutes",40)))),source="Local Ollama model")
        except (OSError,KeyError,ValueError,TypeError,AttributeError):
            pass
    rules=[("Rain",r"rain|wet|indoor"),("Lower cost",r"budget|cheap|cost|rupee|expensive"),
           ("Lighter day",r"tired|tiring|lighter|relax|slow|less walking"),
           ("Delay",r"late|delay|behind"),("Nearby gems",r"nearby|gem|detour")]
    intent=next((k for k,pattern in rules if re.search(pattern,text,re.I)),"Next stop")
    value=re.search(r"\d{1,3}",text)
    return dict(intent=intent,minutes=min(240,int(value.group()) if value else 40),source="Local rules")
