// The ceiling-fan lab's ideas, at Class 7 level (Electric current and its effects; Motion and time; Forces;
// Heat; plus Newton's third law and power, met in Class 8), in English and Tamil. Each says what to try in AR.
import type { Lang } from '../lib/prefs';

export type FanTab = 'parts' | 'motor' | 'blades' | 'motion' | 'balance' | 'air' | 'energy';
type T = { title: string; idea: string; more: string; tryIt: string };
export const FAN_TABS: FanTab[] = ['parts', 'motor', 'blades', 'motion', 'balance', 'air', 'energy'];

export const FAN: Record<FanTab, Record<Lang, T>> = {
  parts: {
    en: { title: 'Inside a ceiling fan',
      idea: 'A ceiling fan hangs from a downrod hidden under the canopy. Its motor is "inside out": the coils (the stator) stay still on the rod, and the outer shell (the rotor) spins around them, with the blades bolted to it. A small capacitor helps the motor start.',
      more: 'Open the workshop and take it apart in the order a technician would: blades and bottom cover first, then the rotor, and only then can you reach the stator.',
      tryIt: 'Turn on Workshop, tap each part to take it off, then "Put it all back".' },
    ta: { title: 'சீலிங் ஃபேனின் உள்ளே',
      idea: 'சீலிங் ஃபேன் கனோபிக்குள் மறைந்த டவுன்ராடில் தொங்குகிறது. அதன் மோட்டார் "உள்ளிருந்து வெளியே": சுருள்கள் (ஸ்டேட்டர்) அசையாமல் இருக்க, வெளிக் கூடு (ரோட்டர்) அவற்றைச் சுற்றிச் சுழல்கிறது; இறக்கைகள் அதில் பொருத்தப்பட்டுள்ளன. ஒரு சிறிய கெப்பாசிட்டர் மோட்டார் தொடங்க உதவுகிறது.',
      more: 'பட்டறையைத் திறந்து, ஒரு தொழில்நுட்பர் செய்வது போல் பிரியுங்கள்: முதலில் இறக்கைகளும் அடிமூடியும், பிறகு ரோட்டர், அதன் பிறகுதான் ஸ்டேட்டரை அடைய முடியும்.',
      tryIt: 'பட்டறையை இயக்கி, ஒவ்வொரு பகுதியையும் தொட்டு கழற்றுங்கள், பிறகு "மீண்டும் பொருத்து".' },
  },
  motor: {
    en: { title: 'Electromagnets make it turn',
      idea: 'A coil of wire becomes a magnet when current flows through it: an electromagnet (the magnetic effect of electric current). The stator\'s 8 coils are switched on in turn, so their magnetism moves round in a circle: a rotating magnetic field. It drags the rotor round after it.',
      more: 'Mains electricity is AC: it reverses 50 times a second. One coil set alone would only make a magnetism that flips back and forth, not one that turns. The capacitor delays the current in the second coil set, so the two together make the field rotate. No capacitor → the fan just hums and does not start; give it a push and it runs in whichever direction you pushed!',
      tryIt: 'Turn on X-ray. Then take the capacitor out (Workshop) and switch on: it hums. Now flick the blades.' },
    ta: { title: 'மின்காந்தங்கள் சுழற்றுகின்றன',
      idea: 'கம்பிச் சுருளில் மின்னோட்டம் பாயும்போது அது காந்தமாகிறது: மின்காந்தம் (மின்னோட்டத்தின் காந்த விளைவு). ஸ்டேட்டரின் 8 சுருள்கள் ஒன்றன்பின் ஒன்றாக இயங்குவதால் காந்தம் வட்டமாக நகர்கிறது: சுழலும் காந்தப்புலம். அது ரோட்டரை இழுத்துச் சுழற்றுகிறது.',
      more: 'வீட்டு மின்சாரம் AC: வினாடிக்கு 50 முறை திசை மாறுகிறது. ஒரே சுருள் தொகுதி முன்னும் பின்னும் மாறும் காந்தத்தை மட்டுமே தரும், சுழலும் காந்தத்தை அல்ல. கெப்பாசிட்டர் இரண்டாவது சுருளின் மின்னோட்டத்தைத் தாமதப்படுத்துவதால் புலம் சுழல்கிறது. கெப்பாசிட்டர் இல்லையெனில் ஃபேன் ரீங்கரிக்கும், தொடங்காது; தள்ளினால் தள்ளிய திசையில் ஓடும்!',
      tryIt: 'எக்ஸ்-ரே இயக்குங்கள். பட்டறையில் கெப்பாசிட்டரை எடுத்து ஆன் செய்யுங்கள்: ரீங்காரம். இப்போது இறக்கைகளைத் தள்ளுங்கள்.' },
  },
  blades: {
    en: { title: 'Blades and Newton\'s third law',
      idea: 'Each blade is tilted (its pitch, about 10–14°). As it turns, it pushes air downward. By Newton\'s third law, the air pushes the blades upward with an equal force: the fan is pushed up on its rod while it blows air down.',
      more: 'More pitch, more blades or longer blades push more air, but the air also pushes back harder (drag), so the motor turns them slower. Fan makers balance these: a 1200 mm, 3-blade fan at about 12° moves roughly 200+ cubic metres of air a minute.',
      tryIt: 'Change the pitch, the number of blades and the sweep. Watch the airflow, the speed and the upward push.' },
    ta: { title: 'இறக்கைகளும் நியூட்டனின் மூன்றாம் விதியும்',
      idea: 'ஒவ்வொரு இறக்கையும் சாய்வாக உள்ளது (பிட்ச், சுமார் 10–14°). சுழலும்போது காற்றைக் கீழே தள்ளுகிறது. நியூட்டனின் மூன்றாம் விதிப்படி காற்று இறக்கைகளைச் சம விசையுடன் மேலே தள்ளுகிறது: காற்றைக் கீழே வீசும்போது ஃபேன் மேலே தள்ளப்படுகிறது.',
      more: 'அதிக சாய்வு, அதிக இறக்கைகள், நீளமான இறக்கைகள் அதிகக் காற்றைத் தள்ளும், ஆனால் காற்றின் எதிர்விசையும் (இழுவை) கூடும், அதனால் மோட்டார் மெதுவாகச் சுழற்றும். 1200 mm, 3 இறக்கை, சுமார் 12° ஃபேன் நிமிடத்துக்கு சுமார் 200+ கன மீட்டர் காற்றை நகர்த்துகிறது.',
      tryIt: 'சாய்வு, இறக்கை எண்ணிக்கை, அகலத்தை மாற்றுங்கள். காற்றோட்டம், வேகம், மேல்நோக்கு விசையைப் பாருங்கள்.' },
  },
  motion: {
    en: { title: 'Circular motion and balanced forces',
      idea: 'Switched on, the fan speeds up until the motor\'s turning force is exactly balanced by the air\'s drag and friction. Balanced forces → no more speeding up: it turns at a steady speed (about 300–380 rpm, revolutions per minute). The regulator lowers the voltage, so the motor pulls less and the balance comes at a lower speed.',
      more: 'Every point on a blade goes round in the same time, but the tip travels a much bigger circle (circumference 2πr), so it moves fastest: v = 2πr × revolutions per second. A 1200 mm fan\'s tips move at over 40 km/h! Switch to real speed: the blades seem to slow down or even turn backwards. Your eyes and the screen take separate pictures (the stroboscopic effect).',
      tryIt: 'Change the speed and watch rpm and tip speed. Turn on "Real speed". Pinch the blades with your real hand to brake them.' },
    ta: { title: 'வட்ட இயக்கமும் சமநிலை விசைகளும்',
      idea: 'ஆன் செய்தவுடன், மோட்டாரின் சுழற்றும் விசை காற்றின் இழுவையும் உராய்வும் சமமாகும் வரை ஃபேன் வேகமெடுக்கிறது. சமநிலை விசைகள் → மேலும் வேகம் கூடாது: சீரான வேகத்தில் சுழல்கிறது (சுமார் 300–380 rpm). ரெகுலேட்டர் மின்னழுத்தத்தைக் குறைப்பதால் மோட்டாரின் இழுப்பு குறைந்து குறைந்த வேகத்தில் சமநிலை வருகிறது.',
      more: 'இறக்கையின் ஒவ்வொரு புள்ளியும் ஒரே நேரத்தில் சுற்றி வருகிறது, ஆனால் நுனி பெரிய வட்டத்தில் (சுற்றளவு 2πr) பயணிப்பதால் மிக வேகமாக நகர்கிறது: v = 2πr × வினாடிக்குச் சுற்றுகள். 1200 mm ஃபேனின் நுனி மணிக்கு 40 கி.மீ.க்கு மேல்! உண்மை வேகத்தில் இறக்கைகள் மெதுவாக அல்லது பின்னோக்கிச் சுழல்வது போல் தோன்றும் (ஸ்ட்ரோபோஸ்கோப் விளைவு).',
      tryIt: 'வேகத்தை மாற்றி rpm, நுனி வேகத்தைப் பாருங்கள். "உண்மை வேகம்" இயக்குங்கள். உங்கள் கையால் இறக்கைகளைப் பிடித்து நிறுத்துங்கள்.' },
  },
  balance: {
    en: { title: 'Balance: why a fan wobbles',
      idea: 'Anything going round in a circle needs a pull toward the centre (the centripetal force). With all blades on, their pulls on the hub cancel out. Take one blade off and they no longer cancel: the leftover pull swings round with the rotor and shakes the whole fan, and the faster it spins, the harder it shakes.',
      more: 'That is why blades are sold as matched, weighed sets, and why a technician clips a small "balancing weight" on a blade when a fan wobbles. A bent blade or dust on one blade does the same.',
      tryIt: 'Switch off, take ONE blade off in the Workshop, switch on and watch the wobble grow with speed.' },
    ta: { title: 'சமநிலை: ஃபேன் ஏன் ஆடுகிறது',
      idea: 'வட்டத்தில் சுழலும் எதற்கும் மையத்தை நோக்கிய இழுவிசை (மையநோக்கு விசை) தேவை. எல்லா இறக்கைகளும் இருந்தால் அவற்றின் இழுப்புகள் ஒன்றையொன்று சமன் செய்கின்றன. ஒன்றை எடுத்தால் சமன் ஆகாது: மீதி இழுப்பு ரோட்டருடன் சுழன்று முழு ஃபேனையும் ஆட்டுகிறது, வேகம் கூடக் கூட ஆட்டம் கூடும்.',
      more: 'அதனால்தான் இறக்கைகள் எடை பார்த்துப் பொருத்தப்பட்ட தொகுப்பாக விற்கப்படுகின்றன; ஃபேன் ஆடினால் தொழில்நுட்பர் ஒரு இறக்கையில் சிறிய "சமநிலை எடை" பொருத்துகிறார். வளைந்த இறக்கை அல்லது ஒரு இறக்கையில் தூசியும் இதையே செய்யும்.',
      tryIt: 'ஆஃப் செய்து, பட்டறையில் ஒரு இறக்கையை மட்டும் எடுத்து, ஆன் செய்து வேகத்துடன் ஆட்டம் கூடுவதைப் பாருங்கள்.' },
  },
  air: {
    en: { title: 'Cooling, convection and the winter mode',
      idea: 'A fan does not make air colder: a thermometer under it reads the same. It moves air across your skin, so sweat evaporates faster, and evaporation takes heat from your body. You feel cooler, the room does not.',
      more: 'Warm air is lighter, so it rises and collects near the ceiling (convection). In winter, run the fan in reverse at low speed: it pulls air up and pushes the warm ceiling air gently down the walls, without a cold breeze on you.',
      tryIt: 'Switch between Summer and Winter and watch the air. Compare the air temperature with "feels like".' },
    ta: { title: 'குளிர்ச்சி, வெப்பச்சலனம், குளிர்கால முறை',
      idea: 'ஃபேன் காற்றைக் குளிர்விப்பதில்லை: அதன் கீழே வெப்பமானி அதே அளவைக் காட்டும். அது உங்கள் தோல் மேல் காற்றை நகர்த்துவதால் வியர்வை வேகமாக ஆவியாகி உடலிலிருந்து வெப்பத்தை எடுக்கிறது. நீங்கள் குளிர்ச்சியாக உணர்கிறீர்கள், அறை அல்ல.',
      more: 'சூடான காற்று லேசானது, அதனால் மேலே எழுந்து கூரை அருகே சேர்கிறது (வெப்பச்சலனம்). குளிர்காலத்தில் ஃபேனைக் குறைந்த வேகத்தில் எதிர்த் திசையில் ஓட்டினால், கூரையின் சூடான காற்றை சுவர்கள் வழியே மெதுவாகக் கீழே தள்ளும்.',
      tryIt: 'கோடை/குளிர்காலம் மாற்றிக் காற்றைப் பாருங்கள். காற்று வெப்பநிலையையும் "உணர்வையும்" ஒப்பிடுங்கள்.' },
  },
  energy: {
    en: { title: 'Power, heat and your electricity bill',
      idea: 'Power is how fast energy is used: P = energy ÷ time, measured in watts (W). Only part of the electrical energy becomes the spinning and moving air; the rest heats the coils (the heating effect of electric current). That is why a fan\'s motor feels warm, and why a stalled motor that hums can overheat.',
      more: 'Electricity is billed in units: 1 unit = 1 kWh = 1000 W for 1 hour. An ordinary (induction) fan uses about 75 W; a BLDC fan (brushless motor run by electronics) gives the same air for about 28 W. Running 10 hours a day, that saves about 14 units a month per fan.',
      tryIt: 'Switch between the ordinary and BLDC motor, change the speed and the hours, and watch the watts and the monthly cost.' },
    ta: { title: 'திறன், வெப்பம், மின் கட்டணம்',
      idea: 'திறன் என்பது ஆற்றல் பயன்படும் வேகம்: P = ஆற்றல் ÷ நேரம், அலகு வாட் (W). மின் ஆற்றலின் ஒரு பகுதியே சுழற்சியாகவும் நகரும் காற்றாகவும் மாறுகிறது; மீதி சுருள்களைச் சூடாக்குகிறது (மின்னோட்டத்தின் வெப்ப விளைவு). அதனால்தான் மோட்டார் சூடாகிறது; ரீங்கரித்து நின்ற மோட்டார் அதிகம் சூடாகலாம்.',
      more: 'மின்சாரம் யூனிட்டில் கணக்கிடப்படுகிறது: 1 யூனிட் = 1 kWh = 1000 W ஒரு மணி நேரம். சாதாரண (இண்டக்ஷன்) ஃபேன் சுமார் 75 W; BLDC ஃபேன் அதே காற்றுக்கு சுமார் 28 W. நாளுக்கு 10 மணி நேரம் ஓடினால் ஒரு ஃபேனுக்கு மாதம் சுமார் 14 யூனிட் சேமிப்பு.',
      tryIt: 'சாதாரண/BLDC மோட்டார் மாற்றி, வேகம், மணிநேரம் மாற்றி, வாட்டையும் மாதச் செலவையும் பாருங்கள்.' },
  },
};

export const PART_INFO: Record<string, Record<Lang, string>> = {
  canopy: { en: 'Canopy: the cover at the ceiling that hides the hook and the wiring.', ta: 'கனோபி: கூரையில் கொக்கியையும் கம்பிகளையும் மறைக்கும் மூடி.' },
  downrod: { en: 'Downrod: the steel pipe the fan hangs from; the wires run down inside it.', ta: 'டவுன்ராட்: ஃபேன் தொங்கும் இரும்புக் குழாய்; கம்பிகள் அதனுள் இறங்குகின்றன.' },
  capacitor: { en: 'Capacitor: stores charge and delays the current in one coil set, so the magnetic field rotates and the fan can start by itself.', ta: 'கெப்பாசிட்டர்: மின்னூட்டத்தைச் சேமித்து ஒரு சுருள் தொகுதியின் மின்னோட்டத்தைத் தாமதப்படுத்துகிறது; அதனால் காந்தப்புலம் சுழன்று ஃபேன் தானாகத் தொடங்குகிறது.' },
  cover: { en: 'Bottom cover: closes the motor from below and keeps dust out.', ta: 'அடிமூடி: மோட்டாரைக் கீழிருந்து மூடி தூசியைத் தடுக்கிறது.' },
  rotor: { en: 'Rotor: the spinning outer shell; the rotating magnetic field drags it round, and the blades are bolted to it.', ta: 'ரோட்டர்: சுழலும் வெளிக் கூடு; சுழலும் காந்தப்புலம் அதை இழுக்கிறது, இறக்கைகள் அதில் பொருத்தப்பட்டுள்ளன.' },
  stator: { en: 'Stator: the still part, an iron core with copper coils. Current through the coils makes electromagnets.', ta: 'ஸ்டேட்டர்: அசையாத பகுதி, செப்புச் சுருள்களுடன் இரும்பு உள்ளகம். சுருள்களில் மின்னோட்டம் மின்காந்தங்களை உருவாக்குகிறது.' },
  blade: { en: 'Blade: a tilted paddle. It pushes air down; the air pushes it up (Newton\'s third law).', ta: 'இறக்கை: சாய்வான துடுப்பு. காற்றைக் கீழே தள்ளுகிறது; காற்று அதை மேலே தள்ளுகிறது (நியூட்டனின் மூன்றாம் விதி).' },
};
