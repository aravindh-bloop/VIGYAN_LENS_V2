// The guided lesson: ten steps, each asking the student to DO something to the fan. A step is done when the fan
// itself shows it (read from the live simulation), then the app says why it happened, and moves on.
import type { FanState } from '../ar/fanScene';
import type { Lang } from '../lib/prefs';
import type { FanTab } from './fanLessons';

export type GuideStep = { tab?: FanTab; workshop?: boolean; doIt: Record<Lang, string>; why: Record<Lang, string>; done: (s: FanState, level: number) => boolean };

export const GUIDE: GuideStep[] = [
  { doIt: { en: 'Switch the fan on: tap 3 on the regulator.', ta: 'ஃபேனை ஆன் செய்யுங்கள்: ரெகுலேட்டரில் 3 அழுத்துங்கள்.' },
    why: { en: 'Current flows into the stator\'s copper coils. A coil carrying current is an electromagnet, so the coils pull on the rotor and it starts to turn.', ta: 'ஸ்டேட்டரின் செப்புச் சுருள்களில் மின்னோட்டம் பாய்கிறது. மின்னோட்டம் பாயும் சுருள் மின்காந்தம்; அவை ரோட்டரை இழுத்துச் சுழற்றுகின்றன.' },
    done: (s, l) => l >= 1 && s.rpm > 100 },
  { doIt: { en: 'Tap X-ray (the eye) and watch the coils light up, one pair after another.', ta: 'எக்ஸ்-ரே (கண்) அழுத்தி, சுருள்கள் ஒன்றன்பின் ஒன்றாக ஒளிர்வதைப் பாருங்கள்.' },
    why: { en: 'That moving glow is a rotating magnetic field. The rotor chases it but always turns a little slower than the field: engineers call the difference "slip". Without slip there would be no pull.', ta: 'நகரும் ஒளி ஒரு சுழலும் காந்தப்புலம். ரோட்டர் அதைத் துரத்துகிறது, ஆனால் எப்போதும் சற்று மெதுவாக: இந்த வேறுபாடு "ஸ்லிப்". ஸ்லிப் இல்லாவிட்டால் இழுப்பு இல்லை.' },
    done: (s) => s.xray },
  { doIt: { en: 'Turn the regulator up to 5. Watch the volts and the rpm.', ta: 'ரெகுலேட்டரை 5-க்கு உயர்த்துங்கள். வோல்ட்டையும் rpm-ஐயும் பாருங்கள்.' },
    why: { en: 'More voltage → more current → stronger electromagnets → a bigger turning force. The fan speeds up until air drag and friction balance that force again: balanced forces, steady speed.', ta: 'அதிக வோல்ட் → அதிக மின்னோட்டம் → வலுவான மின்காந்தங்கள் → பெரிய சுழற்றும் விசை. காற்றின் இழுவையும் உராய்வும் மீண்டும் சமமாகும் வரை வேகம் கூடும்: சமநிலை விசைகள், சீரான வேகம்.' },
    done: (s, l) => l === 5 && s.rpm > 320 },
  { doIt: { en: 'Switch it Off and watch it slow down to a stop.', ta: 'அணைத்து, அது மெதுவாக நிற்பதைப் பாருங்கள்.' },
    why: { en: 'With no motor force, air drag and bearing friction are unbalanced forces acting against the motion, so the fan decelerates and stops.', ta: 'மோட்டார் விசை இல்லாதபோது, காற்றின் இழுவையும் உராய்வும் இயக்கத்துக்கு எதிரான சமநிலையற்ற விசைகள்; அதனால் ஃபேன் மெதுவாகி நிற்கிறது.' },
    done: (s, l) => l === 0 && s.rpm < 3 },
  { workshop: true, doIt: { en: 'The workshop is open. Take out the capacitor: tap it (or point at it with your hand).', ta: 'பட்டறை திறந்துள்ளது. கெப்பாசிட்டரைத் தொட்டு (அல்லது கையால் சுட்டி) எடுங்கள்.' },
    why: { en: 'The capacitor delays the current in the second set of coils. Without it, both sets get their current at the same moment.', ta: 'கெப்பாசிட்டர் இரண்டாவது சுருள் தொகுதியின் மின்னோட்டத்தைத் தாமதப்படுத்துகிறது. அது இல்லாமல் இரண்டுக்கும் ஒரே நேரத்தில் மின்னோட்டம் கிடைக்கும்.' },
    done: (s) => s.out.includes('capacitor') },
  { doIt: { en: 'Now switch it on (regulator 5). Does it start?', ta: 'இப்போது ஆன் செய்யுங்கள் (ரெகுலேட்டர் 5). தொடங்குகிறதா?' },
    why: { en: 'It only hums! The magnetism now just flips back and forth 50 times a second; it does not go round, so there is no turning force to start the rotor. A stalled motor also turns all its power into heat: watch the watts.', ta: 'ரீங்காரம் மட்டும்! காந்தம் இப்போது வினாடிக்கு 50 முறை முன்னும் பின்னும் மாறுகிறது; சுழல்வதில்லை, அதனால் தொடங்க விசை இல்லை. நின்ற மோட்டார் தன் முழு மின்திறனையும் வெப்பமாக்குகிறது: வாட்டைப் பாருங்கள்.' },
    done: (s) => s.humming },
  { tab: 'motor', doIt: { en: 'Push the blades: swipe across them with your finger or real hand (or tap "Flick blades").', ta: 'இறக்கைகளைத் தள்ளுங்கள்: விரலால் அல்லது கையால் குறுக்கே தேயுங்கள் (அல்லது "இறக்கைகளைத் தள்ளு").' },
    why: { en: 'Once it is turning, the pulsing field keeps pushing it the way it already goes, either way! So the capacitor\'s only job is to make the field rotate at the start. A fan that hums but will not start usually has a dead capacitor.', ta: 'சுழலத் தொடங்கியதும், துடிக்கும் புலம் அது போகும் திசையிலேயே தள்ளுகிறது, எந்தத் திசையிலும்! கெப்பாசிட்டரின் வேலை தொடக்கத்தில் புலத்தைச் சுழற்றுவது மட்டுமே. ரீங்கரித்துத் தொடங்காத ஃபேனில் பெரும்பாலும் கெப்பாசிட்டர் பழுது.' },
    done: (s) => s.out.includes('capacitor') && s.running },
  { tab: 'blades', workshop: true, doIt: { en: 'Put the capacitor back (tap ↩ Capacitor). Then raise the blade pitch to 25° or more.', ta: 'கெப்பாசிட்டரை மீண்டும் பொருத்துங்கள் (↩). பிறகு இறக்கைச் சாய்வை 25° அல்லது அதற்கு மேல் உயர்த்துங்கள்.' },
    why: { en: 'Steeper blades push more air down each turn, and by Newton\'s third law the air pushes back harder, so the motor turns them slower. Engineers pick about 12° to balance air moved against speed and power.', ta: 'செங்குத்தான இறக்கைகள் ஒவ்வொரு சுற்றிலும் அதிகக் காற்றைத் தள்ளுகின்றன; நியூட்டனின் மூன்றாம் விதிப்படி காற்றும் அதிகமாகத் தள்ளுவதால் மோட்டார் மெதுவாகச் சுழற்றுகிறது. பொறியாளர்கள் சுமார் 12° தேர்ந்தெடுக்கிறார்கள்.' },
    done: (s) => !s.out.includes('capacitor') && s.pitch >= 22 },
  { tab: 'balance', workshop: true, doIt: { en: 'Switch off, wait for it to stop, take ONE blade off, then run it at full speed.', ta: 'அணைத்து, நின்றதும் ஒரு இறக்கையை எடுத்து, முழு வேகத்தில் ஓட்டுங்கள்.' },
    why: { en: 'Each blade needs a pull toward the centre to go round (centripetal force). With a blade missing these pulls no longer cancel: the leftover force swings round with the rotor and shakes the fan, more at higher speed.', ta: 'ஒவ்வொரு இறக்கையும் சுற்ற மையநோக்கு விசை தேவை. ஒரு இறக்கை இல்லாதபோது இவை சமன் ஆகாது: மீதி விசை ரோட்டருடன் சுழன்று ஃபேனை ஆட்டுகிறது, வேகம் கூடக் கூட அதிகம்.' },
    done: (s) => s.wobble > 0.25 },
  { tab: 'energy', doIt: { en: 'Put the blade back, then switch the motor to BLDC. Compare the watts.', ta: 'இறக்கையைப் பொருத்தி, மோட்டாரை BLDC-க்கு மாற்றுங்கள். வாட்டை ஒப்பிடுங்கள்.' },
    why: { en: 'A BLDC motor uses permanent magnets and electronics that switch each coil exactly when needed, so far less energy is wasted as heat: about 28 W instead of 75 W for the same air.', ta: 'BLDC மோட்டார் நிரந்தரக் காந்தங்களையும், ஒவ்வொரு சுருளையும் சரியான நேரத்தில் இயக்கும் மின்னணுவியலையும் பயன்படுத்துகிறது; வெப்ப இழப்பு மிகக் குறைவு: அதே காற்றுக்கு 75 W-க்குப் பதில் சுமார் 28 W.' },
    done: (s) => s.motor === 'bldc' && s.bladesOn === s.blades },
];
