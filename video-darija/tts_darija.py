# Genere la voix off darija (voix Microsoft ar-MA) : python tts_darija.py
import asyncio, json, os, sys
try:
    import edge_tts
except ImportError:
    os.system(f'"{sys.executable}" -m pip install --quiet edge-tts')
    import edge_tts

VOICE = "ar-MA-JamalNeural"
LINES = [
 "أستاذ ولا تلميذ؟ هاد التطبيق غادي يبدل ليك طريقة القراية!",
 "مرحبا بيك ف ماث إنفيني: القسم ديالك كامل فبلاصة وحدة، فالبيسي ولا فالتيليفون.",
 "الأستاذ كيحط الدروس والتمارين، والتلميذ كيقرا وكيصيفط الجواب ديالو من الدار.",
 "الامتحانات والكويزات بالشرونو، والتصحيح كيتدار أوطوماتيكيا، والنقطة كتبان فالحين.",
 "بغيتي تسول الأستاذ؟ صيفط ليه ميساج، ولا عيط ليه بالفيديو، نيشان من التطبيق.",
 "الحصص المباشرة مع السبورة التفاعلية، بحال إلا راك وسط القسم.",
 "وورد، إكسيل، باوربوينت، وجيوجيبرا ديال الرياضيات، كلشي موجود.",
 "مختبرات ثلاثية الأبعاد، والذكاء الاصطناعي كيعرف فين كيتعتر كل تلميذ وكيعاونو.",
 "بالعربية ولا بالفرنسية، بالنهار ولا بالوضع الليلي، وكيخدم مزيان فالتيليفون.",
 "ماث إنفيني، القراية ولات ساهلة. سجل دابا، وبدا من اليوم!",
]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "voix")
os.makedirs(OUT, exist_ok=True)

async def main():
    for voice in (VOICE, "ar-MA-MounaNeural"):
        for i, t in enumerate(LINES, 1):
            f = os.path.join(OUT, f"{voice}_{i:02d}.mp3")
            await edge_tts.Communicate(t, voice, rate="+8%").save(f)
            print("ok", f, os.path.getsize(f))
asyncio.run(main())
